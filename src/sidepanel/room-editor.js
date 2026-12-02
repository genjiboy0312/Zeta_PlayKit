const titles = {
  'companion.add': '동료 추가',
  'companion.edit': '동료 수정',
  'companion.delete': '동료 삭제',
  'item.add': '아이템 추가',
  'item.edit': '아이템 수정',
  'item.use': '아이템 사용',
  'item.move': '아이템 이전',
  'item.delete': '아이템 삭제',
};

export const candidateLabels = {
  'companion.join': '동료 합류',
  'companion.leave': '동료 이탈',
  'item.acquire': '아이템 획득',
  'item.lose': '아이템 분실',
  'item.use': '아이템 사용',
  'item.transfer': '아이템 이전',
};

export function createRoomEditor(save) {
  const get = (id) => document.getElementById(`edit-${id}`);
  const dialog = get('dialog');
  const form = get('form');
  const name = get('name');
  const quantity = get('quantity');
  const status = get('status');
  const owner = get('owner');
  let draft;
  let saving = false;

  function field(input, visible) {
    get(`${input.id.slice(5)}-field`).hidden = !visible;
    input.disabled = !visible;
  }

  get('cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    const { roomId, ...action } = draft;
    if (!name.disabled) action.name = name.value;
    if (!status.disabled) action.active = status.value === 'active';
    if (!quantity.disabled) action.quantity = quantity.value === '' ? null : quantity.valueAsNumber;
    if (!owner.disabled) action.ownerId = owner.value;
    saving = true;
    get('cancel').disabled = true;
    get('submit').disabled = true;
    get('error').textContent = '';
    try {
      const { type, candidateId, changeType, name, quantity, ownerId } = action;
      const change = { type: changeType, name, quantity, recipientId: ownerId };
      await save(roomId, type === 'candidate.apply' ? { type, candidateId, change } : action);
      dialog.close();
    } catch (error) {
      get('error').textContent = error.message;
    } finally {
      saving = false;
      get('cancel').disabled = false;
      get('submit').disabled = false;
    }
  });

  return {
    close() { dialog.close(); },

    openCandidate(roomId, entry, owners) {
      if (saving || dialog.open) return;
      form.reset();
      draft = { roomId, type: 'candidate.apply', candidateId: entry.id, changeType: entry.type };
      const isItem = entry.type.startsWith('item.');
      const transfer = entry.type === 'item.transfer';
      field(name, true);
      field(status, false);
      field(quantity, isItem);
      field(owner, transfer);
      name.required = true;
      name.value = entry.name;
      quantity.required = isItem && entry.type !== 'item.acquire';
      quantity.value = isItem ? (entry.quantity ?? '') : '';
      quantity.removeAttribute('max');
      owner.required = transfer;
      const placeholder = new Option('동료를 선택해 주세요', '');
      placeholder.disabled = true;
      owner.replaceChildren(placeholder, ...owners.map(({ label, value }) => new Option(label, value)));
      owner.value = owners.find(({ name }) => name === entry.recipient)?.value ?? '';

      get('title').textContent = candidateLabels[entry.type];
      get('submit').textContent = '이 내용 반영';
      get('submit').classList.remove('danger-action');
      get('help').textContent = '대화에서 찾은 내용입니다. 이름·수량·소유자를 확인하고 필요한 경우 수정해 주세요.';
      get('error').textContent = '';
      dialog.showModal();
    },

    open(roomId, type, { entry, ownerId, owners = [] } = {}) {
      if (saving || dialog.open) return;
      form.reset();
      draft = { roomId, type, id: entry?.id, ownerId, quantity: null };
      const itemData = type === 'item.add' || type === 'item.edit';
      const move = type === 'item.move';
      const use = type === 'item.use';
      const deleting = type.endsWith('.delete');
      const editsName = itemData || type === 'companion.add' || type === 'companion.edit';

      field(name, editsName);
      field(status, type === 'companion.edit');
      field(quantity, itemData || use || (move && entry.quantity !== null));
      field(owner, move);
      name.required = editsName;
      name.value = entry?.name ?? '';
      status.value = entry?.active ? 'active' : 'left';
      quantity.required = !quantity.disabled && !itemData;
      quantity.value = itemData ? (entry?.quantity ?? '') : quantity.disabled ? '' : '1';
      quantity.removeAttribute('max');
      if ((move || use) && entry.quantity !== null) quantity.max = String(entry.quantity);
      owner.required = move;
      owner.replaceChildren(...owners.map(({ value, label }) => new Option(label, value)));

      get('title').textContent = titles[type];
      get('submit').textContent = deleting ? '삭제' : use ? '사용' : move ? '이전' : '저장';
      get('submit').classList.toggle('danger-action', deleting);
      get('help').textContent = deleting ? `${entry.name} 기록을 삭제하시겠습니까?`
        : itemData ? '수량을 비워 두면 미확인으로 기록합니다.'
        : move && entry.quantity === null ? '수량이 미확인인 아이템을 전부 이전합니다.' : '';
      get('error').textContent = '';
      dialog.showModal();
    },
  };
}
