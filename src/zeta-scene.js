(() => {
  // This same frame host can be embedded by other sites.
  const ancestors = location.ancestorOrigins;
  if (ancestors.length !== 1 || ancestors[0] !== 'https://zeta-ai.io') return;

  let previousRows = new Map();

  function readVisibleMessages(log, includeCandidates) {
    const counts = { player: 0, character: 0, narration: 0, unknown: 0 };
    const snapshots = new Map();
    let rowCount = 0;

    for (const row of log.querySelectorAll('[data-index][data-key]')) {
      const activeSlide = row.querySelector('.swiper-slide-active');
      const content = activeSlide ?? row;
      const bubbles = content.querySelectorAll('.message-context-menu-trigger');
      const narration = [];
      const messages = [];
      let hasMessage = false;

      for (const bubble of bubbles) {
        if (!activeSlide && bubble.closest('.swiper-slide')) continue;
        const text = bubble.querySelector('.chat')?.innerText.trim();
        if (!text) continue;
        hasMessage = true;
        if (includeCandidates) messages.push(text);

        if (bubble.classList.contains('bg-bubble-user')) counts.player += 1;
        else if (bubble.classList.contains('bg-gray-sub1')) counts.character += 1;
        else if (bubble.classList.contains('bg-gray-main')) {
          counts.narration += 1;
          if (includeCandidates) narration.push(text);
        }
        else counts.unknown += 1;
      }

      if (hasMessage) rowCount += 1;
      if (!includeCandidates || !hasMessage || !/^message-MESSAGE-[0-9]+-[A-Za-z0-9_-]+$/.test(row.dataset?.key)) continue;
      const loading = '[data-testid="message-loading"], [data-testid="loading-dots"], [aria-busy="true"]';
      if (content.matches(loading) || content.querySelector(loading)) continue;
      snapshots.set(row.dataset.key, { signature: JSON.stringify(messages), narration: narration.join('\n') });
    }

    return { counts, rowCount, snapshots };
  }

  async function digest(value) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function identifyCandidates(snapshots, reviewSourceId) {
    const prior = previousRows;
    previousRows = snapshots;
    const stable = [...snapshots].filter(([key, { signature }]) => prior.get(key)?.signature === signature);
    const sources = await Promise.all(stable.map(async ([key, { narration }]) => {
      const unique = new Map();
      for (const change of parsePlayKitChanges(narration)) {
        unique.set(JSON.stringify([key, change]), change);
      }
      const sourceId = unique.size || reviewSourceId ? await digest(key) : null;
      const candidates = await Promise.all([...unique].map(async ([source, change]) => {
        return { id: await digest(source), sourceId, ...change };
      }));
      return { sourceId, candidates };
    }));
    const review = reviewSourceId && sources.find(({ sourceId }) => sourceId === reviewSourceId);
    return {
      candidates: sources.flatMap(({ candidates }) => candidates).slice(-20),
      reviewedSource: review ? { id: review.sourceId, candidateIds: review.candidates.map(({ id }) => id) } : null,
    };
  }

  chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (sender.id !== chrome.runtime.id || request?.type !== 'playkit:scene') return;

    const composer = document.querySelector('[data-testid="composer-input-box"] textarea');
    const log = document.querySelector('[role="log"][aria-label="Chat messages"]');
    if (!log || !composer) {
      previousRows.clear();
      reply({ status: 'unavailable' });
      return;
    }

    const includeCandidates = request.includeCandidates === true;
    const { counts, rowCount, snapshots } = readVisibleMessages(log, includeCandidates);
    const scene = { status: 'ready', counts, rowCount };
    if (!includeCandidates) {
      previousRows.clear();
      reply(scene);
      return;
    }

    identifyCandidates(snapshots, request.reviewSourceId).then(
      (results) => reply({ ...scene, ...results }),
      () => reply({ ...scene, candidates: [], candidateError: true }),
    );
    return true;
  });
})();
