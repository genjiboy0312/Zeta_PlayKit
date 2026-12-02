import { applyRoomAction, PLAYER } from './room-state.js';

export function decideCandidate(state, { type, candidateId, change }, newId) {
  if (typeof candidateId !== 'string' || !/^[a-f0-9]{64}$/.test(candidateId)) throw new Error('후보를 다시 열어 주세요.');
  const decided = state.decidedCandidateIds ?? [];
  if (decided.includes(candidateId)) return state;

  const updated = type === 'candidate.apply'
    ? applyRoomAction(state, toRoomAction(state, change), newId)
    : state;
  return { ...updated, decidedCandidateIds: [...decided, candidateId] };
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
