// HTH service worker: opens the side panel. All the work (reading pages,
// talking to the server) happens in the side panel itself.

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

// "Check with HTH" button on a product page: remember which product, then
// open the panel next to that tab. The panel picks the product up from
// session storage, or from the message if it is already open.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'hth-check' || !sender.tab) return;
  const pending = { url: msg.url, tabId: sender.tab.id, at: Date.now() };
  // open() must run straight away to count as the user's click.
  chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
  chrome.storage.session.set({ hth_pending: pending });
  chrome.runtime.sendMessage({ type: 'hth-start', ...pending }).catch(() => {});
});

// The panel keeps a port open while it's showing. When it closes, close any
// background tabs it was still reading in.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'hth-panel') return;
  port.onDisconnect.addListener(async () => {
    const { hth_reading_tabs: ids = [] } = await chrome.storage.session.get('hth_reading_tabs');
    if (ids.length) await chrome.tabs.remove(ids).catch(() => {});
    await chrome.storage.session.remove('hth_reading_tabs');
  });
});
