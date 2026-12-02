export const PLAYER = 'player';

export function storageKey(roomId) {
  if (typeof roomId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(roomId)) {
    throw new TypeError('유효한 제타 채팅방을 열어 주세요.');
  }
  return `room:${roomId.toLowerCase()}`;
}

export function emptyRoom() {
  return { schemaVersion: 1, companions: [], items: [], decidedCandidateIds: [] };
}

export function readName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 1 || name.length > 80) throw new Error('이름을 1~80자로 입력해 주세요.');
  return name;
}

export function readQuantity(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('수량은 1 이상의 정수로 입력해 주세요.');
  return value;
}

export function applyRoomAction(previous, action, newId) {
  const state = structuredClone(previous);
  const { companions, items } = state;
  const companion = action.type === 'companion.add' ? undefined : companions.find(({ id }) => id === action.id);
  const item = action.type === 'item.add' ? undefined : items.find(({ id }) => id === action.id);

  function requireOwner(ownerId) {
    if (ownerId !== PLAYER && !companions.some(({ id }) => id === ownerId)) {
      throw new Error('소유자를 선택해 주세요.');
    }
  }

  function removeItem() {
    items.splice(items.indexOf(item), 1);
  }

  function subtractItem() {
    const amount = readQuantity(action.quantity);
    if (item.quantity === null) throw new Error('먼저 보유 수량을 입력해 주세요.');
    if (amount > item.quantity) throw new Error('보유 수량을 초과했습니다.');
    item.quantity -= amount;
    if (item.quantity === 0) removeItem();
  }

  switch (action.type) {
    case 'note.add':
    case 'note.edit':
    case 'note.delete': {
      const notes = state.notes ??= [];
      const adding = action.type === 'note.add';
      const note = notes.find(({ id }) => id === action.id);
      if (!adding && !note) throw new Error('메모를 찾을 수 없습니다.');
      if (!adding && (note.title !== action.previous?.title || note.body !== action.previous?.body)) {
        throw new Error('이 메모가 바뀌었습니다. 메모를 다시 열어 확인해 주세요.');
      }
      if (action.type === 'note.delete') {
        notes.splice(notes.indexOf(note), 1);
        break;
      }
      const title = typeof action.title === 'string' ? action.title.trim() : '';
      if (!title || title.length > 80) throw new Error('메모 제목을 1~80자로 입력해 주세요.');
      if (typeof action.body !== 'string' || action.body.length > 10000) throw new Error('메모 내용은 10,000자까지 입력할 수 있습니다.');
      if (adding) notes.push({ id: newId(), title, body: action.body });
      else Object.assign(note, { title, body: action.body });
      break;
    }
    case 'companion.add':
    case 'companion.edit': {
      const name = readName(action.name);
      if (action.type === 'companion.edit' && !companion) throw new Error('동료를 찾을 수 없습니다.');
      if (companions.some((entry) => entry !== companion && entry.name === name)) throw new Error('같은 이름의 동료가 있습니다.');
      if (companion) Object.assign(companion, { name, active: action.active === true });
      else companions.push({ id: newId(), name, active: action.active !== false });
      break;
    }
    case 'companion.delete':
      if (!companion) throw new Error('동료를 찾을 수 없습니다.');
      if (items.some(({ ownerId }) => ownerId === companion.id)) throw new Error('동료의 아이템을 이전하거나 삭제한 뒤 동료를 삭제해 주세요.');
      companions.splice(companions.indexOf(companion), 1);
      break;
    case 'item.add':
    case 'item.edit': {
      if (action.type === 'item.edit' && !item) throw new Error('아이템을 찾을 수 없습니다.');
      const name = readName(action.name);
      const ownerId = item?.ownerId ?? action.ownerId;
      requireOwner(ownerId);
      const quantity = action.quantity === null ? null : readQuantity(action.quantity);
      if (items.some((entry) => entry !== item && entry.ownerId === ownerId && entry.name === name)) {
        throw new Error('이 소유자에게 같은 이름의 아이템이 있습니다.');
      }
      if (item) Object.assign(item, { name, quantity });
      else items.push({ id: newId(), ownerId, name, quantity });
      break;
    }
    case 'item.use':
      if (!item) throw new Error('아이템을 찾을 수 없습니다.');
      subtractItem();
      break;
    case 'item.move': {
      if (!item) throw new Error('아이템을 찾을 수 없습니다.');
      requireOwner(action.ownerId);
      if (action.ownerId === item.ownerId) throw new Error('다른 소유자를 선택해 주세요.');
      const quantity = item.quantity === null ? null : readQuantity(action.quantity);
      if (quantity === null && action.quantity !== null) throw new Error('수량이 미확인인 아이템은 전부 이전해 주세요.');
      const target = items.find((entry) => entry.ownerId === action.ownerId && entry.name === item.name);

      if (quantity === null) removeItem();
      else subtractItem();
      if (target) {
        target.quantity = quantity === null || target.quantity === null ? null : readQuantity(target.quantity + quantity);
      } else {
        items.push({ id: items.includes(item) ? newId() : item.id, ownerId: action.ownerId, name: item.name, quantity });
      }
      break;
    }
    case 'item.delete':
      if (!item) throw new Error('아이템을 찾을 수 없습니다.');
      removeItem();
      break;
    default:
      throw new Error('지원되지 않는 변경입니다.');
  }

  return state;
}
