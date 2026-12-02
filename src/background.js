import { createRoomStore } from './room-store.js';

const store = createRoomStore(chrome.storage.local, () => crypto.randomUUID());
const panelUrl = chrome.runtime.getURL('sidepanel/index.html');

function configureAction() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(console.error);
}

chrome.runtime.onInstalled.addListener(configureAction);
chrome.runtime.onStartup.addListener(configureAction);

chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.url !== panelUrl) return;
  if (request?.type !== 'playkit:room-read' && request?.type !== 'playkit:room-change') return;

  async function run() {
    if (request.type === 'playkit:room-read') return { state: await store.read(request.roomId) };
    if (!request.action || typeof request.action.type !== 'string') throw new Error('잘못된 변경 요청입니다.');
    await store.change(request.roomId, request.action);
    return {};
  }

  run().then((result) => reply({ ok: true, ...result }), (error) => reply({ ok: false, error: error.message }));
  return true;
});
