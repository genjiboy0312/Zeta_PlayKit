(() => {
  const roomRoute = /^\/(?:ko\/)?rooms\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/i;
  const sceneUrl = 'https://frame.pingpong.ai/v1/index.html';

  chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (sender.id !== chrome.runtime.id || request?.type !== 'playkit:room') return;

    const roomId = location.pathname.match(roomRoute)?.[1];
    if (!roomId) {
      reply({ status: 'not-room' });
      return;
    }

    const sceneFrames = [...document.querySelectorAll('iframe[title="scene"][src]')]
      .filter((frame) => frame.src.split(/[?#]/, 1)[0] === sceneUrl);
    reply({ status: 'room', roomId, hasScene: sceneFrames.length === 1 });
  });
})();
