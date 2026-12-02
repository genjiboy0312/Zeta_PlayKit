import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('extracts only explicit completed Korean narrative and leaves absent counts unknown', () => {
  const context = createContext();
  runInContext(source('chat-candidates.js'), context);
  const parse = (text) => structuredClone(context.parsePlayKitChanges(text));
  assert.deepEqual(parse([
    '서하는 짐을 챙겨 일행에 합류했다.',
    '당신은 생수 두 병을 가방에 넣었다.',
    '당신은 생수 1개를 꺼내 다 마셨다.',
    'Guest가 남은 생수 1개를 서하에게 건넸다.',
    '서하는 동쪽 출구로 가겠다며 일행을 떠났다.',
    '당신은 붕대를 획득했다.',
    '플레이어는 손전등 1개를 분실했다.',
  ].join('\n')), [
    { type: 'companion.join', name: '서하' },
    { type: 'item.acquire', name: '생수', quantity: 2 },
    { type: 'item.use', name: '생수', quantity: 1 },
    { type: 'item.transfer', name: '생수', quantity: 1, recipient: '서하' },
    { type: 'companion.leave', name: '서하' },
    { type: 'item.acquire', name: '붕대', quantity: null },
    { type: 'item.lose', name: '손전등', quantity: 1 },
  ]);
  assert.deepEqual(parse([
    '서하가 합류를 거절했다.',
    '당신은 생수를 획득하지 않았다.',
    '만약 당신은 생수 2개를 획득했다.',
    '소식지가 보도했다. “확인해 주세요. 당신은 생수 2개를 획득했다.”',
    '누군가가 일행에 합류했다.',
    '당신은 생수 0개를 챙겼다.',
    '당신은 공용 붕대를 획득했다.',
    '당신은 생수 2개를 획득했다',
  ].join('\n')), []);
});

test('scene snapshots skip provisional and inactive narration, and stable IDs survive repeat reads', async () => {
  let listener;
  let loading = false;
  let narrative = '당신은 생수 2개를 획득했다.';
  let speech = '당신은 생수 9개를 획득했다.';
  const bubble = (css, text) => ({
    classList: { contains: (token) => css === token },
    querySelector: () => ({ innerText: text }),
  });
  const active = {
    matches: () => false,
    querySelector: () => loading ? {} : null,
    querySelectorAll: () => [bubble('bg-gray-main', narrative), bubble('bg-gray-sub1', speech)],
  };
  const row = {
    dataset: { key: 'message-MESSAGE-1234-abcd' },
    querySelector: () => active,
    querySelectorAll: () => { throw new Error('inactive slides must be skipped'); },
  };
  const log = { querySelectorAll: () => [row] };
  const context = createContext({
    chrome: { runtime: { id: 'playkit', onMessage: { addListener(fn) { listener = fn; } } } },
    document: { querySelector: (selector) => selector.startsWith('[role') ? log : {} },
    location: { ancestorOrigins: ['https://zeta-ai.io'] },
    crypto, TextEncoder,
  });
  runInContext(source('chat-candidates.js'), context);
  runInContext(source('zeta-scene.js'), context);
  const scan = (reviewSourceId) => new Promise((reply) => listener({ type: 'playkit:scene', includeCandidates: true, reviewSourceId }, { id: 'playkit' }, reply));
  assert.equal((await scan()).candidates.length, 0);
  const confirmed = (await scan()).candidates;
  assert.equal(confirmed.length, 1);
  assert.equal(confirmed[0].quantity, 2);
  assert.match(confirmed[0].id, /^[a-f0-9]{64}$/u);
  assert.match(confirmed[0].sourceId, /^[a-f0-9]{64}$/u);
  assert.equal(JSON.stringify(confirmed).includes('획득했다'), false);

  speech = '다른 말이 렌더링되는 중';
  assert.equal((await scan()).candidates.length, 0);
  assert.equal((await scan()).candidates[0].id, confirmed[0].id);
  loading = true;
  assert.equal((await scan()).candidates.length, 0);
  loading = false;
  narrative = '당신은 생수 3개를 획득했다.';
  assert.equal((await scan()).candidates.length, 0);
  const review = await scan(confirmed[0].sourceId);
  const revised = review.candidates[0];
  assert.equal(revised.quantity, 3);
  assert.notEqual(revised.id, confirmed[0].id);
  assert.equal(revised.sourceId, confirmed[0].sourceId);
  assert.deepEqual(structuredClone(review.reviewedSource), { id: confirmed[0].sourceId, candidateIds: [revised.id] });
  loading = true;
  assert.equal((await scan(confirmed[0].sourceId)).reviewedSource, null);
});
