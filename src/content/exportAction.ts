import {
  collectOpenChat, openConversation, openConversationId, readOpenChat, renderedIds, type PageChat, type ReadFailure,
} from '../chatgpt/openChat.ts';
import type { Conversation } from '../types/conversation.ts';
import { confirmDialog } from './dialog.ts';
import type { PanelAction } from './panel.ts';

type Ui = { el: HTMLElement; note(text: string): void };

/**
 * Export, the panel's read-only action. One chat for now, the one open in this tab: its messages
 * come from the page, and only when the user asks. Several selected chats are refused, not
 * half-done; the action takes the list so bulk export can come later without another button.
 */
export function exportAction(frameUrl: () => string): PanelAction {
  let open = false;
  let busy = false;
  const view = (ui: Ui, chat: Conversation, first: PageChat) => {
    if (open || !ui.el.isConnected) return;
    open = true;
    showView(ui.el, frameUrl, chat, first, () => { open = false; });
  };
  return {
    label: () => 'Export…',
    blocked: (count) => count === 1 ? '' : count === 0 ? 'Select one chat to export' : 'Export one chat at a time for now',
    async run(chats, ui) {
      const chosen = chats[0];
      if (open || busy || chats.length !== 1 || !chosen) return;
      busy = true;
      try {
        ui.note('');
        if (openConversationId() !== chosen.id) return void await offerToOpen(chosen, ui);
        const result = await reading(ui.el, (signal, progress) => read(chosen, progress, signal));
        if (result === 'stopped') return ui.note(stoppedNote);
        if (typeof result === 'string') return ui.note(problem[result]);
        ui.note('');
        view(ui, chosen, result);
      } catch (error) {
        // Never fail quietly: say what went wrong where the user is looking.
        console.error('[Chat Cleanup export]', error);
        ui.note(`Export could not read the chat: ${(error as Error)?.message ?? error}`);
      } finally {
        busy = false;
      }
    },
  };

  async function offerToOpen(chat: Conversation, ui: Ui) {
    const go = await confirmDialog(ui.el, {
      title: 'Open this chat to export it',
      body: `Export reads “${chat.title || 'Untitled'}” from the page, so the chat has to be open in this tab. Open it now? Your selection is kept.`,
      ok: 'Open chat',
      danger: false,
    });
    if (!go) return;
    // The chat shown before: its messages must be gone before the new one is read.
    const previous = renderedIds();
    openConversation(chat.id);
    const result = await reading(ui.el, async (signal, progress) => {
      progress('Opening the chat…');
      for (let i = 0; i < 60; i++) {
        signal.throwIfAborted();
        const now = readOpenChat(chat.id, chat.title || 'Untitled');
        if (typeof now !== 'string' && !now.messages.some((m) => previous.has(m.id))) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      return read(chat, progress, signal);
    });
    if (result === 'stopped') return ui.note(stoppedNote);
    if (typeof result === 'string') return ui.note(problem[result]);
    ui.note('');
    view(ui, chat, result);
  }
}

const stoppedNote = 'Reading was stopped. Nothing was exported.';
const problem: Record<ReadFailure, string> = {
  not_open: 'The chat did not open. Open it in ChatGPT, then choose Export again.',
  streaming: 'ChatGPT is still writing a reply in this chat. Export when it has finished.',
  empty: 'No messages can be read on the page yet. Wait until the chat has loaded, then choose Export again.',
};

const read = async (c: Conversation, progress: (text: string) => void, signal: AbortSignal): Promise<PageChat | ReadFailure> => {
  const chat = await collectOpenChat(c.id, c.title || 'Untitled', progress, signal);
  return typeof chat === 'string' ? chat : { ...chat, ...(c.createdAt ? { createdAt: new Date(c.createdAt).toISOString() } : {}) };
};

/**
 * Runs a read of the page while everything else waits: the panel (and the export view) is covered,
 * the page cannot be scrolled or clicked, and Stop reading ends it, leaving the chat where it was.
 */
async function reading<T>(el: HTMLElement, work: (signal: AbortSignal, progress: (text: string) => void) => Promise<T>): Promise<T | 'stopped'> {
  const controller = new AbortController();
  const stop = () => controller.abort(new DOMException('Stopped', 'AbortError'));
  const cover = document.createElement('div');
  cover.className = 'cc-dlg';
  cover.style.zIndex = '5';
  cover.setAttribute('role', 'alertdialog');
  cover.setAttribute('aria-modal', 'true');
  cover.innerHTML = '<div><h3>Reading the chat</h3><p role="status"><b></b></p>' +
    '<p style="font-size:12px;opacity:.75">ChatGPT shows long chats in parts, so the chat is scrolled to its start and read to the end. ' +
    'Long chats take a minute or two. Afterwards the page returns to where it was.</p>' +
    '<div class="cc-dlg-btns"><button class="cc-cancel" type="button">Stop reading</button></div></div>';
  (cover.querySelector('button') as HTMLButtonElement).onclick = stop;
  cover.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); stop(); } };
  // Below the panel, above the page: the user's own scrolling would make the read skip turns.
  // Mostly opaque, in the page's own colour (the chat moving underneath stays faintly visible): reading scrolls the chat back and forth, which is hard to
  // watch. The chat underneath still scrolls and loads as before; only the view of it is covered.
  const light = (el.getRootNode() as ShadowRoot).host.classList.contains('cc-light');
  const pageColor = getComputedStyle(document.body).backgroundColor;
  const shield = document.createElement('div');
  shield.style.cssText = `position:fixed;inset:0;z-index:2147483645;cursor:progress;display:flex;align-items:center;justify-content:center;
    font:14px/1.5 system-ui,sans-serif;color:${light ? '#0d0d0d' : '#ececec'};background:color-mix(in srgb,${
    pageColor && !/rgba\(.*,\s*0\)|transparent/.test(pageColor) ? pageColor : light ? '#fff' : '#212121'} 86%,transparent);backdrop-filter:blur(3px)`;
  const accent = light ? '#5f9a35' : '#d0f2ae'; // the extension's green, as in the panel
  shield.innerHTML = `<style>
    .cc-read{max-width:380px;padding:24px;text-align:center}
    .cc-ring{position:relative;width:64px;height:64px;margin:0 auto 22px}
    .cc-ring::before{content:'';position:absolute;inset:0;border-radius:50%;
      background:conic-gradient(from 0deg,transparent 0deg,${accent} 300deg,transparent 360deg);
      -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));
              mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));
      animation:cc-spin 1.1s linear infinite}
    .cc-ring::after{content:'';position:absolute;inset:22px;border-radius:50%;background:${accent};
      box-shadow:0 0 18px ${accent};animation:cc-pulse 1.6s ease-in-out infinite}
    @keyframes cc-spin{to{transform:rotate(1turn)}}
    @keyframes cc-pulse{0%,100%{transform:scale(.7);opacity:.55}50%{transform:scale(1);opacity:1}}
    @media (prefers-reduced-motion:reduce){.cc-ring::before,.cc-ring::after{animation:none}}
    .cc-read b{display:block;font-size:16px;margin-bottom:6px}
    .cc-read span{display:block;opacity:.7}
  </style><div class="cc-read" aria-hidden="true"><div class="cc-ring"></div><b>Reading the chat</b><span></span></div>`;
  // The text sits beside the panel, not under it.
  const panel = el.getBoundingClientRect();
  if (panel.left > innerWidth / 2) shield.style.paddingRight = `${innerWidth - panel.left}px`;
  const block = (e: Event) => e.preventDefault();
  shield.addEventListener('wheel', block, { passive: false });
  shield.addEventListener('touchmove', block, { passive: false });
  const show = (text: string) => {
    const [head = '', detail = ''] = text.split('\n');
    (cover.querySelector('b') as HTMLElement).textContent = head;
    (shield.querySelector('b') as HTMLElement).textContent = head;
    (shield.querySelector('span') as HTMLElement).textContent = detail;
  };
  show('Starting');
  const root = el.getRootNode() as ShadowRoot;
  root.append(shield);
  el.append(cover);
  (cover.querySelector('button') as HTMLButtonElement).focus({ preventScroll: true });
  // Closing the panel stops the read.
  const watch = new MutationObserver(() => { if (!el.isConnected) stop(); });
  watch.observe(root, { childList: true });
  try {
    return await work(controller.signal, show);
  } catch (error) {
    if (controller.signal.aborted) return 'stopped';
    throw error;
  } finally {
    watch.disconnect();
    cover.remove();
    shield.remove();
  }
}

/**
 * The export view: an extension page laid over the panel. It gets the chat over a port named
 * with a random id that only this view knows; the page itself cannot reach either end.
 */
function showView(el: HTMLElement, frameUrl: () => string, chat: Conversation, first: PageChat, closed: () => void) {
  const host = (el.getRootNode() as ShadowRoot).host;
  const light = () => host.classList.contains('cc-light');
  const nonce = crypto.randomUUID();
  const frame = document.createElement('iframe');
  frame.src = `${frameUrl()}#${nonce}`;
  frame.title = 'Export';
  frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;z-index:3;background:transparent';
  let port: chrome.runtime.Port | undefined;
  const send = (m: unknown) => { try { port?.postMessage(m); } catch { /* the view is gone */ } };
  const answer = (r: PageChat | ReadFailure | 'stopped') =>
    send(typeof r === 'string' ? { type: 'gone', reason: r } : { type: 'chat', chat: r, light: light() });
  // Another chat opened without a reload: tell the view.
  let shownId = openConversationId();
  const watch = setInterval(() => {
    if (openConversationId() !== shownId) { shownId = openConversationId(); if (shownId !== chat.id) send({ type: 'gone', reason: 'not_open' }); }
  }, 1000);
  const themeWatch = new MutationObserver(() => send({ type: 'theme', light: light() }));
  themeWatch.observe(host, { attributes: true, attributeFilter: ['class'] });
  const remove = () => {
    clearInterval(watch);
    themeWatch.disconnect();
    try { port?.disconnect(); } catch { /* already closed */ }
    frame.remove();
    closed();
  };
  frame.onload = () => {
    if (port) return;
    port = chrome.runtime.connect({ name: `export:${nonce}` });
    port.onMessage.addListener(async (m: { type: string }) => {
      // Before saving: only what is on screen now, without scrolling. A whole new read is asked for.
      if (m.type === 'check') {
        const now = readOpenChat(chat.id, chat.title || 'Untitled');
        send(typeof now === 'string' ? { type: 'gone', reason: now } : { type: 'shown', chat: now });
      }
      if (m.type === 'reread') {
        try {
          answer(await reading(el, (signal, progress) => read(chat, progress, signal)));
        } catch (error) {
          send({ type: 'failed', message: `The chat could not be read: ${(error as Error)?.message ?? error}` });
        }
      }
      if (m.type === 'close') remove();
    });
    port.onDisconnect.addListener(remove);
    answer(first);
  };
  new MutationObserver((_, observer) => { if (!el.isConnected) { observer.disconnect(); remove(); } })
    .observe(el.getRootNode(), { childList: true });
  el.append(frame);
  frame.focus();
}
