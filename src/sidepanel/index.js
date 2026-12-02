import { buildDemoState, demoRegistrationState } from './demo-state.js';
import { candidateLabels, createRoomEditor } from './room-editor.js';
import { createRegistrationEditor } from './registration-editor.js';
import { PLAYER, storageKey } from '../room-state.js';
import { applyRegistration } from '../room-registration.js';

const get = (id) => document.getElementById(id);
const scenarioSelect = get('scenario');
const ownerSelect = get('owner');
const resetButton = get('reset-turns');
const nextButton = get('next-turn');
const connection = get('connection');
let demo;
let turnIndex = 0;
let demoRegistration;
let roomId = null;
let liveState;
let roomError = '';
let roomRead = 0;
let preferDemo = false;
let sceneCandidates;
let candidateError = '';
let candidateProbeFailed = false;
let candidateRender = '';
let sourceReview;
let undoFeedback = '';
let undoPending = false;
let registrationFeedback = '';

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function card({ name, mark, tone = '', actions = [] }) {
  const row = element('li', 'card');
  const icon = element('span', 'card-icon', name.slice(0, 1));
  icon.setAttribute('aria-hidden', 'true');
  const description = element('strong', 'card-description', name);
  row.append(icon, description, element('span', `card-mark ${tone}`, mark));
  if (actions.length) {
    const buttons = element('div', 'card-actions');
    for (const [label, onClick] of actions) {
      const button = element('button', 'small-button', label);
      button.type = 'button';
      button.setAttribute('aria-label', `${name} ${label}`);
      button.addEventListener('click', onClick);
      buttons.append(button);
    }
    row.append(buttons);
  }
  return row;
}

function showView(view) {
  const navBottom = get('views').getBoundingClientRect().bottom;
  const contentTop = get('view-content').getBoundingClientRect().top;
  if (contentTop < navBottom) window.scrollBy(0, contentTop - navBottom - 8);

  for (const name of ['party', 'inventory', 'notes']) {
    const selected = name === view;
    get(`${name}-tab`).setAttribute('aria-pressed', String(selected));
    get(`${name}-view`).hidden = !selected;
  }
}

function renderReplay() {
  get('turn-progress').textContent = `${turnIndex + 1} / ${demo.turns.length}`;
  get('turn-text').textContent = demo.turns[turnIndex].messages.at(-1).text;
  resetButton.disabled = turnIndex === 0 && !demoRegistration;
  nextButton.disabled = turnIndex === demo.turns.length - 1;
}

function liveMode() {
  return roomId !== null && !preferDemo;
}

function currentDemoState() {
  return demo && buildDemoState(demo.turns.slice(0, turnIndex + 1), demoRegistration);
}

function listOwners(state) {
  return [{ value: PLAYER, label: '플레이어' }, ...state.companions.map(({ id, name, active }) => ({
    value: id,
    label: active ? name : `${name} (이탈)`,
  }))];
}

function renderRecords(state, canEdit) {
  get('party-count').textContent = state ? String(state.companions.filter(({ active }) => active).length) : '';
  const companions = state?.companions ?? [];
  get('party-list').replaceChildren(...companions.map((entry) => card({
    name: entry.name,
    mark: entry.active ? '동행 중' : '이탈',
    tone: entry.active ? 'active' : 'inactive',
    actions: [
      ['소지품 보기', () => {
        ownerSelect.value = entry.id;
        showView('inventory');
        renderData();
        ownerSelect.focus({ preventScroll: true });
      }],
      ...(canEdit ? [
        ['수정', () => editor.open(roomId, 'companion.edit', { entry })],
        ['삭제', () => editor.open(roomId, 'companion.delete', { entry })],
      ] : []),
    ],
  })));
  get('party-empty').hidden = !state || companions.length > 0;

  const owners = listOwners({ companions });
  const previousOwner = ownerSelect.value;
  ownerSelect.replaceChildren(...owners.map(({ label, value }) => new Option(label, value)));
  if (owners.some(({ value }) => value === previousOwner)) ownerSelect.value = previousOwner;
  const items = state?.items.filter((item) => item.ownerId === ownerSelect.value) ?? [];
  const destinations = owners.filter(({ value }) => value !== ownerSelect.value);
  get('item-list').replaceChildren(...items.map((entry) => {
    const actions = [];
    if (canEdit) {
      actions.push(['수정', () => editor.open(roomId, 'item.edit', { entry })]);
      if (entry.quantity !== null) actions.push(['사용', () => editor.open(roomId, 'item.use', { entry })]);
      if (destinations.length) actions.push(['이전', () => editor.open(roomId, 'item.move', { entry, owners: destinations })]);
      actions.push(['삭제', () => editor.open(roomId, 'item.delete', { entry })]);
    }
    return card({ name: entry.name, mark: entry.quantity === null ? '수량 미확인' : `${entry.quantity}개`, actions });
  }));
  get('inventory-empty').hidden = !state || items.length > 0;
}

function renderData() {
  const useLive = liveMode();
  const canEdit = useLive && !!liveState && !roomError;
  const canRegister = useLive ? canEdit : !!demo;
  const feedback = get('room-feedback');
  get('mode-picker').hidden = roomId === null && !demo;
  get('data-mode-field').hidden = roomId === null;
  get('data-mode').value = useLive ? 'live' : 'demo';
  const badge = get('data-badge');
  badge.textContent = useLive ? '채팅방 데이터' : '더미 데이터';
  badge.dataset.mode = useLive ? 'live' : 'demo';
  get('replay').hidden = useLive;
  get('add-companion').hidden = !canEdit;
  get('add-item').hidden = !canEdit;
  get('open-registration').hidden = !canRegister;
  get('registration-status').hidden = !canRegister || !registrationFeedback;
  get('registration-status').textContent = registrationFeedback;
  feedback.textContent = roomError || '채팅방 기록을 불러오는 중입니다.';
  feedback.hidden = !useLive || (!!liveState && !roomError);
  renderRecords(useLive ? liveState : currentDemoState(), canEdit);
  renderCandidates();
  renderUndo();
  renderNotes(useLive ? liveState : undefined, canEdit);
}

const noteDialog = get('note-dialog');
const noteTitle = get('note-title');
const noteBody = get('note-body');
let noteDraft;
let noteSaving = false;

function confirmNoteDeletion(confirming) {
  get('note-actions').hidden = confirming;
  get('note-delete-confirmation').hidden = !confirming;
  noteTitle.readOnly = confirming;
  noteBody.readOnly = confirming;
  get('note-error').textContent = '';
  if (confirming) {
    get('note-delete-message').textContent = `‘${noteDraft.entry.title}’ 메모를 삭제하시겠습니까?`;
    get('note-keep').focus();
  }
}

function openNote(entry) {
  if (!roomId || !liveState || preferDemo || roomError || noteSaving || noteDialog.open) return;
  noteDraft = { room: roomId, entry };
  noteTitle.value = entry?.title ?? '';
  noteBody.value = entry?.body ?? '';
  confirmNoteDeletion(false);
  get('note-delete').hidden = !entry;
  get('note-heading').textContent = entry ? '메모 수정' : '메모 추가';
  noteDialog.showModal();
  noteTitle.focus();
}

async function saveNote(action) {
  if (!noteDraft || noteSaving) return;
  const { room, entry } = noteDraft;
  noteSaving = true;
  const buttons = ['note-save', 'note-cancel', 'note-delete', 'note-keep', 'note-remove'].map(get);
  buttons.forEach((button) => { button.disabled = true; });
  get('note-error').textContent = '';
  try {
    await saveVerifiedChange(room, { ...action, id: entry?.id, previous: entry });
    noteDialog.close();
  } catch (error) {
    get('note-error').textContent = error.message;
  } finally {
    noteSaving = false;
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function renderNotes(state, editable) {
  const notes = state?.notes ?? [];
  get('note-list').replaceChildren(...notes.map((entry) => {
    const row = element('li', 'note-row');
    const button = element('button', 'note-button', entry.title);
    button.type = 'button';
    button.disabled = !editable;
    button.addEventListener('click', () => openNote(entry));
    row.append(button);
    return row;
  }));
  const hint = get('note-empty');
  hint.hidden = notes.length > 0;
  hint.textContent = state ? '저장한 메모가 없습니다.' : '현재 채팅방에서 메모를 저장할 수 있습니다.';
  get('add-note').hidden = !editable;
}

function renderUndo() {
  const entry = liveState?.lastCandidateChange;
  const section = get('chat-undo');
  section.hidden = roomId === null || preferDemo || !!roomError || (!entry && !undoFeedback);
  if (section.hidden) return;
  get('undo-chat-change').hidden = !entry;
  get('undo-chat-change').disabled = undoPending;
  get('chat-undo-summary').textContent = entry ? `${candidateLabels[entry.type]} · ${entry.name}` : '';
  const changed = entry && sourceReview?.id === entry.sourceId && !sourceReview.candidateIds.includes(entry.candidateId);
  get('chat-undo-status').textContent = undoFeedback || (changed ? '원본 응답에서 이 변경을 찾을 수 없습니다. 제타에서 대화를 바꾸셨다면 이번 반영을 되돌릴 수 있습니다.' : '제타에서 대화를 되돌렸다면 PlayKit에 반영된 변경도 취소할 수 있습니다.');
}

function renderCandidates() {
  const section = get('candidates');
  const render = roomId !== null && !preferDemo;
  section.hidden = !render;
  const shortcut = get('candidate-shortcut');
  if (!render) {
    shortcut.hidden = true;
    return;
  }

  const decided = new Set(liveState?.decidedCandidateIds ?? []);
  const pending = liveState && !roomError ? (sceneCandidates ?? []).filter(({ id }) => !decided.has(id)) : [];
  shortcut.hidden = pending.length === 0;
  const status = candidateError || (candidateProbeFailed ? '변경 후보를 읽지 못했습니다.' : '') || (!sceneCandidates ? '채팅 화면을 확인하는 중입니다.'
    : pending.length ? '' : '현재 화면에서 확인할 새 후보가 없습니다.');
  const signature = JSON.stringify([roomId, status, pending]);
  if (signature === candidateRender) return;
  candidateRender = signature;
  shortcut.textContent = `변경 후보 ${pending.length}`;
  get('candidate-status').textContent = status;
  get('candidate-list').replaceChildren(...pending.map((entry) => {
    const summary = entry.recipient ? `${entry.name} → ${entry.recipient}` : entry.name;
    const quantity = entry.quantity === null ? '수량 미확인' : entry.quantity === undefined ? '' : `${entry.quantity}개`;
    return card({
      name: `${candidateLabels[entry.type]} · ${summary}`,
      mark: quantity,
      actions: [
        ['확인', () => editor.openCandidate(roomId, entry, liveState.companions.map(({ id, name }) => ({ value: id, label: name, name })))],
        ['무시', () => dismissCandidate(entry.id)],
      ],
    });
  }));
}

async function requestStorage(type, targetRoom, action) {
  const response = await chrome.runtime.sendMessage({ type, roomId: targetRoom, action });
  if (!response?.ok) throw new Error(response?.error ?? '채팅방 저장소에 연결할 수 없습니다.');
  return response;
}

async function restoreRoom(targetRoom) {
  const read = ++roomRead;
  try {
    const response = await requestStorage('playkit:room-read', targetRoom);
    if (read !== roomRead || roomId !== targetRoom) return;
    liveState = response.state;
    roomError = '';
  } catch {
    if (read !== roomRead || roomId !== targetRoom) return;
    roomError = '기록을 불러오지 못했습니다. 패널을 다시 열어 주세요.';
  }
  if (!preferDemo) renderData();
}

function selectRoom(nextRoom) {
  if (roomId === nextRoom) return;
  editor.close();
  registration.close();
  noteDialog.close();
  roomId = nextRoom;
  liveState = undefined;
  roomError = '';
  sceneCandidates = undefined;
  sourceReview = undefined;
  undoFeedback = '';
  registrationFeedback = '';
  candidateError = '';
  candidateProbeFailed = false;
  ownerSelect.value = PLAYER;
  renderData();
  if (roomId) restoreRoom(roomId);
}

async function saveVerifiedChange(targetRoom, action) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const readRoom = () => tab?.id === undefined ? null
    : chrome.tabs.sendMessage(tab.id, { type: 'playkit:room' }, { frameId: 0 }).catch(() => null);
  const latest = await readRoom();
  if (roomId !== targetRoom || latest?.roomId !== targetRoom) throw new Error('채팅방이 바뀌었습니다.');

  if (action.type === 'candidate.apply' || action.type === 'candidate.dismiss') {
    const scene = latest.hasScene && await chrome.tabs.sendMessage(tab.id, { type: 'playkit:scene', includeCandidates: true }).catch(() => null);
    const [current, [activeTab]] = await Promise.all([readRoom(), chrome.tabs.query({ active: true, currentWindow: true })]);
    if (current?.roomId !== targetRoom || activeTab?.id !== tab.id) throw new Error('채팅방이 바뀌었습니다.');
    const candidate = scene?.candidates?.find(({ id }) => id === action.candidateId);
    if (!candidate) {
      throw new Error('대화가 바뀌었거나 화면에서 사라졌습니다. 후보를 다시 확인해 주세요.');
    }
    if (action.type === 'candidate.apply') action = { ...action, sourceId: candidate.sourceId };
    candidateError = '';
  }

  await requestStorage('playkit:room-change', targetRoom, action);
  if (roomId === targetRoom) {
    if (action.type === 'candidate.apply') undoFeedback = '';
    await restoreRoom(targetRoom);
  }
}

const editor = createRoomEditor(saveVerifiedChange);
const registration = createRegistrationEditor(
  () => liveMode() ? liveState : currentDemoState(),
  async (target, action) => {
    if (liveMode()) {
      await saveVerifiedChange(target, action);
      return;
    }
    if (target !== demo?.roomId) throw new Error('시나리오가 바뀌었습니다.');
    const updated = applyRegistration(currentDemoState(), action, () => crypto.randomUUID());
    demoRegistration = { turnIndex, state: demoRegistrationState(updated) };
  },
  (target) => {
    if (target !== (liveMode() ? roomId : demo?.roomId)) return;
    registrationFeedback = liveMode() ? '이 채팅방에 등록 내용을 저장했습니다.' : '더미 시나리오에 등록 내용을 반영했습니다.';
    if (!liveMode()) renderReplay();
    renderData();
  },
);
const dismissing = new Set();

async function dismissCandidate(candidateId) {
  const targetRoom = roomId;
  const key = `${targetRoom}:${candidateId}`;
  if (dismissing.has(key)) return;
  dismissing.add(key);
  candidateError = '';
  try {
    await saveVerifiedChange(targetRoom, { type: 'candidate.dismiss', candidateId });
  } catch (error) {
    if (roomId === targetRoom) candidateError = error.message;
  } finally {
    dismissing.delete(key);
    renderCandidates();
  }
}

get('undo-chat-change').addEventListener('click', async () => {
  const targetRoom = roomId;
  const candidateId = liveState?.lastCandidateChange?.candidateId;
  if (!targetRoom || !candidateId || undoPending) return;
  undoPending = true;
  undoFeedback = '';
  renderUndo();
  try {
    await saveVerifiedChange(targetRoom, { type: 'candidate.undo', candidateId });
    if (roomId === targetRoom) undoFeedback = '직전 대화 반영을 되돌렸습니다.';
  } catch (error) {
    if (roomId === targetRoom) undoFeedback = error.message;
  } finally {
    undoPending = false;
    renderUndo();
  }
});

async function loadDemo() {
  const response = await fetch('../fixtures/scenarios.json');
  if (!response.ok) throw new Error('Fixture unavailable');
  const scenarios = await response.json();
  demo = scenarios[0];
  scenarioSelect.replaceChildren(...scenarios.map(({ title, roomId }) => new Option(title, roomId)));
  scenarioSelect.disabled = false;
  scenarioSelect.addEventListener('change', () => {
    demo = scenarios.find(({ roomId }) => roomId === scenarioSelect.value);
    turnIndex = 0;
    demoRegistration = undefined;
    registrationFeedback = '';
    ownerSelect.value = 'player';
    renderReplay();
    renderData();
  });
  resetButton.addEventListener('click', () => {
    turnIndex = 0;
    demoRegistration = undefined;
    registrationFeedback = '';
    renderReplay();
    renderData();
  });
  nextButton.addEventListener('click', () => {
    turnIndex += 1;
    renderReplay();
    renderData();
  });
  renderReplay();
  renderData();
}

function showConnection(state, title, entries) {
  const signature = JSON.stringify([state, title, entries]);
  if (connection.dataset.signature === signature) return;
  connection.dataset.signature = signature;
  connection.dataset.state = state;
  get('connection-status').textContent = title;
  get('connection-details').replaceChildren(...entries.map(([label, value]) => {
    const entry = element('div', 'reading');
    entry.append(element('dt', '', label), element('dd', '', value));
    return entry;
  }));
}

async function probeRoom() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) {
    selectRoom(null);
    return;
  }

  const readRoom = () => chrome.tabs.sendMessage(tab.id, { type: 'playkit:room' }, { frameId: 0 });
  const room = await readRoom();
  if (room?.status !== 'room') {
    selectRoom(null);
    showConnection('idle', '제타 채팅방 대기 중', [['안내', '제타에서 플레이 중인 방을 열어 주세요.']]);
    return;
  }

  const scene = room.hasScene
    ? await chrome.tabs.sendMessage(tab.id, {
      type: 'playkit:scene',
      includeCandidates: !preferDemo,
      reviewSourceId: roomId === room.roomId ? liveState?.lastCandidateChange?.sourceId : null,
    }).catch(() => null)
    : null;
  const [current, [activeTab]] = await Promise.all([
    readRoom(),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  if (activeTab?.id !== tab.id || current?.roomId !== room.roomId) return;
  selectRoom(room.roomId);

  const details = [['채팅방', room.roomId]];
  if (scene?.status !== 'ready' || !current.hasScene) {
    sceneCandidates = undefined;
    sourceReview = undefined;
    candidateProbeFailed = false;
    renderCandidates();
    renderUndo();
    details.push(['안내', '메시지 목록과 입력창을 아직 읽을 수 없습니다.']);
    showConnection('waiting', '채팅방 확인 · 메시지 대기 중', details);
    return;
  }

  details.push(
    ['현재 렌더링된 대화 묶음', String(scene.rowCount)],
    ['플레이어', String(scene.counts.player)],
    ['인물 대사', String(scene.counts.character)],
    ['내레이션', String(scene.counts.narration)],
  );
  if (scene.counts.unknown) details.push(['미분류', String(scene.counts.unknown)]);
  sceneCandidates = scene.candidates;
  sourceReview = scene.reviewedSource;
  candidateProbeFailed = scene.candidateError === true;
  renderCandidates();
  renderUndo();
  showConnection('ready', '제타 채팅방 연결됨', details);
}

function startConnectionCheck() {
  if (!globalThis.chrome?.tabs?.sendMessage) {
    showConnection('idle', '브라우저 미리보기', [['안내', '실제 채팅방 상태는 Chrome 확장 패널에서 확인할 수 있습니다.']]);
    return;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && roomId && Object.hasOwn(changes, storageKey(roomId))) restoreRoom(roomId);
  });

  async function check() {
    try {
      await probeRoom();
    } catch {
      selectRoom(null);
      showConnection('idle', '제타 채팅방 대기 중', [['안내', '제타에서 플레이 중인 방을 열거나 새로고침해 주세요.']]);
    } finally {
      setTimeout(check, 1250);
    }
  }

  check();
}

get('party-tab').addEventListener('click', () => showView('party'));
get('inventory-tab').addEventListener('click', () => showView('inventory'));
get('notes-tab').addEventListener('click', () => showView('notes'));
get('add-note').addEventListener('click', () => openNote());
get('note-cancel').addEventListener('click', () => noteDialog.close());
get('note-delete').addEventListener('click', () => confirmNoteDeletion(true));
get('note-keep').addEventListener('click', () => {
  confirmNoteDeletion(false);
  get('note-delete').focus();
});
get('note-remove').addEventListener('click', () => saveNote({ type: 'note.delete' }));
noteDialog.addEventListener('cancel', (event) => {
  if (noteSaving) event.preventDefault();
});
get('note-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!get('note-delete-confirmation').hidden) return;
  saveNote({ type: noteDraft?.entry ? 'note.edit' : 'note.add', title: noteTitle.value, body: noteBody.value });
});
get('data-mode').addEventListener('change', (event) => {
  preferDemo = event.target.value === 'demo';
  registrationFeedback = '';
  sceneCandidates = undefined;
  sourceReview = undefined;
  undoFeedback = '';
  candidateError = '';
  candidateProbeFailed = false;
  editor.close();
  registration.close();
  noteDialog.close();
  ownerSelect.value = PLAYER;
  renderData();
});
ownerSelect.addEventListener('change', renderData);
get('add-companion').addEventListener('click', () => editor.open(roomId, 'companion.add'));
get('add-item').addEventListener('click', () => editor.open(roomId, 'item.add', { ownerId: ownerSelect.value }));
get('open-registration').addEventListener('click', () => {
  const target = liveMode() ? liveState && !roomError && roomId : demo?.roomId;
  if (!target) return;
  registrationFeedback = '';
  renderData();
  registration.open(target);
});
loadDemo().catch(() => {
  get('turn-text').textContent = '더미 대화를 불러오지 못했습니다. 확장 프로그램을 다시 빌드해 주세요.';
});
startConnectionCheck();
