// Mock of both entry points: a chat list for bulk export and one open chat. Development only. It
// starts with synthetic chats and can open a real ChatGPT export; the Pro switch is not real.
import { openArchive, type Archive } from '../../src/export/archive.ts';
import { buildZip, runBatch, type BatchItem } from '../../src/export/batch.ts';
import {
  BranchChoiceError, DEFAULT_OPTIONS, omissions, parseConversation, ROLE_LABELS, type Conversation, type ExportOptions,
} from '../../src/export/domain.ts';
import { attachImages, checkImages } from '../../src/export/images.ts';
import { runExport, type Report } from '../../src/export/job.ts';
import { renderText, safeFilename, type Output } from '../../src/export/output.ts';
import { createPlan, isStale, type ExportPlan, type Format, type Selection } from '../../src/export/plan.ts';
import { FREE_PDF_TOTAL } from '../../src/export/quota.ts';
import { renderHtml } from '../../src/export/renderHtml.ts';
import { branchless, bulk, FIXTURES } from './fixtures.ts';
import { deliver, jobLock, quota, renderPdf } from './services.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const render = async (plan: ExportPlan, signal: AbortSignal): Promise<Output> => {
  if (failOnce && plan.conversation.id === failOnce) { failOnce = ''; throw new Error('Test failure'); }
  return plan.format === 'pdf' ? renderPdf(plan.conversation, plan.options, signal) : renderText(plan);
};


// --- chats ----------------------------------------------------------------------------------

let archive: Archive | undefined;
const load = async (source: unknown) => {
  const c = parseConversation(source);
  if (archive) await attachImages(c, archive.readAsset);
  return checkImages(c);
};
let failOnce = '';
interface Row { title: string; archived?: boolean; project?: string; source: unknown }
const row = (source: unknown): Row => ({ ...source as Row, source });
let rows = new Map<string, Row>([
  ...Object.entries(FIXTURES).map(([id, make]) => [id, row(make().source)] as const),
  ['F7?', row(branchless())], ...bulk(5).map((c, i) => [`bulk-${i}`, row(c)] as const),
]);
const checked = new Set<string>();
let open: Conversation | undefined;
let openId = '';
let picked = new Set<string>();

const button = (text: string, onclick: () => void) => Object.assign(document.createElement('button'), { textContent: text, onclick });
function showChats() {
  $('chats').replaceChildren(...[...rows].map(([id, r]) => {
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: id });
    box.setAttribute('aria-label', `Select ${r.title}`);
    box.onchange = () => { if (box.checked) checked.add(id); else checked.delete(id); refreshBulk(); };
    const line = document.createElement('div');
    line.append(box, button(archive ? r.title : `${id} · ${r.title}`, () => void openChat(id)),
      r.archived ? ' archived' : '', r.project ? ` project${archive ? '' : `: ${r.project}`}` : '');
    return line;
  }));
}
showChats();
$('search').oninput = () => {
  const query = $<HTMLInputElement>('search').value.trim().toLowerCase();
  for (const line of $('chats').children) (line as HTMLElement).hidden = !line.textContent!.toLowerCase().includes(query);
};

$('file').onchange = async () => {
  const input = $<HTMLInputElement>('file');
  const file = input.files?.[0];
  if (!file) return;
  $('import-status').textContent = 'Reading the file on this computer…';
  input.disabled = true;
  try {
    const next = await openArchive(file);
    archive = next;
    // The source is built only when a chat is opened: an archive can hold thousands.
    rows = new Map(next.chats.map((c) => [c.id, {
      title: c.title, archived: c.archived, project: c.inProject ? 'yes' : undefined, get source() { return c.source(); },
    }]));
    checked.clear();
    branches.clear();
    refreshBulk();
    closeChat();
    $<HTMLInputElement>('search').value = '';
    showChats();
    $('import-status').textContent = [`${next.chats.length} chats from ${file.name}.`, ...next.warnings].join(' ');
  } catch (error) {
    $('import-status').textContent = (error as Error).message;
  } finally {
    input.disabled = false;
    input.value = ''; // the same file can be chosen again
  }
};
function refreshBulk() {
  $<HTMLButtonElement>('bulk').disabled = checked.size === 0;
  $('bulk').textContent = `Export selected (${checked.size})`;
}

/** The version the user chose for a chat whose source does not name one. */
const branches = new Map<string, string>();
const sourceOf = (id: string) => ({ ...rows.get(id)!.source as object, ...(branches.has(id) ? { branchId: branches.get(id) } : {}) });

function closeChat() {
  openId = '';
  open = undefined;
  picked = new Set();
  $('branch').hidden = true;
  $('messages').replaceChildren();
  $('chat-title').textContent = 'Open a chat';
  $('chat-notes').textContent = '';
  for (const b of ['quick', 'customize']) $<HTMLButtonElement>(b).disabled = true;
  refreshPicked();
}
async function openChat(id: string) {
  closeChat();
  openId = id;
  $('chat-title').textContent = rows.get(id)!.title;
  try {
    const loaded = await load(sourceOf(id));
    if (openId !== id) return; // another chat was opened meanwhile
    open = loaded;
  } catch (error) {
    if (error instanceof BranchChoiceError) {
      $('branch').hidden = false;
      $('leaf').replaceChildren(new Option('Choose…', ''), ...error.leafIds.map((l) => new Option(l)));
    } else $('messages').textContent = (error as Error).message;
  }
  for (const b of ['quick', 'customize']) $<HTMLButtonElement>(b).disabled = !open;
  if (!open) return;
  $('chat-notes').textContent = [...open.warnings, ...omissions(open, true)].join('. ');
  for (const select of ['from', 'to']) $(select).replaceChildren(...open.messages.map((m, i) => new Option(`${i + 1} ${ROLE_LABELS[m.role]}`, m.id)));
  $('messages').append(...open.messages.map((m) => {
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: m.id });
    box.onchange = () => { if (box.checked) picked.add(m.id); else picked.delete(m.id); refreshPicked(); };
    const label = document.createElement('label');
    const first = m.blocks[0];
    label.append(box, ` ${ROLE_LABELS[m.role]}: ${first?.kind === 'markdown' ? first.text.slice(0, 120) : first?.kind ?? ''}`);
    return label;
  }));
  refreshPicked();
}
$('leaf').onchange = () => {
  const branchId = $<HTMLSelectElement>('leaf').value;
  if (branchId) { branches.set(openId, branchId); void openChat(openId); }
};
function refreshPicked() {
  for (const box of $('messages').querySelectorAll('input')) box.checked = picked.has(box.value);
  $<HTMLButtonElement>('export-picked').disabled = picked.size === 0;
  $('export-picked').textContent = `Export selected messages (${picked.size})`;
}
$('customize').onclick = () => {
  const show = $('picker').hidden;
  $('picker').hidden = !show;
  $('customize').setAttribute('aria-expanded', String(show));
  document.body.classList.toggle('picking', show);
};
$('picker').addEventListener('click', (e) => {
  const kind = (e.target as HTMLElement).dataset.pick;
  if (!kind || !open) return;
  const ids = open.messages.map((m) => m.id);
  if (kind === 'all') picked = new Set(ids);
  if (kind === 'none') picked = new Set();
  if (kind === 'ai') picked = new Set(open.messages.filter((m) => m.role === 'assistant').map((m) => m.id));
  if (kind === 'range') {
    const ends = ['from', 'to'].map((s) => ids.indexOf($<HTMLSelectElement>(s).value));
    picked = new Set(ids.slice(Math.min(...ends), Math.max(...ends) + 1));
  }
  refreshPicked();
});

// --- export dialog --------------------------------------------------------------------------

/** What the dialog is about to export. The preview and the files come from `plans`. */
let target: { chatIds: string[]; selection: Selection } | undefined;
let plans: ExportPlan[] = [];
let running: AbortController | undefined;
let partial: BatchItem[] = [];
let blocked = true;
const preview = $('preview').attachShadow({ mode: 'open' });
const status = (text: string) => { $('status').textContent = text; };
const format = () => document.querySelector<HTMLInputElement>('input[name=format]:checked')!.value as Format;
const options = (): ExportOptions => ({
  pageSize: $<HTMLSelectElement>('size').value as ExportOptions['pageSize'],
  fontSize: Number($<HTMLSelectElement>('font').value),
  title: $<HTMLInputElement>('title').checked, date: $<HTMLInputElement>('date').checked,
  pageNumbers: $<HTMLInputElement>('pages').checked,
});

/** The ledger reports an interrupted job once; keep that until the dialog can show it. */
let interrupted = false;
async function readQuota() {
  const s = await quota.status();
  interrupted ||= s.interrupted > 0;
  return s;
}

async function refreshDialog() {
  if (!target) return;
  partial = [];
  for (const b of ['retry', 'save-partial']) $(b).hidden = true;
  const bulkExport = target.chatIds.length > 1;
  const { remaining, grants } = await readQuota();
  if (interrupted) { status('An earlier export was interrupted. Nothing was counted.'); interrupted = false; }
  $('plan-label').textContent = grants.length ? 'Plan: mock Pro' : 'Plan: Free';
  $('options').hidden = format() === 'json';
  const limit = bulkExport && !grants.includes('bulk.zip') ? 'Exporting several chats as a ZIP needs Pro. Your selection is kept.'
    : format() === 'pdf' && remaining === 0 ? `All ${FREE_PDF_TOTAL} free PDF exports are used. Pro has no PDF limit. Markdown, JSON and text stay free.` : '';
  $('trial').textContent = limit || (format() === 'pdf' && !grants.includes('pdf.unlimited')
    ? `${FREE_PDF_TOTAL} free PDF exports in total. ${remaining} left.` : '');
  $<HTMLButtonElement>('start').disabled = blocked = true;
  try {
    plans = await Promise.all(target.chatIds.map(async (id) => createPlan(await current(id), target!.selection, format(), options())));
    const messages = plans.reduce((n, p) => n + p.conversation.messages.length, 0);
    $('scope').textContent = bulkExport ? `${plans.length} chats, ${messages} messages, one ZIP file`
      : `“${plans[0]!.conversation.title}”: ${messages} of ${plans[0]!.conversation.availableMessageCount} messages`;
    preview.innerHTML = bulkExport ? '<ul></ul>' : renderHtml(plans[0]!.conversation, plans[0]!.options);
    if (bulkExport) preview.querySelector('ul')!.append(...plans.map((p) => Object.assign(document.createElement('li'), { textContent: p.conversation.title })));
    $<HTMLButtonElement>('start').disabled = blocked = Boolean(limit);
  } catch (error) {
    plans = [];
    preview.replaceChildren();
    status((error as Error).message);
  }
}
const current = async (id: string) => id === openId && open ? open : load(sourceOf(id));

async function openDialog(chatIds: string[], selection: Selection) {
  target = { chatIds, selection };
  status('');
  await refreshDialog();
  if (!$<HTMLDialogElement>('dialog').open) $<HTMLDialogElement>('dialog').showModal();
}
$('quick').onclick = () => openDialog([openId], { kind: 'all' });
$('export-picked').onclick = () => openDialog([openId], { kind: 'ids', ids: [...picked] });
$('bulk').onclick = () => openDialog([...checked], { kind: 'all' });
$('dialog').addEventListener('change', () => { status(''); void refreshDialog(); });

const setBusy = (busy: boolean) => {
  $('cancel').hidden = !busy;
  for (const b of ['start', 'close', 'retry', 'save-partial']) $<HTMLButtonElement>(b).disabled = busy;
  for (const f of $('dialog').querySelectorAll('fieldset')) f.disabled = busy;
};
const describe = (r: Report) => [
  { completed: `Saved ${r.filename}.`, failed: `Export failed: ${r.error}. Nothing was counted. You can try again.`,
    cancelled: 'Cancelled. Nothing was counted.', limit: 'The free PDF exports are used up.' }[r.status],
  ...r.warnings,
].join(' ');

async function work(action: (signal: AbortSignal) => Promise<string>) {
  running = new AbortController();
  setBusy(true);
  try {
    for (const p of plans) {
      if (await isStale(p, await current(p.conversation.id))) {
        await refreshDialog();
        status('The chat has changed. Check the new preview and export again.');
        return;
      }
    }
    const result = await action(running.signal);
    const left = partial;
    await refreshDialog();
    partial = left;
    status(result);
  } catch (error) {
    status((error as Error).name === 'AbortError' ? 'Cancelled. No file was saved.' : `Export failed: ${(error as Error).message}`);
  } finally {
    running = undefined;
    setBusy(false);
    $<HTMLButtonElement>('start').disabled = blocked;
    const failed = partial.length > 0;
    $('retry').hidden = $('save-partial').hidden = !failed;
  }
}
const single = async (signal: AbortSignal): Promise<Report> => {
  const plan = plans[0]!;
  // The lock lives as long as this tab: that is how a crashed job is told from a slow one.
  return navigator.locks.request(jobLock(plan.jobId), () => runExport(plan, { quota, render, deliver }, signal, (s) => status(`${s}…`)));
};
const saveZip = async (items: BatchItem[], signal: AbortSignal) => {
  const chosen = items[0]!.plan.format;
  await deliver(buildZip(items, chosen), safeFilename('Chat export', 'zip'), 'application/zip', signal);
  const failed = items.filter((i) => i.error).length;
  return failed ? `Saved a ZIP with ${items.length - failed} of ${items.length} chats. The failed ones are listed in manifest.json.` : `Saved a ZIP with ${items.length} chats.`;
};
const batch = (previous: BatchItem[] = []) => async (signal: AbortSignal) => {
  const items = await runBatch(plans, render, signal, (done, total) => status(`Rendered ${done} of ${total}…`), previous);
  const failed = items.filter((i) => i.error);
  partial = failed.length ? items : [];
  return failed.length
    ? `${items.length - failed.length} of ${items.length} chats are ready. Failed: ${failed.map((i) => `${i.plan.conversation.title} (${i.error})`).join(', ')}. No file was saved yet.`
    : saveZip(items, signal);
};
$('start').onclick = () => work(plans.length > 1 ? batch() : async (signal) => describe(await single(signal)));
$('retry').onclick = () => { plans = partial.map((i) => i.plan); void work(batch(partial)); };
$('save-partial').onclick = () => { const items = partial; partial = []; void work((signal) => saveZip(items, signal)); };
$('cancel').onclick = () => running?.abort(new DOMException('Cancelled', 'AbortError'));
$('close').onclick = () => $<HTMLDialogElement>('dialog').close();
$('dialog').addEventListener('cancel', (e) => { if (running) e.preventDefault(); });

// --- test controls --------------------------------------------------------------------------

$('pro').onclick = async () => {
  await chrome.storage.local.set({ mockPro: !(await chrome.storage.local.get('mockPro')).mockPro });
  await refreshPlan();
};
$('reset').onclick = async () => { await chrome.storage.local.remove('exportQuota'); await refreshPlan(); };
$('edit').onclick = () => { if (open) open.messages.at(-1)!.blocks.push({ kind: 'markdown', text: 'Added later' }); };
$('break').onclick = () => { failOnce = [...checked][2] ?? ''; };
$('print').onclick = async () => { if (open) { await print(open, options()); window.print(); } };
const refreshPlan = async () => { $('plan-label').textContent = (await readQuota()).grants.length ? 'Plan: mock Pro' : 'Plan: Free'; };
void refreshPlan();

async function print(c: Conversation, o: ExportOptions) {
  $('print-root').innerHTML = renderHtml(c, o);
  await document.fonts.ready;
  await Promise.all([...$('print-root').querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
}
// The benchmark drives the two renderers through this.
const fixture = (id: string) => load(FIXTURES[id]!().source);
Object.assign(globalThis, {
  spike: {
    DEFAULT_OPTIONS, quota,
    print: async (id: string, o: ExportOptions) => print(await fixture(id), o),
    pdf: async (id: string, o: ExportOptions) => renderPdf(await fixture(id), o, new AbortController().signal),
    async zip(count: number) {
      const all = await Promise.all(bulk(count).map((c) => createPlan(parseConversation(c), { kind: 'all' }, 'pdf', DEFAULT_OPTIONS)));
      return buildZip(await runBatch(all, render, new AbortController().signal), 'pdf').length;
    },
  },
});
