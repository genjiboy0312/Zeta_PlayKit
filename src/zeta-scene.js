(() => {
  // This same frame host can be embedded by other sites.
  const ancestors = location.ancestorOrigins;
  if (ancestors.length !== 1 || ancestors[0] !== 'https://zeta-ai.io') return;

  function readVisibleMessages(log) {
    const counts = { player: 0, character: 0, narration: 0, unknown: 0 };
    let rowCount = 0;

    for (const row of log.querySelectorAll('[data-index][data-key]')) {
      const activeSlide = row.querySelector('.swiper-slide-active');
      const content = activeSlide ?? row;
      const bubbles = content.querySelectorAll('.message-context-menu-trigger');
      let hasMessage = false;

      for (const bubble of bubbles) {
        if (!activeSlide && bubble.closest('.swiper-slide')) continue;
        const text = bubble.querySelector('.chat')?.innerText.trim();
        if (!text) continue;
        hasMessage = true;

        if (bubble.classList.contains('bg-bubble-user')) counts.player += 1;
        else if (bubble.classList.contains('bg-gray-sub1')) counts.character += 1;
        else if (bubble.classList.contains('bg-gray-main')) counts.narration += 1;
        else counts.unknown += 1;
      }

      if (hasMessage) rowCount += 1;
    }

    return { counts, rowCount };
  }

  chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (sender.id !== chrome.runtime.id || request?.type !== 'playkit:scene') return;

    const composer = document.querySelector('[data-testid="composer-input-box"] textarea');
    const log = document.querySelector('[role="log"][aria-label="Chat messages"]');
    if (!log || !composer) {
      reply({ status: 'unavailable' });
      return;
    }

    reply({ status: 'ready', ...readVisibleMessages(log) });
  });
})();
