import { MAX_REGISTRATION_ROWS, previewRegistration, registrationOwners } from '../room-registration.js';

export function createRegistrationEditor(getState, save, onSaved) {
  const get = (id) => document.getElementById('registration-' + id);
  const form = get('form');
  const dialog = get('dialog');
  let roomId;
  let pending;
  let saving = false;

  const rows = (kind) => Array.from(get(kind === 'companion' ? 'companions' : 'items').children);
  const statusText = (active) => active ? '동행 중' : '이탈';
  const quantityText = (quantity) => quantity === null ? '수량 미확인' : quantity + '개';

  function readCompanions() {
    return rows('companion').map((row) => ({
      name: row.querySelector('[data-name]').value.trim(),
      active: row.querySelector('[data-active]').value === 'active',
    }));
  }

  function readDraft() {
    return {
      companions: readCompanions(),
      items: rows('item').map((row) => {
        const input = row.querySelector('[data-quantity]').value.trim();
        return {
          name: row.querySelector('[data-name]').value.trim(),
          owner: row.querySelector('[data-owner]').value,
          quantity: input === '' ? null : /^[0-9]+$/.test(input) ? Number(input) : Number.NaN,
        };
      }),
    };
  }

  function refreshRows() {
    const state = getState();
    if (!state) return;
    for (const [kind, label] of [['companion', '동료'], ['item', '아이템']]) {
      const fields = rows(kind);
      fields.forEach((row, index) => {
        row.querySelector('legend').textContent = label + ' ' + (index + 1);
        row.querySelector('[data-remove-row]').setAttribute('aria-label', label + ' ' + (index + 1) + ' 줄 삭제');
      });
      form.querySelector('[data-add-row=' + kind + ']').disabled = fields.length >= MAX_REGISTRATION_ROWS;
    }

    const owners = registrationOwners(state, readCompanions());
    for (const row of rows('item')) {
      const control = row.querySelector('[data-owner]');
      const previous = control.value;
      const prompt = new Option('소유자를 다시 선택해 주세요', '');
      prompt.disabled = true;
      control.replaceChildren(prompt, ...owners.map(({ value, label }) => new Option(label, value)));
      control.value = owners.some(({ value }) => value === previous) ? previous : '';
    }
  }

  function addRow(kind, focus = false) {
    const host = get(kind === 'companion' ? 'companions' : 'items');
    if (host.children.length >= MAX_REGISTRATION_ROWS) return;
    const row = get(kind + '-row').content.firstElementChild.cloneNode(true);
    host.append(row);
    refreshRows();
    if (kind === 'item') row.querySelector('[data-owner]').value = 'player';
    if (focus) row.querySelector('[data-name]').focus();
  }

  function switchStep(preview) {
    get('preview').hidden = !preview;
    get('inputs').hidden = preview;
    get('back').hidden = !preview;
    get('submit').textContent = preview ? '한 번에 저장' : '미리보기';
    if (!preview) pending = undefined;
    const target = preview ? get('preview').querySelector('h3') : form.querySelector('[data-name]');
    if (preview) target.tabIndex = -1;
    target?.focus();
  }

  function showPreview() {
    const current = getState();
    if (!current) throw new Error('채팅방 기록을 먼저 불러와 주세요.');
    const draft = readDraft();
    const preview = previewRegistration(current, draft);
    for (const entry of form.querySelectorAll('[data-row-error]')) entry.textContent = '';
    for (const { key, message } of preview.errors) {
      const [kind, index] = key.split(':');
      rows(kind)[Number(index)].querySelector('[data-row-error]').textContent = message;
    }
    if (preview.errors.length) throw new Error('표시된 줄의 입력을 확인해 주세요.');
    if (!preview.entries.length) throw new Error('등록할 동료나 아이템을 입력해 주세요.');

    pending = { draft, expectedVersion: preview.version };
    get('preview-list').replaceChildren(...preview.entries.map((entry) => {
      const row = document.createElement('li');
      row.className = 'registration-preview-row';
      const title = document.createElement('strong');
      title.textContent = entry.kind === 'companion' ? entry.name : entry.ownerName + ' · ' + entry.name;
      const value = entry.kind === 'companion' ? statusText : quantityText;
      const proposed = value(entry.kind === 'companion' ? entry.active : entry.quantity);
      const result = document.createElement('p');
      result.className = 'editor-note';
      row.append(title, result);
      if (entry.status !== 'conflict') {
        result.textContent = proposed + (entry.status === 'add' ? ' · 신규 등록' : ' · 기존 유지');
        return row;
      }
      const previous = value(entry.kind === 'companion' ? entry.existing.active : entry.existing.quantity);
      result.textContent = '현재 ' + previous + ' · 입력 ' + proposed;
      const label = document.createElement('label');
      label.className = 'registration-choice';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = entry.key;
      label.append(input, ' ' + title.textContent + ' 기록 수정');
      row.append(label);
      return row;
    }));
    switchStep(true);
  }

  form.addEventListener('input', (event) => {
    if (event.target.matches('#registration-companions [data-name]')) refreshRows();
  });
  form.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.addRow) addRow(button.dataset.addRow, true);
    if (button?.hasAttribute('data-remove-row')) {
      const row = button.closest('fieldset');
      const kind = row.parentElement.id.endsWith('companions') ? 'companion' : 'item';
      row.remove();
      refreshRows();
      form.querySelector('[data-add-row=' + kind + ']').focus();
    }
  });

  get('back').addEventListener('click', () => {
    get('error').textContent = '';
    refreshRows();
    switchStep(false);
  });
  get('cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    get('error').textContent = '';
    if (!pending) {
      try { showPreview(); } catch (error) { get('error').textContent = error.message; }
      return;
    }

    const target = roomId;
    const replaceKeys = Array.from(get('preview-list').querySelectorAll('input:checked'), (input) => input.value);
    saving = true;
    for (const id of ['submit', 'cancel', 'back']) get(id).disabled = true;
    try {
      await save(target, { type: 'room.register', ...pending, replaceKeys });
      dialog.close();
      onSaved(target);
    } catch (error) {
      if (dialog.open) get('error').textContent = error.message;
    } finally {
      saving = false;
      for (const id of ['submit', 'cancel', 'back']) get(id).disabled = false;
    }
  });

  return {
    open(target) {
      if (saving || dialog.open) return;
      roomId = target;
      get('companions').replaceChildren();
      get('items').replaceChildren();
      get('error').textContent = '';
      addRow('companion');
      addRow('item');
      dialog.showModal();
      switchStep(false);
    },
    close() { dialog.close(); },
  };
}
