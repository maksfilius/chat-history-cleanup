// Content script of the dev build: the shipping panel with Export as a third action.
import { createUi } from '../../src/content/panel.ts';
import { exportAction } from '../../src/content/exportAction.ts';

const MOUNT_ID = 'chat-cleanup-root';
const action = exportAction(() => chrome.runtime.getURL('frame.html'));
function mount() {
  if (document.getElementById(MOUNT_ID)) return;
  const host = createUi('', [action]);
  host.id = MOUNT_ID;
  document.body.appendChild(host);
}
mount();
new MutationObserver(() => mount()).observe(document.body, { childList: true });
