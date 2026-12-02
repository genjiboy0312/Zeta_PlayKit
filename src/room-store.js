import { applyRoomAction, emptyRoom, storageKey } from './room-state.js';
import { decideCandidate } from './room-candidates.js';
import { applyRegistration } from './room-registration.js';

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
        const state = await load(key);
        const decide = action.type === 'candidate.apply' || action.type === 'candidate.dismiss' || action.type === 'candidate.undo';
        const apply = decide ? decideCandidate : action.type === 'room.register' ? applyRegistration : applyRoomAction;
        const updated = apply(state, action, newId);
        if (updated !== state) await storage.set({ [key]: updated });
      });
      pending.set(key, operation);
      return operation.finally(() => {
        if (pending.get(key) === operation) pending.delete(key);
      });
    },
  };
}
