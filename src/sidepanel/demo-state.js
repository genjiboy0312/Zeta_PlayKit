export function buildDemoState(turns) {
  const companions = new Map();
  const items = new Map();
  const seen = new Set();

  function changeQuantity(owner, name, difference) {
    const key = JSON.stringify([owner, name]);
    const previous = items.get(key)?.quantity;
    const quantity = previous === null || difference === null
      ? null
      : Math.max(0, (previous ?? 0) + difference);

    if (quantity === 0) items.delete(key);
    else items.set(key, { owner, name, quantity });
  }

  for (const { expectedEvents } of turns) {
    for (const [index, event] of expectedEvents.entries()) {
      const eventId = `${event.messageId}:${index}`;
      if (seen.has(eventId)) continue;
      seen.add(eventId);

      switch (event.type) {
        case 'companion.join':
        case 'companion.leave':
          companions.set(event.name, { name: event.name, active: event.type === 'companion.join' });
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
