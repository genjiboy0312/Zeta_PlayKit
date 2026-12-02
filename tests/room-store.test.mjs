import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRoomAction, emptyRoom } from '../src/room-state.js';
import { createRoomStore } from '../src/room-store.js';
import { decideCandidate } from '../src/room-candidates.js';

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

test('candidate decisions and state are atomic, compatible with older rooms, and idempotent per room', async () => {
  const data = { ['room:' + roomA]: { schemaVersion: 1, companions: [], items: [] } };
  const storage = {
    async get(key) { return { [key]: structuredClone(data[key]) }; },
    async set(update) { Object.assign(data, structuredClone(update)); },
  };
  const newId = ids();
  let store = createRoomStore(storage, newId);
  const candidate = { type: 'candidate.apply', candidateId: '1'.repeat(64), change: { type: 'item.acquire', name: '식수', quantity: 2 } };
  await Promise.all([store.change(roomA, candidate), store.change(roomA, candidate)]);
  store = createRoomStore(storage, newId);
  await store.change(roomA, candidate);
  assert.equal((await store.read(roomA)).items[0].quantity, 2);
  await store.change(roomB, candidate);
  assert.equal((await store.read(roomB)).items[0].quantity, 2);

  const use = { ...candidate, candidateId: '2'.repeat(64), change: { type: 'item.use', name: '식수', quantity: 3 } };
  await assert.rejects(store.change(roomA, use), /초과/);
  assert.deepEqual((await store.read(roomA)).decidedCandidateIds, [candidate.candidateId]);
  await store.change(roomA, { ...use, change: { ...use.change, quantity: 1 } });
  assert.equal((await store.read(roomA)).items[0].quantity, 1);

  const dismiss = { ...candidate, candidateId: '3'.repeat(64), type: 'candidate.dismiss' };
  await store.change(roomA, dismiss);
  await store.change(roomA, { ...dismiss, type: 'candidate.apply' });
  assert.equal((await store.read(roomA)).items[0].quantity, 1);
});

test('undo reverts both sides of a candidate transfer and keeps unrelated manual records', () => {
  const newId = ids();
  let state = applyRoomAction(emptyRoom(), { type: 'companion.add', name: '서하' }, newId);
  state = applyRoomAction(state, { type: 'item.add', name: '생수', ownerId: 'player', quantity: 3 }, newId);
  state = applyRoomAction(state, { type: 'item.add', name: '생수', ownerId: '1', quantity: 1 }, newId);
  const candidateId = 'a'.repeat(64);
  const sourceId = 'b'.repeat(64);
  const candidate = { type: 'candidate.apply', candidateId, sourceId, change: { type: 'item.transfer', name: '생수', recipientId: '1', quantity: 2 } };
  const applied = decideCandidate(state, candidate, newId);
  assert.equal(applied.lastCandidateChange.sourceId, sourceId);
  const unrelated = applyRoomAction(applied, { type: 'item.add', ownerId: 'player', name: '붕대', quantity: 1 }, newId);
  const reverted = decideCandidate(unrelated, { type: 'candidate.undo', candidateId }, newId);
  assert.deepEqual(reverted.items, [...state.items, unrelated.items.at(-1)]);
  assert.equal(reverted.lastCandidateChange, null);
  assert.equal(decideCandidate(reverted, candidate, newId), reverted);

  const modified = applyRoomAction(applied, { type: 'item.edit', id: '2', name: '생수', quantity: 5 }, newId);
  assert.throws(() => decideCandidate(modified, { type: 'candidate.undo', candidateId }, newId), /이후에 변경/);
  assert.equal(modified.items[0].quantity, 5);
});

test('notes persist for older rooms, preserve multiline text, and reject stale edits', async () => {
  const data = { ['room:' + roomA]: { schemaVersion: 1, companions: [], items: [] } };
  const storage = {
    async get(key) { return { [key]: structuredClone(data[key]) }; },
    async set(update) { Object.assign(data, structuredClone(update)); },
  };
  const newId = ids();
  const store = createRoomStore(storage, newId);
  await store.change(roomA, { type: 'note.add', title: ' 대피소 계획 ', body: '이브와 합류\n보급함 확인' });
  const [entry] = (await store.read(roomA)).notes;
  assert.deepEqual(entry, { id: '1', title: '대피소 계획', body: '이브와 합류\n보급함 확인' });
  await store.change(roomA, { type: 'note.edit', id: entry.id, title: entry.title, body: '지도 확인', previous: entry });
  await assert.rejects(store.change(roomA, { type: 'note.edit', id: entry.id, title: entry.title, body: '이전 편집', previous: entry }), /바뀌었습니다/);
  await assert.rejects(store.change(roomA, { type: 'note.add', title: ' ', body: '' }), /제목/);
  const reopened = createRoomStore(storage, newId);
  const updated = { ...entry, body: '지도 확인' };
  assert.deepEqual((await reopened.read(roomA)).notes, [updated]);
  assert.deepEqual((await reopened.read(roomB)).notes ?? [], []);
  await assert.rejects(reopened.change(roomA, { type: 'note.delete', id: entry.id, previous: entry }), /바뀌었습니다/);
  await reopened.change(roomA, { type: 'note.add', title: '다음 계획', body: '' });
  await reopened.change(roomA, { type: 'note.delete', id: entry.id, previous: updated });
  assert.deepEqual((await reopened.read(roomA)).notes, [{ id: '2', title: '다음 계획', body: '' }]);
});
