import { applyRoomAction, PLAYER } from './room-state.js';

function isDigest(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export function decideCandidate(state, { type, candidateId, change, sourceId }, newId) {
  if (!isDigest(candidateId)) throw new Error('후보를 다시 열어 주세요.');
  if (type === 'candidate.undo') return undoCandidate(state, candidateId);
  const decided = state.decidedCandidateIds ?? [];
  if (decided.includes(candidateId)) return state;
  const decidedCandidateIds = [...decided, candidateId];
  if (type === 'candidate.dismiss') return { ...state, decidedCandidateIds };
  const updated = applyRoomAction(state, toRoomAction(state, change), newId);
  const companions = recordChanges(state.companions, updated.companions);
  const items = recordChanges(state.items, updated.items);
  const lastCandidateChange = companions.length || items.length
    ? { candidateId, sourceId: isDigest(sourceId) ? sourceId : null, type: change.type, name: change.name.trim(), companions, items }
    : state.lastCandidateChange;
  return { ...updated, decidedCandidateIds, ...(lastCandidateChange && { lastCandidateChange }) };
}

function recordChanges(before, after) {
  const beforeById = new Map(before.map((entry) => [entry.id, entry]));
  const afterById = new Map(after.map((entry) => [entry.id, entry]));
  return [...new Set([...beforeById.keys(), ...afterById.keys()])].flatMap((id) => {
    const oldEntry = beforeById.get(id) ?? null;
    const newEntry = afterById.get(id) ?? null;
    return sameRecord(oldEntry, newEntry) ? [] : [{ id, before: structuredClone(oldEntry), after: structuredClone(newEntry) }];
  });
}

function sameRecord(left, right) {
  return left === right || (left !== null && right !== null && Object.keys(left).length === Object.keys(right).length
    && Object.keys(left).every((key) => left[key] === right[key]));
}

function restoreRecords(records, changes) {
  const restored = new Map(records.map((entry) => [entry.id, entry]));
  for (const { id, before, after } of changes) {
    if (!sameRecord(restored.get(id) ?? null, after)) {
      throw new Error('이 기록이 이후에 변경됐습니다. 동료 또는 인벤토리에서 직접 조정해 주세요.');
    }
    if (before) restored.set(id, before);
    else restored.delete(id);
  }
  return [...restored.values()];
}

function undoCandidate(state, candidateId) {
  const entry = state.lastCandidateChange;
  if (!entry || entry.candidateId !== candidateId) throw new Error('되돌릴 수 있는 직전 변경이 바뀌었습니다.');
  const companions = restoreRecords(state.companions, entry.companions);
  const items = restoreRecords(state.items, entry.items);
  const ownerIds = new Set([PLAYER, ...companions.map(({ id }) => id)]);
  const companionNames = new Set(companions.map(({ name }) => name));
  const itemNames = new Set(items.map(({ ownerId, name }) => JSON.stringify([ownerId, name])));
  if (companionNames.size !== companions.length || itemNames.size !== items.length || items.some(({ ownerId }) => !ownerIds.has(ownerId))) {
    throw new Error('되돌리면 이후 기록과 충돌합니다. 동료 또는 인벤토리에서 직접 조정해 주세요.');
  }
  return { ...state, companions, items, lastCandidateChange: null };
}

function toRoomAction(state, change) {
  if (!change || typeof change.name !== 'string') throw new Error('변경할 이름을 확인해 주세요.');
  const { type, recipientId, quantity } = change;
  const name = change.name.trim();

  if (type === 'companion.join' || type === 'companion.leave') {
    const companion = state.companions.find((entry) => entry.name === name);
    if (companion) return { type: 'companion.edit', id: companion.id, name, active: type === 'companion.join' };
    if (type === 'companion.leave') throw new Error('기록된 동료를 찾을 수 없습니다. 이름을 확인해 주세요.');
    return { type: 'companion.add', name };
  }

  const item = state.items.find((entry) => entry.ownerId === PLAYER && entry.name === name);
  if (type === 'item.acquire') {
    if (!item) return { type: 'item.add', ownerId: PLAYER, name, quantity };
    if (quantity !== null && (!Number.isSafeInteger(quantity) || quantity < 1)) throw new Error('수량은 1 이상의 정수로 입력해 주세요.');
    const total = item.quantity === null || quantity === null ? null : item.quantity + quantity;
    return { type: 'item.edit', id: item.id, name, quantity: total };
  }

  if (!item) throw new Error('플레이어의 소지품에서 아이템을 찾을 수 없습니다. 이름을 확인해 주세요.');
  if (type === 'item.transfer') return { type: 'item.move', id: item.id, ownerId: recipientId, quantity };
  if (type === 'item.use' || type === 'item.lose') return { type: 'item.use', id: item.id, quantity };
  throw new Error('지원되지 않는 대화 변경 후보입니다.');
}
