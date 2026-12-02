function configureAction() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
}

chrome.runtime.onInstalled.addListener(configureAction);
chrome.runtime.onStartup.addListener(configureAction);
