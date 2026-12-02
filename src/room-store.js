import { applyRoomAction, emptyRoom, storageKey } from './room-state.js';

export function createRoomStore(storage, newId) {
  const pending = new Map();

  async function load(key) {
    const state = (await storage.get(key))[key] ?? emptyRoom();
    if (state.schemaVersion !== 1) throw new Error('이 버전에서 열 수 없는 채팅방 데이터입니다.');
    return state;
  }

  return {
    read(roomId) {
      return load(storageKey(roomId));
    },

    change(roomId, action) {
      const key = storageKey(roomId);
      const operation = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
        const updated = applyRoomAction(await load(key), action, newId);
        await storage.set({ [key]: updated });
      });
      pending.set(key, operation);
      return operation.finally(() => {
        if (pending.get(key) === operation) pending.delete(key);
      });
    },
  };
}
