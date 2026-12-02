import { PLAYER } from '../room-state.js';

const itemKey = (owner, name) => JSON.stringify([owner, name]);
const demoCompanionId = (name) => `demo:${name}`;
const demoItemId = (ownerId, name) => `demo-item:${itemKey(ownerId, name)}`;

export function buildDemoState(turns, registration) {
  const companions = new Map(registration?.state.companions.map((entry) => [entry.name, entry]));
  const items = new Map(registration?.state.items.map((entry) => [entry.id, entry]));
  const seen = new Set();

  function changeQuantity(owner, name, difference) {
    const ownerId = owner === PLAYER ? PLAYER : demoCompanionId(owner);
    const id = demoItemId(ownerId, name);
    const previous = items.get(id)?.quantity;
    const quantity = previous === null || difference === null
      ? null
      : Math.max(0, (previous ?? 0) + difference);

    if (quantity === 0) items.delete(id);
    else items.set(id, { id, ownerId, name, quantity });
  }

  for (const [turnIndex, { expectedEvents }] of turns.entries()) {
    for (const [index, event] of expectedEvents.entries()) {
      const eventId = `${event.messageId}:${index}`;
      if (seen.has(eventId)) continue;
      seen.add(eventId);
      if (registration && turnIndex <= registration.turnIndex) continue;

      switch (event.type) {
        case 'companion.join':
        case 'companion.leave':
          companions.set(event.name, { id: demoCompanionId(event.name), name: event.name, active: event.type === 'companion.join' });
          break;
        case 'item.acquire':
          changeQuantity(event.owner, event.item, event.quantity);
          break;
        case 'item.use':
        case 'item.lose':
          changeQuantity(event.owner, event.item, -event.quantity);
          break;
        case 'item.transfer':
          changeQuantity(event.from, event.item, -event.quantity);
          changeQuantity(event.to, event.item, event.quantity);
          break;
      }
    }
  }

  return { companions: [...companions.values()], items: [...items.values()] };
}

export function demoRegistrationState(state) {
  const owners = new Map(state.companions.map(({ id, name }) => [id, demoCompanionId(name)]));
  return {
    companions: state.companions.map((entry) => ({ ...entry, id: owners.get(entry.id) })),
    items: state.items.map((entry) => {
      const ownerId = owners.get(entry.ownerId) ?? PLAYER;
      return { ...entry, id: demoItemId(ownerId, entry.name), ownerId };
    }),
  };
}
