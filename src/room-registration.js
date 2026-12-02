import { applyRoomAction, PLAYER, readName, readQuantity } from './room-state.js';

export const MAX_REGISTRATION_ROWS = 30;
const ownerKey = (name) => `companion:${name}`;

export function registrationOwners(state, companions) {
  const names = new Set(state.companions.map(({ name }) => name));
  for (const entry of companions) {
    const name = entry.name.trim();
    if (name) names.add(name);
  }
  return [{ value: PLAYER, label: '플레이어' }, ...[...names].map((name) => ({ value: ownerKey(name), label: name }))];
}

function version(state) {
  return JSON.stringify([
    state.companions.map(({ id, name, active }) => [id, name, active]),
    state.items.map(({ id, name, ownerId, quantity }) => [id, name, ownerId, quantity]),
  ]);
}

export function previewRegistration(state, draft) {
  if (!Array.isArray(draft?.companions) || !Array.isArray(draft?.items)
    || draft.companions.length > MAX_REGISTRATION_ROWS || draft.items.length > MAX_REGISTRATION_ROWS) {
    throw new Error('한 번에 동료와 아이템을 각각 30줄까지 등록할 수 있습니다.');
  }
  const errors = [];
  const entries = [];
  const owners = new Map(state.companions.map((entry) => [ownerKey(entry.name), entry]));
  const companionNames = new Set();
  const itemKeys = new Set();

  function add(key, data, existing, same) {
    entries.push({ key, ...data, status: !existing ? 'add' : same ? 'same' : 'conflict', existing });
  }

  for (const [index, row] of draft.companions.entries()) {
    const key = `companion:${index}`;
    if (row?.name === '' && row.active === true) continue;
    try {
      const name = readName(row?.name);
      if (typeof row.active !== 'boolean') throw new Error('동행 상태를 선택해 주세요.');
      if (companionNames.has(name)) throw new Error('입력한 동료 이름이 다른 줄과 같습니다.');
      companionNames.add(name);
      const owner = ownerKey(name);
      const existing = owners.get(owner);
      add(key, { kind: 'companion', name, active: row.active }, existing, existing?.active === row.active);
      if (!existing) owners.set(owner, { name });
    } catch (error) {
      errors.push({ key, message: error.message });
    }
  }

  for (const [index, row] of draft.items.entries()) {
    const key = `item:${index}`;
    if (row?.name === '' && row.quantity === null && row.owner === PLAYER) continue;
    try {
      const name = readName(row?.name);
      const owner = owners.get(row.owner);
      if (row.owner !== PLAYER && !owner) throw new Error('현재 동료 또는 함께 등록할 동료를 선택해 주세요.');
      const quantity = row.quantity === null ? null : readQuantity(row.quantity);
      const itemKey = JSON.stringify([row.owner, name]);
      if (itemKeys.has(itemKey)) throw new Error('같은 소유자의 같은 아이템이 다른 줄에 있습니다.');
      itemKeys.add(itemKey);

      const ownerId = row.owner === PLAYER ? PLAYER : owner.id;
      const existing = ownerId && state.items.find((item) => item.ownerId === ownerId && item.name === name);
      add(key, { kind: 'item', name, quantity, owner: row.owner, ownerName: owner?.name ?? '플레이어' }, existing, existing?.quantity === quantity);
    } catch (error) {
      errors.push({ key, message: error.message });
    }
  }
  return { entries, errors, version: version(state) };
}

export function applyRegistration(state, { draft, expectedVersion, replaceKeys }, newId) {
  const preview = previewRegistration(state, draft);
  if (preview.errors.length || !preview.entries.length) throw new Error('입력 내용을 다시 확인해 주세요.');
  if (preview.version !== expectedVersion) throw new Error('채팅방 기록이 바뀌었습니다. 입력 내용을 다시 미리보기해 주세요.');
  if (!Array.isArray(replaceKeys)) throw new Error('수정할 항목을 다시 선택해 주세요.');
  const conflicts = new Set(preview.entries.filter(({ status }) => status === 'conflict').map(({ key }) => key));
  if (replaceKeys.some((key) => !conflicts.has(key))) throw new Error('수정할 항목을 다시 선택해 주세요.');

  const replacements = new Set(replaceKeys);
  let updated = state;
  for (const entry of preview.entries) {
    if (entry.status !== 'add' && !replacements.has(entry.key)) continue;
    if (entry.kind === 'companion') {
      const { name, active, existing } = entry;
      updated = applyRoomAction(updated, { type: existing ? 'companion.edit' : 'companion.add', id: existing?.id, name, active }, newId);
    } else {
      const { name, quantity, owner, existing } = entry;
      const ownerId = owner === PLAYER ? PLAYER : updated.companions.find(({ name }) => ownerKey(name) === owner)?.id;
      updated = applyRoomAction(updated, { type: existing ? 'item.edit' : 'item.add', id: existing?.id, ownerId, name, quantity }, newId);
    }
  }
  return updated;
}
