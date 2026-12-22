/**
 * The toolbar icon. On a ChatGPT tab whose content script is running, a click opens the panel
 * there (no popup). Anywhere else the small popup explains what to do: open ChatGPT, or reload a
 * ChatGPT page that was open before Chat Cleanup was installed or updated. activeTab (no install
 * warning) lets the popup see the clicked tab's address, only at that click.
 */
const POPUP = 'popup.html';

chrome.runtime.onMessage.addListener((message: { type?: string }, sender) => {
  // The content script is alive in this tab: a click can go straight to it.
  if (message?.type === 'cc-ready' && sender.tab?.id !== undefined) {
    void chrome.action.setPopup({ tabId: sender.tab.id, popup: '' }).catch(() => {});
  }
});

// A new page in the tab: until its content script says otherwise, the popup answers the click.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading') void chrome.action.setPopup({ tabId, popup: POPUP }).catch(() => {});
});

chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'cc-open' });
  } catch {
    // The content script is gone (an update orphaned it): let the popup explain, from now on.
    await chrome.action.setPopup({ tabId: tab.id, popup: POPUP }).catch(() => {});
    await (chrome.action as { openPopup?: () => Promise<void> }).openPopup?.().catch(() => {});
  }
});
