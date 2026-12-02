import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRoomAction, emptyRoom } from '../src/room-state.js';
import { applyRegistration, previewRegistration } from '../src/room-registration.js';
import { createRoomStore } from '../src/room-store.js';

const roomA = 'aaaaaaaa-0000-0000-0000-000000000001';
const roomB = 'bbbbbbbb-0000-0000-0000-000000000002';
const draft = {
  companions: [{ name: '이브', active: true }, { name: '서하', active: true }],
  items: [{ name: '생수', owner: 'player', quantity: 2 }, { name: '붕대', owner: 'companion:서하', quantity: null }],
};

test('registration previews new and overlapping entries and updates only selected conflicts', () => {
  let count = 0;
  const id = () => String(++count);
  let state = applyRoomAction(emptyRoom(), { type: 'companion.add', name: '이브', active: false }, id);
  state = applyRoomAction(state, { type: 'item.add', name: '생수', ownerId: 'player', quantity: 5 }, id);
  const preview = previewRegistration(state, draft);
  assert.deepEqual(preview.errors, []);
  assert.deepEqual(preview.entries.map(({ status }) => status), ['conflict', 'add', 'conflict', 'add']);
  const result = applyRegistration(state, { draft, expectedVersion: preview.version, replaceKeys: ['item:0'] }, id);
  assert.deepEqual(result.companions.map(({ name, active }) => [name, active]), [['이브', false], ['서하', true]]);
  assert.equal(result.items[0].quantity, 2);
  assert.equal(result.items[1].ownerId, result.companions[1].id);
  assert.equal(result.items[1].quantity, null);
  assert.equal(state.items[0].quantity, 5);
});

test('registration reports the invalid row and rejects partial or stale saves', async () => {
  const data = {};
  let writes = 0;
  const storage = {
    async get(key) { return { [key]: structuredClone(data[key]) }; },
    async set(update) { writes += 1; Object.assign(data, structuredClone(update)); },
  };
  let count = 0;
  const id = () => String(++count);
  const store = createRoomStore(storage, id);
  const invalid = { ...draft, items: [...draft.items, { name: '지도', owner: 'companion:없는동료', quantity: 1 }, { name: '비누', owner: 'player', quantity: 0 }] };
  const initial = await store.read(roomA);
  assert.deepEqual(previewRegistration(initial, invalid).errors.map(({ key }) => key), ['item:2', 'item:3']);
  const command = (rows) => ({ type: 'room.register', draft: rows, expectedVersion: previewRegistration(initial, rows).version, replaceKeys: [] });
  await assert.rejects(store.change(roomA, command(invalid)), /다시 확인/);
  assert.equal(writes, 0);
  await store.change(roomA, { type: 'companion.add', name: '준혁' });
  await assert.rejects(store.change(roomA, command(draft)), /다시 미리보기/);
  assert.equal(writes, 1);
  const current = await store.read(roomA);
  await store.change(roomA, { ...command(draft), expectedVersion: previewRegistration(current, draft).version });
  assert.equal(writes, 2);
  const reopened = createRoomStore(storage, id);
  assert.deepEqual((await reopened.read(roomA)).companions.map(({ name }) => name), ['준혁', '이브', '서하']);
  assert.deepEqual(await reopened.read(roomB), emptyRoom());
});
