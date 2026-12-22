import { extensionAlive } from '../storage/local.ts';
import { createUi } from './panel.ts';

const MOUNT_ID = 'chat-cleanup-root';

/**
 * Idempotent mount. The UI lives in a shadow root appended to <body>, so ChatGPT's SPA
 * rerenders cannot restyle it or duplicate it; the observer only re-adds it if the node
 * is ever removed outright.
 */
function mount() {
  if (document.getElementById(MOUNT_ID)) return;
  const host = createUi();
  host.id = MOUNT_ID;
  document.body.appendChild(host);
}

mount();
// The toolbar icon: tell the extension this tab can open the panel, and open it when asked.
// Both fail quietly once an update has orphaned this script; the popup then explains a reload.
if (extensionAlive()) {
  try {
    chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, reply) => {
      if (message?.type !== 'cc-open') return;
      document.getElementById(MOUNT_ID)?.dispatchEvent(new Event('cc-open'));
      reply(true);
    });
    void chrome.runtime.sendMessage({ type: 'cc-ready' }).catch(() => {});
  } catch { /* the extension context is gone */ }
}
new MutationObserver(() => mount()).observe(document.body, { childList: true });
