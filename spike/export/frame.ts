// The export view, shown inside the Chat Cleanup panel on chatgpt.com. It is an extension page in a
// frame: the page cannot read it, and it has the downloads API, the PDF worker and the quota.
// It receives the open chat from the content script that created it, over a port only it accepts.
import { parseConversation, type Conversation, type ExportOptions } from '../../src/export/domain.ts';
import { checkImages } from '../../src/export/images.ts';
import { runExport, type Report } from '../../src/export/job.ts';
import { renderText, type Output } from '../../src/export/output.ts';
import { createPlan, isStale, type ExportPlan, type Format, type Selection } from '../../src/export/plan.ts';
import { FREE_PDF_TOTAL } from '../../src/export/quota.ts';
import { renderHtml } from '../../src/export/renderHtml.ts';
import { CSS } from '../../src/content/styles.ts';
import { icons } from '../../src/content/icons.ts';
import { deliver, jobLock, quota, renderPdf } from './services.ts';

/** What the content script sends: the chat as read from the page, or why it could not be read. */
export type FrameMessage =
  | { type: 'chat'; chat: unknown; light: boolean }
  | { type: 'shown'; chat: unknown }
  | { type: 'gone'; reason: 'not_open' | 'empty' | 'streaming' | 'stopped' }
  | { type: 'theme'; light: boolean }
  | { type: 'progress'; text: string }
  | { type: 'failed'; message: string };

const style = document.createElement('style');
style.textContent = CSS.replace(':host(.cc-light)', ':root.cc-light').replace(':host', ':root') + `
html,body{margin:0;height:100%;background:var(--cc-bg)}
.cc-root{position:static;inset:auto;width:auto;max-width:none;height:100vh;border:0;border-radius:0;box-shadow:none}
.x-body{flex:1;min-height:0;overflow:auto;padding:12px 14px;display:grid;gap:14px;align-content:start}
.x-chat{margin:0;display:grid;gap:2px}.x-chat b{overflow-wrap:anywhere}.x-chat span,.x-muted{color:var(--cc-muted);font-size:12px;margin:0}
.cc-radio .cc-n{color:var(--cc-muted);font-weight:400}
.x-row{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0}
.x-sel{display:flex;align-items:center;gap:6px;color:var(--cc-muted);font-size:12px}
select{height:30px;padding:0 30px 0 10px;border-radius:7px;border:1px solid var(--cc-line-strong);color:var(--cc-text);font:inherit;
  appearance:none;cursor:pointer;background:var(--cc-surface) no-repeat right 10px center/10px 6px;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23999' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
select:hover{border-color:var(--cc-muted)}
.x-formats{display:flex;gap:6px;flex-wrap:wrap}
.x-formats label{position:relative}.x-formats input{position:absolute;opacity:0}
.x-formats span{display:block;padding:6px 12px;border:1px solid var(--cc-line-strong);border-radius:999px;cursor:pointer}
.x-formats input:checked+span{background:var(--cc-accent-soft);border-color:var(--cc-accent-border);color:var(--cc-accent-text);font-weight:600}
.x-formats input:focus-visible+span{outline:2px solid var(--cc-focus);outline-offset:2px}
.x-msgs{max-height:260px;overflow:auto;border:1px solid var(--cc-line);border-radius:8px}
.x-msgs label{display:flex;gap:9px;padding:6px 8px;border-bottom:1px solid var(--cc-line);cursor:pointer}
.x-msgs label:last-child{border-bottom:0}.x-msgs input{flex:none;margin:2px 0 0;accent-color:var(--cc-accent-text)}
.x-msgs span{min-width:0;overflow-wrap:anywhere}.x-msgs i{font-style:normal;color:var(--cc-muted)}
details summary{cursor:pointer;color:var(--cc-text-2)}
.x-preview{border:1px solid var(--cc-line);border-radius:10px;background:var(--cc-surface)}
.x-preview summary{list-style:none;display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:9px;font-weight:600;color:var(--cc-text);user-select:none}
.x-preview summary::-webkit-details-marker{display:none}
.x-preview summary::before{content:'';width:7px;height:7px;border:solid var(--cc-muted);border-width:0 2px 2px 0;transform:rotate(-45deg);transition:transform .15s;margin:0 2px}
.x-preview[open] summary::before{transform:rotate(45deg)}
.x-preview summary:hover{background:var(--cc-accent-soft)}
.x-preview summary:focus-visible{outline:2px solid var(--cc-focus);outline-offset:-2px}
.x-preview .x-muted{padding:0 12px 8px}
#x-preview{height:300px;overflow:auto;margin:0 12px 12px;border:1px solid var(--cc-line);border-radius:8px;background:#fff;color:#111;box-shadow:inset 0 1px 3px #0000000f}
.cc-root>.cc-warn{display:grid;grid-template-columns:auto 1fr;column-gap:10px;row-gap:2px;margin:10px 14px 0;padding:10px 12px;border:1px solid var(--cc-warn-edge);border-radius:10px;font-size:12px;line-height:1.45}
.cc-root>.cc-warn::before{content:'!';grid-row:span 9;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--cc-warn-fg);color:var(--cc-warn-bg);font-weight:700;font-size:12px}
.cc-root>.cc-warn b{font-size:13px}.cc-root>.cc-warn span{opacity:.9}
.x-dev{border-top:1px dashed var(--cc-line-strong);padding-top:10px}
.cc-ft .x-muted{font-size:11px}
[hidden]{display:none!important}`;
document.head.append(style);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
$('x-close').innerHTML = icons.close;
const nonce = location.hash.slice(1);
let port: chrome.runtime.Port | undefined;
let chat: Conversation | undefined;
let running: AbortController | undefined;
let plan: ExportPlan | undefined;
/** Set when the chat cannot be exported as shown; Export stays off until a fresh read. */
let unavailable = '';
const picked = new Set<string>();
const preview = $('x-preview').attachShadow({ mode: 'open' });
const status = (text: string) => { $('x-status').hidden = !text; $('x-status').textContent = text; };

const gone: Record<string, string> = {
  not_open: 'Another chat is open now. Close this and choose Export again for the chat you want.',
  streaming: 'ChatGPT is still writing a reply. Export when it has finished.',
  empty: 'No messages can be read on the page. Wait until the chat has loaded, then try again.',
  stopped: 'Reading was stopped. The export still uses the chat as it was read before.',
};

/** The chat the content script last read, parsed again here: data from a page is checked at the door. */
let readReport = '';
async function receive(raw: unknown) {
  readReport = typeof (raw as { readReport?: unknown })?.readReport === 'string' ? (raw as { readReport: string }).readReport : '';
  const parsed = parseConversation(raw);
  // Undecodable images become markers here, so the preview and the PDF agree.
  return checkImages(parsed);
}

let pendingRead: ((m: FrameMessage) => void) | undefined;
chrome.runtime.onConnect.addListener((p) => {
  if (p.name !== `export:${nonce}` || port) return;
  port = p;
  p.onMessage.addListener(async (m: FrameMessage) => {
    if (m.type === 'progress') return status(m.text);
    if (pendingRead && m.type !== 'theme') { const r = pendingRead; pendingRead = undefined; r(m); return; }
    if (m.type === 'theme') return theme(m.light);
    if (m.type === 'gone') { unavailable = gone[m.reason]!; return refresh(); }
    if (m.type !== 'chat') return;
    theme(m.light);
    try {
      chat = await receive(m.chat);
    } catch (error) {
      unavailable = `The chat on the page could not be read: ${(error as Error).message}`;
      $('x-warn').hidden = false;
      $('x-warn').textContent = unavailable;
      $<HTMLButtonElement>('x-start').disabled = true;
      return;
    }
    unavailable = '';
    setUp();
    $('x-start').focus();
  });
  p.onDisconnect.addListener(() => running?.abort(new DOMException('Closed', 'AbortError')));
});
const theme = (light: boolean) => document.documentElement.classList.toggle('cc-light', light);
/** Asks the content script to read the page again. Exports always use what the page shows now. */
const ask = (type: 'check' | 'reread') => new Promise<FrameMessage>((resolve) => { pendingRead = resolve; port!.postMessage({ type }); });
const close = () => { running?.abort(new DOMException('Closed', 'AbortError')); port?.postMessage({ type: 'close' }); };

const snippet = (c: Conversation, i: number) => {
  const m = c.messages[i]!;
  const text = m.blocks.map((b) => b.kind === 'markdown' ? b.text : b.kind === 'image' ? '[image]' : '[content]').join(' ')
    .replace(/&#\d+;|\\(.)/g, (e, ch) => ch ?? ' ').replace(/[*_`#>|]+/g, '').replace(/\s+/g, ' ').trim();
  return `${i + 1}. ${m.role === 'user' ? 'You' : 'ChatGPT'}: ${text.slice(0, 90)}${text.length > 90 ? '…' : ''}`;
};

function setUp() {
  const c = chat!;
  $('x-chat').textContent = c.title;
  $('x-count').textContent = `${c.messages.length} messages read from the page.`;
  $('x-read').textContent = readReport ? `Last read: ${readReport}` : '';
  $('n-all').textContent = String(c.messages.length);
  $('n-ai').textContent = String(c.messages.filter((m) => m.role === 'assistant').length);
  for (const id of ['x-from', 'x-to']) {
    $(id).replaceChildren(...c.messages.map((m, i) => new Option(snippet(c, i).slice(0, 48), m.id)));
  }
  $<HTMLSelectElement>('x-to').selectedIndex = c.messages.length - 1;
  picked.clear();
  c.messages.forEach((m) => picked.add(m.id));
  $('x-msgs').replaceChildren(...c.messages.map((m, i) => {
    const label = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: m.id, checked: true });
    const span = document.createElement('span');
    span.textContent = snippet(c, i);
    label.append(box, span);
    return label;
  }));
  void refresh();
}

const scope = () => document.querySelector<HTMLInputElement>('input[name=scope]:checked')!.value;
const format = () => document.querySelector<HTMLInputElement>('input[name=format]:checked')!.value as Format;
const options = (): ExportOptions => ({
  pageSize: $<HTMLSelectElement>('x-size').value as ExportOptions['pageSize'],
  fontSize: Number($<HTMLSelectElement>('x-font').value),
  title: $<HTMLInputElement>('x-title-on').checked, date: $<HTMLInputElement>('x-date-on').checked,
  pageNumbers: $<HTMLInputElement>('x-pages').checked,
});
const selection = (): Selection => {
  switch (scope()) {
    case 'ai': return { kind: 'roles', roles: ['assistant'] };
    case 'range': return { kind: 'range', fromId: $<HTMLSelectElement>('x-from').value, toId: $<HTMLSelectElement>('x-to').value };
    case 'pick': return { kind: 'ids', ids: [...picked] };
    default: return { kind: 'all' };
  }
};

let interrupted = false;
let blockedByLimit = false;
async function refresh() {
  $('x-range').hidden = scope() !== 'range';
  $('x-pick').hidden = scope() !== 'pick';
  $('x-doc').hidden = format() === 'json';
  $('x-pages-row').hidden = format() !== 'pdf';
  for (const box of $('x-msgs').querySelectorAll('input')) box.checked = picked.has(box.value);
  const s = await quota.status();
  interrupted ||= s.interrupted > 0;
  const pro = s.grants.includes('pdf.unlimited');
  $('x-plan').textContent = pro ? 'Plan: Pro (mock). PDF has no limit.' : `Plan: Free. ${s.remaining} of ${FREE_PDF_TOTAL} free PDF exports left.`;
  $('x-pro').textContent = pro ? 'Switch to Free' : 'Switch to Pro (mock)';
  blockedByLimit = format() === 'pdf' && !pro && s.remaining === 0;
  const trial = blockedByLimit ? `All ${FREE_PDF_TOTAL} free PDF exports are used. Pro has no PDF limit. Markdown, text and JSON stay free.`
    : format() === 'pdf' && !pro ? `${s.remaining} of ${FREE_PDF_TOTAL} free PDF exports left.` : '';
  $('x-trial').hidden = !trial;
  $('x-trial').textContent = trial;
  $('x-start').textContent = `Export ${{ pdf: 'PDF', md: 'Markdown', txt: 'text', json: 'JSON' }[format()]}`;
  if (interrupted && !running) { status('An earlier export was interrupted. Nothing was counted.'); interrupted = false; }
  const warn = $('x-warn');
  if (!chat) return;
  try {
    plan = await createPlan(chat, selection(), format(), options());
    $('x-selected').textContent = `${plan.conversation.messages.length} of ${chat.messages.length} messages selected`;
    preview.innerHTML = renderHtml(plan.conversation, plan.options);
  } catch (error) {
    plan = undefined;
    $('x-selected').textContent = (error as Error).message;
    preview.replaceChildren();
  }
  // Never let the part the page shows pass for the whole chat.
  const notes = chat.warnings.filter((w) => !/does not say how many/.test(w));
  const line = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
  warn.hidden = false;
  warn.replaceChildren(...(unavailable
    ? [line('b', 'The chat is not available'), line('span', unavailable)]
    : [line('b', 'Check that nothing is missing'),
      line('span', 'The export contains the messages ChatGPT showed on the page. Chat Cleanup cannot confirm that this is the whole chat.')]),
    ...notes.map((n) => line('span', n)));
  // A page problem does not turn Export off: each click reads the page again, so it is also the retry.
  $<HTMLButtonElement>('x-start').disabled = Boolean(running || !plan || blockedByLimit);
}

$('x-scope').addEventListener('change', (e) => {
  const box = e.target as HTMLInputElement;
  if (box.type === 'checkbox') box.checked ? picked.add(box.value) : picked.delete(box.value);
  status('');
  void refresh();
});
for (const id of ['x-all', 'x-none']) $(id).onclick = () => {
  picked.clear();
  if (id === 'x-all') chat?.messages.forEach((m) => picked.add(m.id));
  void refresh();
};
document.addEventListener('change', (e) => { if (!$('x-scope').contains(e.target as Node)) { status(''); void refresh(); } });

const render = async (p: ExportPlan, signal: AbortSignal): Promise<Output> =>
  p.format === 'pdf' ? renderPdf(p.conversation, p.options, signal) : renderText(p);
const describe = (r: Report) => [
  { completed: `Saved ${r.filename}.`, failed: `Export failed: ${r.error}. Nothing was counted. You can try again.`,
    cancelled: 'Cancelled. Nothing was counted.', limit: 'The free PDF exports are used up.' }[r.status],
  // The banner already says the page may not show the whole chat, in words about the page.
  ...r.warnings.filter((w) => !/does not say how many/.test(w)).map((w) => /[.!?]$/.test(w) ? w : `${w}.`),
].join(' ');

const setBusy = (busy: boolean) => {
  $('x-cancel').hidden = !busy;
  $<HTMLButtonElement>('x-start').disabled = busy;
  for (const f of document.querySelectorAll('fieldset')) f.disabled = busy;
};

$('x-start').onclick = async () => {
  if (running || !plan || !chat) return;
  running = new AbortController();
  setBusy(true);
  try {
    status('Checking the chat on the page…');
    // The chat was read when the view opened. Before saving, only what is on screen is compared,
    // without scrolling again: a new reply, an edit or another chat shows up there.
    const fresh = await ask('check');
    if (fresh.type === 'gone') { unavailable = gone[fresh.reason]!; status(unavailable); return; }
    if (fresh.type !== 'shown') return;
    unavailable = '';
    const shown = await receive(fresh.chat);
    // By content: a message without an id of its own gets a new one each time it is drawn.
    const read = new Set(chat.messages.map((m) => JSON.stringify(m.blocks)));
    const changed = shown.messages.some((m) => !read.has(JSON.stringify(m.blocks)));
    if (changed) {
      $('x-reread').hidden = false;
      status('The chat changed on the page since it was read. Read it again, then export.');
      return;
    }
    const current = plan;
    const report = await navigator.locks.request(jobLock(current.jobId), () =>
      runExport(current, { quota, render, deliver }, running!.signal, (s) => status(`${s[0]!.toUpperCase()}${s.slice(1)}…`)));
    running = undefined;
    await refresh();
    status(describe(report));
  } catch (error) {
    status((error as Error).name === 'AbortError' ? 'Cancelled. No file was saved.' : `Export failed: ${(error as Error).message}`);
  } finally {
    running = undefined;
    setBusy(false);
    void refresh();
  }
};
$('x-reread').onclick = async () => {
  if (running) return;
  status('');
  const fresh = await ask('reread');
  if (fresh.type === 'gone') { unavailable = gone[fresh.reason]!; status(unavailable); return void refresh(); }
  if (fresh.type === 'failed') return status(fresh.message);
  if (fresh.type !== 'chat') return;
  chat = await receive(fresh.chat);
  unavailable = '';
  $('x-reread').hidden = true;
  const before = plan;
  setUp();
  status(before && await isStale(before, chat) ? 'Read again. Check the selection and the preview, then export.' : 'Read again. Nothing changed.');
};
$('x-cancel').onclick = () => running?.abort(new DOMException('Cancelled', 'AbortError'));
$('x-close').onclick = close;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !running) close(); });
$('x-pro').onclick = async () => {
  await chrome.storage.local.set({ mockPro: !(await chrome.storage.local.get('mockPro')).mockPro });
  void refresh();
};
$('x-reset').onclick = async () => { await chrome.storage.local.remove('exportQuota'); void refresh(); };
