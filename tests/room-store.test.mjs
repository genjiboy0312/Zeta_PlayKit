import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRoomAction, emptyRoom } from '../src/room-state.js';
import { createRoomStore } from '../src/room-store.js';

const roomA = 'aaaaaaaa-0000-0000-0000-000000000001';
const roomB = 'bbbbbbbb-0000-0000-0000-000000000002';
const ids = () => {
  let next = 0;
  return () => String(++next);
};

test('editing or leaving the party preserves item ownership and blocks orphaning a record', () => {
  const newId = ids();
  const joined = applyRoomAction(emptyRoom(), { type: 'companion.add', name: '이브' }, newId);
  const owned = applyRoomAction(joined, { type: 'item.add', ownerId: '1', name: '생수', quantity: 2 }, newId);
  const left = applyRoomAction(owned, { type: 'companion.edit', id: '1', name: '이브', active: false }, newId);
  assert.deepEqual(left.companions, [{ id: '1', name: '이브', active: false }]);
  assert.deepEqual(left.items, [{ id: '2', ownerId: '1', name: '생수', quantity: 2 }]);
  assert.throws(() => applyRoomAction(left, { type: 'companion.delete', id: '1' }, newId), /아이템/);
  assert.equal(owned.companions[0].active, true);
});

test('partial transfers merge quantities, whole unknown transfers stay unknown, and failed use leaves state unchanged', () => {
  const newId = ids();
  let state = emptyRoom();
  function apply(action) { state = applyRoomAction(state, action, newId); }
  apply({ type: 'companion.add', name: '서하' });
  apply({ type: 'item.add', ownerId: 'player', name: '생수', quantity: 3 });
  apply({ type: 'item.add', ownerId: '1', name: '생수', quantity: 1 });
  apply({ type: 'item.move', id: '2', ownerId: '1', quantity: 2 });
  assert.deepEqual(state.items.map(({ ownerId, quantity }) => [ownerId, quantity]), [['player', 1], ['1', 3]]);
  assert.throws(() => apply({ type: 'item.use', id: '2', quantity: 2 }), /초과/);
  apply({ type: 'item.use', id: '2', quantity: 1 });
  apply({ type: 'item.add', ownerId: 'player', name: '붕대', quantity: null });
  assert.throws(() => apply({ type: 'item.move', id: '4', ownerId: '1', quantity: 1 }), /전부/);
  apply({ type: 'item.move', id: '4', ownerId: '1', quantity: null });
  assert.deepEqual(state.items, [
    { id: '3', ownerId: '1', name: '생수', quantity: 3 },
    { id: '4', ownerId: '1', name: '붕대', quantity: null },
  ]);
});

test('same-room writes are ordered, a failed write is recoverable and a fresh store restores separate rooms', async () => {
  const data = {};
  let rejectWrite = true;
  const storage = {
    async get(key) { return { [key]: structuredClone(data[key]) }; },
    async set(update) {
      if (rejectWrite) {
        rejectWrite = false;
        throw new Error('quota');
      }
      Object.assign(data, structuredClone(update));
    },
  };
  const store = createRoomStore(storage, ids());
  const add = (room, name) => store.change(room, { type: 'companion.add', name });
  await assert.rejects(add(roomA, '저장 실패'), /quota/);
  await Promise.all([add(roomA, '이브'), add(roomA, '서하'), add(roomB, '다온')]);
  const reopened = createRoomStore(storage, ids());
  assert.deepEqual((await reopened.read(roomA)).companions.map(({ name }) => name), ['이브', '서하']);
  assert.deepEqual((await reopened.read(roomB)).companions.map(({ name }) => name), ['다온']);
  assert.throws(() => reopened.read('mock-shelter'), /채팅방/);
});
