import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { buildDemoState, demoRegistrationState } from '../src/sidepanel/demo-state.js';
import { applyRegistration, previewRegistration } from '../src/room-registration.js';

const agent = fileURLToPath(new URL('../MyAIAgent/scenario-agent.mjs', import.meta.url));
const [shelter, concourse, checkpoint] = JSON.parse(execFileSync(process.execPath, [agent, '--json']));

test('demo replays owners, quantity, departures and duplicate messages', () => {
  const { turns } = shelter;
  const visible = (entries) => entries.map(({ id, ...entry }) => entry);
  assert.deepEqual(visible(buildDemoState(turns.slice(0, 2)).companions), [{ name: '유진', active: true }]);
  const water = { ownerId: 'player', name: '생수', quantity: 2 };
  assert.deepEqual(visible(buildDemoState([...turns.slice(0, 4), turns[3]]).items), [water]);
  assert.deepEqual(visible(buildDemoState(turns.slice(0, 5)).items), [{ ...water, quantity: 1 }]);
  const final = buildDemoState(turns);
  assert.deepEqual({ companions: visible(final.companions), items: visible(final.items) }, {
    companions: [{ name: '유진', active: true }, { name: '서하', active: false }],
    items: [{ ownerId: 'demo:서하', name: '생수', quantity: 1 }, { ownerId: 'player', name: '붕대', quantity: null }],
  });
  assert.deepEqual(buildDemoState(concourse.turns).items, []);
  assert.deepEqual(buildDemoState(checkpoint.turns), { companions: [], items: [] });
});

test('demo registration applies after the current turn and keeps player and companion ownership distinct', () => {
  const turns = shelter.turns.slice(0, 5);
  const opening = buildDemoState(turns.slice(0, 1));
  const draft = {
    companions: [{ name: 'player', active: true }],
    items: [{ name: '생수', owner: 'player', quantity: 3 }, { name: '생수', owner: 'companion:player', quantity: 7 }],
  };
  let nextId = 0;
  const room = applyRegistration(opening, { draft, expectedVersion: previewRegistration(opening, draft).version, replaceKeys: [] }, () => String(++nextId));
  const registration = { turnIndex: 0, state: demoRegistrationState(room) };
  const result = buildDemoState(turns, registration);
  assert.deepEqual(result.items.map(({ ownerId, quantity }) => [ownerId, quantity]), [['player', 4], ['demo:player', 7]]);
  assert.deepEqual(buildDemoState(turns).items.map(({ quantity }) => quantity), [1]);
});

function loadContentScript(file, location, elements) {
  let listener;
  const runtime = { id: 'playkit', onMessage: { addListener(fn) { listener = fn; } } };
  const document = {
    querySelector: (selector) => elements[selector] ?? null,
    querySelectorAll: (selector) => elements[selector] ?? [],
  };
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  runInNewContext(source, { chrome: { runtime }, document, location });
  return (type, id = runtime.id) => {
    let result;
    listener?.({ type }, { id }, (response) => { result = structuredClone(response); });
    return result;
  };
}

test('room probe observes route changes and requires the observed iframe URL', () => {
  const location = { pathname: '/ko/escape-from-seoul' };
  const elements = { 'iframe[title="scene"][src]': [] };
  const read = loadContentScript('zeta-room.js', location, elements);
  assert.deepEqual(read('playkit:room'), { status: 'not-room' });

  const roomId = 'a0000000-0000-0000-0000-000000000001';
  location.pathname = `/ko/rooms/${roomId}`;
  elements['iframe[title="scene"][src]'] = [{ src: 'https://other.example/v1/index.html' }];
  assert.deepEqual(read('playkit:room'), { status: 'room', roomId, hasScene: false });
  elements['iframe[title="scene"][src]'] = [{ src: 'https://frame.pingpong.ai/v1/index.html#ignored' }];
  assert.deepEqual(read('playkit:room'), { status: 'room', roomId, hasScene: true });
  assert.equal(read('playkit:room', 'another-extension'), undefined);
});

test('scene probe aggregates observed bubble classes and skips inactive variants', () => {
  function bubble(css, text, inSlide = false) {
    return {
      closest: () => inSlide ? {} : null,
      querySelector: () => ({ innerText: text }),
      classList: { contains: (token) => css === token },
    };
  }
  const row = (all, active) => ({
    querySelector: () => active ? { querySelectorAll: () => active } : null,
    querySelectorAll: () => all,
  });
  const elements = {
    '[data-testid="composer-input-box"] textarea': {},
    '[role="log"][aria-label="Chat messages"]': { querySelectorAll: () => [
      row([bubble('bg-bubble-user', '플레이어')]),
      row([bubble('bg-gray-main', '다른 응답')], [bubble('bg-gray-main', '내레이션'), bubble('bg-gray-sub1', '인물 대사')]),
      row([bubble('bg-gray-main', '    '), bubble('other', '비활성', true)]),
    ] },
  };
  const read = loadContentScript('zeta-scene.js', { ancestorOrigins: ['https://zeta-ai.io'] }, elements);
  assert.deepEqual(read('playkit:scene'), {
    status: 'ready', rowCount: 2, counts: { player: 1, character: 1, narration: 1, unknown: 0 },
  });
  delete elements['[data-testid="composer-input-box"] textarea'];
  assert.deepEqual(read('playkit:scene'), { status: 'unavailable' });
  const unrelated = loadContentScript('zeta-scene.js', { ancestorOrigins: ['https://other.example'] }, elements);
  assert.equal(unrelated('playkit:scene'), undefined);
});
