import { buildDemoState } from './demo-state.js';

const get = (id) => document.getElementById(id);
const scenarioSelect = get('scenario');
const ownerSelect = get('owner');
const resetButton = get('reset-turns');
const nextButton = get('next-turn');
const connection = get('connection');
let demo;
let turnIndex = 0;

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function card({ name, mark, tone = '' }) {
  const row = element('li', 'card');
  const icon = element('span', 'card-icon', name.slice(0, 1));
  icon.setAttribute('aria-hidden', 'true');
  const description = element('strong', 'card-description', name);
  row.append(icon, description, element('span', `card-mark ${tone}`, mark));
  return row;
}

function showView(view) {
  for (const name of ['party', 'inventory']) {
    const selected = name === view;
    get(`${name}-tab`).setAttribute('aria-pressed', String(selected));
    get(`${name}-view`).hidden = !selected;
  }
}

function renderDemo() {
  const state = buildDemoState(demo.turns.slice(0, turnIndex + 1));
  const activeCount = state.companions.filter(({ active }) => active).length;
  get('party-count').textContent = String(activeCount);
  get('party-list').replaceChildren(...state.companions.map(({ name, active }) => card({
    name,
    mark: active ? '동행 중' : '이탈',
    tone: active ? 'active' : 'inactive',
  })));
  get('party-empty').hidden = state.companions.length > 0;

  const previousOwner = ownerSelect.value;
  ownerSelect.replaceChildren(new Option('플레이어', 'player'), ...state.companions.map(({ name, active }) =>
    new Option(active ? name : `${name} (이탈)`, name)));
  if ([...ownerSelect.options].some(({ value }) => value === previousOwner)) ownerSelect.value = previousOwner;
  const items = state.items.filter(({ owner }) => owner === ownerSelect.value);
  get('item-list').replaceChildren(...items.map(({ name, quantity }) => card({
    name,
    mark: quantity === null ? '수량 미확인' : `${quantity}개`,
  })));
  get('inventory-empty').hidden = items.length > 0;

  get('turn-progress').textContent = `${turnIndex + 1} / ${demo.turns.length}`;
  get('turn-text').textContent = demo.turns[turnIndex].messages.at(-1).text;
  resetButton.disabled = turnIndex === 0;
  nextButton.disabled = turnIndex === demo.turns.length - 1;
}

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
    ownerSelect.value = 'player';
    renderDemo();
  });
  ownerSelect.addEventListener('change', renderDemo);
  resetButton.addEventListener('click', () => {
    turnIndex = 0;
    renderDemo();
  });
  nextButton.addEventListener('click', () => {
    turnIndex += 1;
    renderDemo();
  });
  renderDemo();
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
  if (tab?.id === undefined) return;

  const readRoom = () => chrome.tabs.sendMessage(tab.id, { type: 'playkit:room' }, { frameId: 0 });
  const room = await readRoom();
  if (room?.status !== 'room') {
    showConnection('idle', '제타 채팅방 대기 중', [['안내', '제타에서 플레이 중인 방을 열어 주세요.']]);
    return;
  }

  const scene = room.hasScene
    ? await chrome.tabs.sendMessage(tab.id, { type: 'playkit:scene' }).catch(() => null)
    : null;
  const [current, [activeTab]] = await Promise.all([
    readRoom(),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  if (activeTab?.id !== tab.id || current?.roomId !== room.roomId) return;

  const details = [['채팅방', room.roomId]];
  if (scene?.status !== 'ready' || !current.hasScene) {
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
  showConnection('ready', '제타 채팅방 연결됨', details);
}

function startConnectionCheck() {
  if (!globalThis.chrome?.tabs?.sendMessage) {
    showConnection('idle', '브라우저 미리보기', [['안내', '실제 채팅방 상태는 Chrome 확장 패널에서 확인할 수 있습니다.']]);
    return;
  }

  async function check() {
    try {
      await probeRoom();
    } catch {
      showConnection('idle', '제타 채팅방 대기 중', [['안내', '제타에서 플레이 중인 방을 열거나 새로고침해 주세요.']]);
    } finally {
      setTimeout(check, 1250);
    }
  }

  check();
}

get('party-tab').addEventListener('click', () => showView('party'));
get('inventory-tab').addEventListener('click', () => showView('inventory'));
loadDemo().catch(() => {
  get('turn-text').textContent = '더미 대화를 불러오지 못했습니다. 확장 프로그램을 다시 빌드해 주세요.';
});
startConnectionCheck();
