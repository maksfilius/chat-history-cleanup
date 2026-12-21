import { escapeMarkdown, plainToMarkdown } from '../export/markdown.ts';
import { parseConversationHref, selectors } from './selectors.ts';

/**
 * Reads the conversation open in this tab from the page, and only that. Nothing is requested
 * from ChatGPT: it is what ChatGPT has already put on the screen, taken only when the user asks.
 */

/** Id of the chat in the address bar, if one is open. */
export const openConversationId = () => parseConversationHref(location.pathname)?.id ?? null;

export type ReadFailure = 'not_open' | 'empty' | 'streaming';
interface Block { kind: 'markdown'; text: string }
interface ImageBlock { kind: 'image'; alt?: string; data?: string }
interface Marker { kind: 'unsupported'; originalType: string; description?: string }
export interface PageChat {
  schemaVersion: 1;
  id: string;
  title: string;
  messages: { id: string; role: string; blocks: (Block | ImageBlock | Marker)[] }[];
  /** Where the time of a scrolled read went, for the user. */
  readReport?: string;
}

/** Images already shown are copied as they are; a total above this becomes markers instead. */
const MAX_IMAGE_CHARS = 60_000_000;

type PageMessage = PageChat['messages'][number];

/** The messages rendered right now, in page order. Messages in collapsed or inert parts are not read. */
/** Messages left out because ChatGPT keeps them collapsed and hidden, counted for the read report. */
export const collapsedSeen = new Set<string>();

function renderedMessages(budget: { left: number }): (PageMessage & { turn: string })[] {
  const nodes = [...document.querySelectorAll<HTMLElement>(`${selectors.userMessage}, ${selectors.assistantMessage}`)]
    .filter((el) => !el.parentElement?.closest(`${selectors.userMessage}, ${selectors.assistantMessage}`))
    .filter((el) => {
      if (!el.closest(`${selectors.notCopied}, [aria-hidden="true"]`)) return true;
      collapsedSeen.add(el.querySelector<HTMLElement>(selectors.messageId)?.dataset.chatgptSelectionMessageId ??
        (el.textContent ?? '').trim().slice(0, 300)); // turn keys can change; the text does not
      return false;
    });
  return nodes.map((el, i) => {
    const role = el.matches(selectors.userMessage) ? 'user' : 'assistant';
    // The turn is the nearest [data-turn-key] around the message. On chatgpt.com most turns are not
    // inside a [data-virtualized-turn] (seen 2026-12-18: one on a 125-message chat).
    const turn = el.closest('[data-turn-key]')?.getAttribute('data-turn-key') ??
      el.closest(selectors.virtualTurn)?.querySelector('[data-turn-key]')?.getAttribute('data-turn-key') ?? '';
    const id = el.dataset.messageId ||
      el.querySelector<HTMLElement>(selectors.messageId)?.dataset.chatgptSelectionMessageId ||
      // A reply lists the ids it answers and its own; its own comes last.
      (role === 'assistant' ? el.getAttribute('data-chatgpt-search-message-ids')?.trim().split(/\s+/).at(-1) : undefined) ||
      el.closest(selectors.messageIds)?.getAttribute('data-chatgpt-search-message-ids')?.split(' ')[0] ||
      `${turn || 'message'}:${role}:${i}`;
    let blocks: PageMessage['blocks'];
    try {
      blocks = readTurn(el, budget);
    } catch (error) {
      // One message the reader does not understand must not stop the export, nor vanish from it.
      blocks = [{ kind: 'unsupported', originalType: 'message that could not be read', description: String((error as Error)?.message ?? error).slice(0, 200) }];
    }
    // A message on screen with nothing readable in it is still a message: say so in the file.
    if (!blocks.length && el.getBoundingClientRect().height > 24) {
      blocks = [{ kind: 'unsupported', originalType: 'message with nothing readable as text' }];
    }
    return { id, role, turn, blocks };
  }).filter((m) => m.blocks.length);
}

const finish = (id: string, title: string, messages: PageMessage[]): PageChat | ReadFailure => {
  // Images above the total cap become markers, in reading order.
  let left = MAX_IMAGE_CHARS;
  messages = messages.map((m) => ({ ...m, blocks: m.blocks.map((b) => {
    if (b.kind !== 'image' || !b.data) return b;
    if (b.data.length > left) return { kind: 'image', ...(b.alt ? { alt: b.alt } : {}) };
    left -= b.data.length;
    return b;
  }) }));
  // One message, once. The same message can be seen twice while scrolling (ChatGPT may give a
  // redrawn turn a new key): it keeps its first place, with the copy whose images are fuller.
  // Only a copy is dropped: same id AND same text. Different messages that the page gives the same
  // id are all kept, under ids made unique here.
  const detail = (m: PageMessage) => m.blocks.reduce((n, b) => n + (b.kind === 'image' && b.data ? b.data.length : 0), 0);
  const text = (m: PageMessage) => JSON.stringify(m.blocks.map((b) => b.kind === 'image' ? { kind: 'image', alt: b.alt } : b));
  const unique: PageMessage[] = [];
  const at = new Map<string, number>();
  const ids = new Set<string>();
  for (const m of messages) {
    const key = `${m.id}\u0000${m.role}\u0000${text(m)}`;
    const i = at.get(key);
    if (i !== undefined) {
      if (detail(m) > detail(unique[i]!)) unique[i] = { ...m, id: unique[i]!.id };
      continue;
    }
    let id = m.id;
    for (let n = 2; ids.has(id); n++) id = `${m.id}#${n}`;
    ids.add(id);
    at.set(key, unique.push({ id, role: m.role, blocks: m.blocks }) - 1);
  }
  return unique.length ? { schemaVersion: 1, id, title, messages: unique } : 'empty';
};

/** Ids of the messages rendered now: lets a caller tell an old chat's messages from a new one's. */
export const renderedIds = () => new Set(renderedMessages({ left: 0 }).map((m) => m.id));

/** What is rendered now, without scrolling. */
export function readOpenChat(id: string, title: string): PageChat | ReadFailure {
  if (openConversationId() !== id) return 'not_open';
  if (document.querySelector(selectors.streaming)) return 'streaming';
  return finish(id, title, renderedMessages({ left: MAX_IMAGE_CHARS }));
}

/**
 * A short pause for ChatGPT to render the turns that just came on screen. A timer, not animation
 * frames: those stop in a tab that is not in front, and the read would stall.
 */
const frame = () => new Promise((r) => setTimeout(r, 60));

/**
 * The whole open chat. ChatGPT renders only the turns near the screen, so when some are empty this
 * scrolls the same chat from top to bottom, keeps every turn as it appears, and scrolls back.
 * Turns that never rendered are reported in the file, never dropped quietly.
 */
export async function collectOpenChat(id: string, title: string, progress: (text: string) => void = () => {},
  signal?: AbortSignal): Promise<PageChat | ReadFailure> {
  const now = readOpenChat(id, title);
  const scroller = threadScroller();
  if (typeof now === 'string' && now !== 'empty') return now;
  if (!scroller) return now;
  // Where the user was, from the bottom: older turns added at the top do not move it.
  const start = scroller.scrollHeight - scroller.scrollTop;
  try {
    return await collect(scroller, id, title, progress, signal);
  } finally {
    // Someone reading the latest messages ends there again; otherwise keep the distance from the end.
    scroller.scrollTop = start <= scroller.clientHeight + 50 ? scroller.scrollHeight : scroller.scrollHeight - start;
  }
}

async function collect(scroller: HTMLElement, id: string, title: string, progress: (text: string) => void,
  signal?: AbortSignal): Promise<PageChat | ReadFailure> {
  // ChatGPT keeps a window of turns: older ones arrive at the top, newer ones at the bottom, and
  // the far end may be dropped meanwhile. So: wait at the top, then read downwards, and at the
  // bottom wait for newer turns before calling it the end.
  // Where the time goes, shown to the user after the read.
  const time = { older: 0, drawing: 0, images: 0, end: 0, total: Date.now(), steps: 0 };
  const timed = async <T>(key: 'older' | 'drawing' | 'images' | 'end', work: () => Promise<T>) => {
    const t = Date.now();
    try { return await work(); } finally { time[key] += Date.now() - t; }
  };
  collapsedSeen.clear();
  edgeTrace.length = 0;
  const top = await timed('older', () => settleAtEdge(scroller, id, 'top', progress, undefined, signal));
  if (top === 'not_open') return 'not_open';

  const budget = { left: Infinity };
  const byTurn = new Map<string, PageMessage[]>();
  readCount = () => [...byTurn.values()].reduce((n, ms) => n + ms.length, 0);
  let unrendered = 0;
  const bySig = new Map<string, string>();
  const take = () => {
    const turns = new Map<string, PageMessage[]>();
    for (const m of renderedMessages(budget)) {
      // A message outside any turn is its own part: the same message is one with the same id and text.
      const key = m.turn || `\u0000${m.id}\u0000${JSON.stringify(m.blocks.map((b) => b.kind === 'image' ? b.alt : b))}`;
      turns.set(key, [...(turns.get(key) ?? []), m]);
    }
    // A turn seen again keeps its place; it replaces the first copy when its images are now
    // bigger (ChatGPT may show a blurred preview first and the full image after it loads).
    const detail = (ms: PageMessage[]) => ms.reduce((n, m) => n + m.blocks.reduce((k, b) => k + (b.kind === 'image' && b.data ? b.data.length : 0), 0), 0);
    for (const [key, messages] of turns) {
      // A redrawn turn may get a new key: the same messages under a new key are the turn already read.
      const sig = JSON.stringify(messages.map((m) => [m.role, m.blocks.map((b) => b.kind === 'image' ? b.alt : b)]));
      const turn = byTurn.has(key) ? key : bySig.get(sig) ?? key;
      bySig.set(sig, turn);
      const before = byTurn.get(turn);
      if (!before || detail(messages) > detail(before)) byTurn.set(turn, messages);
    }
  };
  /**
   * Images on screen that are not settled yet: still loading, or a tiny preview that may still be
   * swapped for the full image. At most 1.5 s per step is spent on them.
   */
  const seen = new WeakMap<HTMLImageElement, { src: string; since: number }>();
  const loadingImages = () => {
    const box = scroller.getBoundingClientRect();
    return [...scroller.querySelectorAll('img')].some((i) => {
      const r = i.getBoundingClientRect();
      if (!(r.bottom > box.top && r.top < box.bottom)) return false;
      if (!(i.complete && i.naturalWidth)) return true; // still loading
      // A tiny picture drawn much larger is most likely a blurred preview: give it a moment to be
      // replaced. Anything else that has loaded is taken as it is.
      if (i.naturalWidth * 3 >= r.width) return false;
      const last = seen.get(i);
      if (!last || last.src !== i.currentSrc) { seen.set(i, { src: i.currentSrc, since: Date.now() }); return true; }
      return Date.now() - last.since < 1500;
    });
  };
  /** Turns on screen that are still empty placeholders. */
  const emptyOnScreen = () => {
    const box = scroller.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>(selectors.virtualTurn)].filter((t) => {
      const r = t.getBoundingClientRect();
      // Rendered means it has content at all; a turn with only an image has no text.
      return r.bottom > box.top && r.top < box.bottom && !t.firstElementChild;
    }).length;
  };
  let bottom: boolean | 'not_open' = false;
  for (let guard = 0; guard < 20000; guard++) {
    signal?.throwIfAborted();
    if (openConversationId() !== id) return 'not_open';
    // Give the turns on screen time to render before reading them; any still empty are counted.
    time.steps++;
    await timed('drawing', async () => { for (const until = Date.now() + 1500; emptyOnScreen() && Date.now() < until;) await frame(); });
    unrendered = Math.max(unrendered, emptyOnScreen());
    await timed('images', async () => { for (const until = Date.now() + 1500; loadingImages() && Date.now() < until;) await frame(); });
    take();
    if (guard % 3 === 0) progress('Step 2 of 2 · Reading messages');
    if (scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 2) {
      scroller.scrollTop += Math.max(200, scroller.clientHeight * 0.8);
      await frame();
      continue;
    }
    // At the bottom: newer turns may still be on their way. New content appears below, and the
    // loop goes on reading it; quiet means this is the end.
    // A window may add at the bottom and drop at the top at once, keeping its height: compare
    // the turns themselves. On any change, go back to reading step by step from here.
    const before = windowState(scroller);
    bottom = await timed('end', () => settleAtEdge(scroller, id, 'bottom', progress, () => windowState(scroller) !== before, signal));
    if (bottom === 'not_open') return 'not_open';
    if (windowState(scroller) === before) break;
  }
  take();
  const messages = [...(top ? [] : [olderMissing]), ...[...byTurn.values()].flat()];
  if (!bottom) messages.push(newerMissing);
  if (unrendered > 0) {
    messages.push({ id: 'unread-turns', role: 'assistant', blocks: [{ kind: 'unsupported', originalType: 'unread part of the chat',
      description: `${unrendered} question-and-answer turns did not render on the page while it was read and may be missing` }] });
  }
  const sec = (ms: number) => `${Math.round(ms / 1000)} s`;
  const result = finish(id, title, messages);
  if (typeof result === 'string') return result;
  const total = Date.now() - time.total;
  return { ...result, readReport: `Read in ${sec(total)}: loading older messages ${sec(time.older)}, waiting for parts to appear ${
    sec(time.drawing)}, waiting for images ${sec(time.images)}, checking for newer messages ${sec(time.end)}, scrolling and reading ${
    sec(total - time.older - time.drawing - time.images - time.end)} (${time.steps} steps).${collapsedSeen.size
    ? ` Left out: ${collapsedSeen.size} replies ChatGPT keeps collapsed and hidden (earlier drafts or intermediate steps).` : ''}\nDetails: ${edgeTrace.join('; ')}.` };
}

const olderMissing: PageMessage = { id: 'older-not-loaded', role: 'assistant', blocks: [{ kind: 'unsupported',
  originalType: 'older messages', description: 'ChatGPT did not finish loading the older messages of this chat; they may be missing above this point' }] };
const newerMissing: PageMessage = { id: 'newer-not-loaded', role: 'assistant', blocks: [{ kind: 'unsupported',
  originalType: 'newer messages', description: 'ChatGPT did not finish loading the newest messages of this chat; they may be missing below this point' }] };

/** How many turns the read in progress has taken, for its progress line. */
let readCount = () => 0;

/** Changes when turns are added or dropped at either end, even if the height stays the same. */
const tags = new WeakMap<Element, number>();
let tagged = 0;
const tag = (el: Element | undefined) => { if (!el) return 0; if (!tags.has(el)) tags.set(el, ++tagged); return tags.get(el)!; };
const windowState = (scroller: HTMLElement) => {
  // As in the version that read whole chats on chatgpt.com (123–127 of 127 messages), plus the
  // height: any of them changing counts as "something arrived". Waiting too long costs seconds;
  // stopping too early loses messages.
  const turns = document.querySelectorAll(selectors.virtualTurn);
  return `${scroller.scrollHeight}:${turns.length}:${tag(turns[0])}:${tag(turns[turns.length - 1])}`;
};

/**
 * Holds the chat at one end until ChatGPT stops adding turns there: nothing new for a few seconds.
 * The first and last turn keys are part of "new": a window that adds at one end and drops at the
 * other keeps its height. Returns false when it gave up, so the file can say what may be missing.
 */
/** What happened at each end of the chat during the last read, for the read report. */
export const edgeTrace: string[] = [];

async function settleAtEdge(scroller: HTMLElement, id: string, edge: 'top' | 'bottom', progress: (text: string) => void,
  stopWhen: () => boolean = () => false, signal?: AbortSignal): Promise<boolean | 'not_open'> {
  const size = () => windowState(scroller);
  // Long chats can take seconds per batch: 2 s ended the wait early on a 127-message chat. At the
  // top, missing the start of the chat is the worse mistake: wait longer there.
  const QUIET_MS = edge === 'top' ? 6000 : 4000;
  const deadline = Date.now() + 5 * 60_000; // ponytail: fixed cap; a slower load is reported as possibly incomplete
  let last = size();
  let quietSince = Date.now();
  const began = Date.now();
  let changes = 0;
  const note = (how: string) => edgeTrace.push(`${edge}: ${changes} changes, last after ${Math.round((quietSince - began) / 1000)} s, ${
    document.querySelectorAll('[data-turn-key]').length} parts on the page, scroll ${Math.round(scroller.scrollTop)}/${scroller.scrollHeight - scroller.clientHeight}, ${how}`);
  while (Date.now() < deadline) {
    signal?.throwIfAborted();
    if (openConversationId() !== id) return 'not_open';
    // ChatGPT loads the next batch on a scroll event at the end. A chat already at its end gets no
    // event from being put there again, so step away a little and come back each time.
    // A step big enough that ChatGPT notices it (as in the version that read whole chats).
    const away = Math.min(400, scroller.clientHeight / 2);
    // New turns may arrive at any moment: never move past them. Check before every movement.
    if (stopWhen()) { note('new parts'); return true; }
    scroller.scrollTop = edge === 'top' ? away : scroller.scrollHeight - scroller.clientHeight - away;
    await frame();
    if (stopWhen()) return true;
    scroller.scrollTop = edge === 'top' ? 0 : scroller.scrollHeight;
    await new Promise((r) => setTimeout(r, 150));
    if (stopWhen()) return true;
    const now = size();
    if (now !== last) { last = now; quietSince = Date.now(); changes++; }
    const turns = document.querySelectorAll('[data-turn-key]').length;
    progress(edge === 'top'
      ? 'Step 1 of 2 · Loading earlier messages'
      : 'Step 2 of 2 · Checking for newer messages');
    if (Date.now() - quietSince >= QUIET_MS) { note('quiet'); return true; }
  }
  note('time limit');
  return false;
}

/**
 * The area that scrolls the chat: the scroll host that holds the messages. An embedded app in the
 * page can carry the same mark, so the first match in the page is not enough.
 */
function threadScroller(): HTMLElement | null {
  const message = document.querySelector(`${selectors.virtualTurn}, ${selectors.userMessage}, ${selectors.assistantMessage}`);
  return message?.closest<HTMLElement>(selectors.threadScroller) ?? document.querySelector<HTMLElement>(selectors.threadScroller);
}

/** Embedded content that has no text to read: a marker, never silence. Small SVGs are icons. */
function embedded(el: Element): Marker | null {
  const name = el.tagName.toLowerCase();
  const label = (el.getAttribute('title') || el.getAttribute('aria-label') || '').trim().slice(0, 120) || undefined;
  if (/^(iframe|canvas|video|audio|embed|object)$/.test(name)) {
    if (el instanceof HTMLElement && el.checkVisibility && !el.checkVisibility()) return null;
    return { kind: 'unsupported', originalType: { iframe: 'embedded app', canvas: 'drawing', video: 'video', audio: 'audio' }[name] ?? 'embedded content', description: label };
  }
  if (name === 'svg') {
    const r = el.getBoundingClientRect();
    if (r.width >= 64 && r.height >= 64 && !el.closest('button')) return { kind: 'unsupported', originalType: 'chart or drawing', description: label };
  }
  return null;
}

/** Not on screen, or only there for screen readers twice over: not part of what was written. */
const skipped = (el: Element) =>
  el.matches(`button, svg, script, style, template, [hidden], [aria-hidden="true"], .sr-only, ${selectors.notCopied}`) ||
  (el instanceof HTMLElement && el.checkVisibility && !el.checkVisibility());

function readTurn(turn: HTMLElement, budget: { left: number }) {
  const blocks: PageChat['messages'][number]['blocks'] = [];
  let leftover = '';
  const flush = () => {
    const text = leftover.replace(/\s+/g, ' ').trim();
    leftover = '';
    // Something on screen we cannot read as text: say it is missing rather than drop it.
    if (text) blocks.push({ kind: 'unsupported', originalType: 'page element', description: text.slice(0, 120) });
  };
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) { leftover += node.textContent; return; }
    if (!(node instanceof Element)) return;
    const early = embedded(node);
    if (early) { flush(); blocks.push(early); return; }
    if (skipped(node)) return;
    if (node.matches(selectors.assistantText)) {
      flush();
      blocks.push(...toMarkdown(node, budget));
      return;
    }
    if (node.matches(selectors.userText)) {
      flush();
      const text = (node as HTMLElement).innerText ?? node.textContent ?? '';
      if (text.trim()) blocks.push({ kind: 'markdown', text: plainToMarkdown(text.replace(/\n$/, '')) });
      return;
    }
    if (node instanceof HTMLImageElement) {
      flush();
      const block = image(node, budget);
      const link = imageLink(node, block);
      blocks.push(block, ...(link ? [{ kind: 'markdown' as const, text: link }] : []));
      return;
    }

    node.childNodes.forEach(visit);
  };
  turn.childNodes.forEach(visit);
  flush();
  return blocks;
}

/** A shown image, copied from the page. ChatGPT serves them from its own origin; others are markers. */
/** The colour an element is shown on: the first ancestor with a visible background. */
function backdrop(el: Element): string {
  for (let e: Element | null = el.parentElement; e; e = e.parentElement) {
    const color = getComputedStyle(e).backgroundColor;
    const alpha = /rgba?\(([^)]+)\)/.exec(color)?.[1]?.split(/[\s,/]+/).filter(Boolean)[3];
    if (color !== 'transparent' && (alpha === undefined || Number(alpha) > 0)) return color;
  }
  return '';
}

/** Copies made of each shown image, so scrolling past it again does not encode it again. */
const copies = new WeakMap<HTMLImageElement, { key: string; block: ImageBlock }>();

/**
 * A shown image, copied from the page at the size it has (an SVG at least at its on-screen size
 * on a sharp screen). ChatGPT serves them from its own origin; others become markers. The total
 * size is capped when the chat is finished, not here: the same image may be seen many times.
 * `budget.left <= 0` means "do not copy" (only ids are wanted).
 */
/**
 * A link to an image that could not be copied. Browsers do not let a page read the pixels of an
 * image from another site (a recipe photo from a shop, for example); the address still works.
 */
const imageLink = (img: HTMLImageElement, block: ImageBlock) =>
  !block.data && /^https?:/.test(img.currentSrc) ? `[Open the image](<${img.currentSrc.replace(/>/g, '%3E')}>)` : '';

function image(img: HTMLImageElement, budget: { left: number }): ImageBlock {
  const alt = img.alt.trim() || undefined;
  if (!img.complete || !img.naturalWidth || budget.left <= 0) return { kind: 'image', alt };
  const behind = backdrop(img);
  const key = `${img.currentSrc}|${img.naturalWidth}x${img.naturalHeight}|${behind}`;
  const known = copies.get(img);
  if (known?.key === key) return known.block;
  let block: ImageBlock = { kind: 'image', alt };
  try {
    const vector = /^data:image\/svg|\.svg(\?|#|$)/i.test(img.currentSrc);
    const shown = img.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    const scale = vector ? Math.min(4, Math.max(1, shown / img.naturalWidth, 2)) : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    // A transparent picture drawn for a dark chat (light text, no background) would vanish on a
    // white page: put it on the colour it was shown on. An opaque picture covers this entirely.
    if (behind) { context.fillStyle = behind; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    block = { kind: 'image', alt, data: canvas.toDataURL('image/png') }; // throws for a cross-origin image
  } catch { /* stays a marker */ }
  copies.set(img, { key, block });
  return block;
}

// --- rendered HTML back to markdown ----------------------------------------------------------

const fenceFor = (code: string) => '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
/** A line start markdown would read as structure. */
const guardStart = (text: string) => text.replace(/^([#>+=-])/, '\\$1').replace(/^(\d+)([.)])/, '$1\\$2');
const tex = (el: Element) => el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? null;

/**
 * Converts the markdown ChatGPT rendered back into markdown, so the export goes through the same
 * model and renderers as every other source. An image splits the reply into text before it, the
 * image, and text after it, so it keeps its place.
 */
export function toMarkdown(root: Element, budget = { left: MAX_IMAGE_CHARS }): (Block | ImageBlock | Marker)[] {
  const images: (ImageBlock | Marker)[] = [];
  // Stands in for an image or a marker in the text until the text is split around it.
  const place = (b: ImageBlock | Marker) => `\u0000${images.push(b) - 1}\u0000`;
  const slot = (img: HTMLImageElement) => { const b = image(img, budget); const link = imageLink(img, b); return place(b) + (link ? ` ${link}` : ''); };

  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeMarkdown((node.textContent ?? '').replace(/\s+/g, ' '));
    if (!(node instanceof Element)) return '';
    if (node.matches('.katex-display, .katex')) {
      const source = tex(node);
      if (source !== null) return node.matches('.katex-display') ? `\\[${source}\\]` : `\\(${source}\\)`;
    }
    const embed = embedded(node);
    if (embed) return place(embed);
    if (skipped(node)) return '';
    const inner = () => [...node.childNodes].map(inline).join('');
    switch (node.tagName) {
      case 'BR': return '<br>';
      case 'STRONG': case 'B': return wrap('**', inner());
      case 'EM': case 'I': return wrap('*', inner());
      case 'DEL': case 'S': return wrap('~~', inner());
      case 'CODE': {
        const code = (node.textContent ?? '').replace(/\n/g, ' ');
        const ticks = '`'.repeat(Math.max(1, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
        return `${ticks}${/^`|`$/.test(code) ? ` ${code} ` : code}${ticks}`;
      }
      case 'A': {
        const text = inner().trim() || escapeMarkdown(node.getAttribute('href') ?? '');
        let href = '';
        try { href = new URL(node.getAttribute('href') ?? '', location.href).href; } catch { /* not a usable link */ }
        return /^(https?:|mailto:)/.test(href) ? `[${text}](<${href.replace(/[<>\s]/g, encodeURIComponent)}>)` : text;
      }
      case 'INPUT': return (node as HTMLInputElement).type === 'checkbox' ? ((node as HTMLInputElement).checked ? '[x] ' : '[ ] ') : '';
      case 'IMG': return slot(node as HTMLImageElement);
      default: return inner();
    }
  };
  const wrap = (mark: string, text: string) => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
    return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : text;
  };
  const line = (node: Node) => guardStart(inline(node).trim());

  const block = (el: Element, indent = ''): string[] => {
    const embed = embedded(el);
    if (embed) return [place(embed)];
    if (skipped(el) && !el.matches('.katex-display')) return [];
    switch (el.tagName) {
      case 'P': { const t = line(el); return t ? [t] : []; }
      case 'H1': case 'H2': case 'H3': case 'H4': case 'H5': case 'H6':
        return [`${'#'.repeat(Number(el.tagName[1]))} ${inline(el).trim()}`];
      case 'HR': return ['---'];
      case 'PRE': {
        const lines = el.querySelectorAll('.cm-line');
        const code = lines.length ? [...lines].map((l) => l.textContent ?? '').join('\n')
          : (el.querySelector('code') ?? el).textContent ?? '';
        const lang = /language-([\w+#.-]+)/.exec(el.querySelector('code')?.className ?? '')?.[1] ?? '';
        const fence = fenceFor(code);
        return [`${fence}${lang}\n${code.replace(/\n$/, '')}\n${fence}`];
      }
      case 'BLOCKQUOTE':
        return [children(el).join('\n\n').split('\n').map((l) => `> ${l}`).join('\n')];
      case 'UL': case 'OL': {
        const start = Number((el as HTMLOListElement).start) || 1;
        return [[...el.children].filter((li) => li.tagName === 'LI').map((li, i) => {
          const marker = el.tagName === 'OL' ? `${start + i}. ` : '- ';
          const body = listItem(li).split('\n');
          return marker + body.map((l, j) => (j && l ? ' '.repeat(marker.length) + l : l)).join('\n');
        }).join('\n')];
      }
      case 'TABLE': return [table(el as HTMLTableElement)];
      case 'IMG': return [slot(el as HTMLImageElement)];
      default:
        if (el.matches('.katex-display')) return [inline(el)];
        // Containers (code block chrome, table wrappers, sections) carry no meaning of their own.
        if ([...el.children].some((c) => /^(P|H\d|PRE|UL|OL|TABLE|BLOCKQUOTE|HR|DIV)$/.test(c.tagName))) return children(el);
        { const t = line(el); return t ? [t] : []; }
    }
  };
  const children = (el: Element) => {
    const parts: string[] = [];
    let run = '';
    for (const node of el.childNodes) {
      if (node instanceof Element && !/^(SPAN|A|STRONG|B|EM|I|CODE|DEL|S|BR|SUP|SUB|INPUT)$/.test(node.tagName)) {
        if (run.trim()) parts.push(guardStart(run.trim()));
        run = '';
        parts.push(...block(node));
      } else run += inline(node);
    }
    if (run.trim()) parts.push(guardStart(run.trim()));
    return parts;
  };
  const listItem = (li: Element) => children(li).join(li.querySelector(':scope > p') ? '\n\n' : '\n');
  const table = (el: HTMLTableElement) => {
    const rows = [...el.rows].map((r) => [...r.cells].map((c) => inline(c).trim().replace(/\n/g, '<br>') || ' '));
    if (!rows.length) return '';
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r: string[]) => `| ${[...r, ...Array(width - r.length).fill(' ')].join(' | ')} |`;
    return [pad(rows[0]!), pad(Array(width).fill('---')), ...rows.slice(1).map(pad)].join('\n');
  };

  const out: (Block | ImageBlock | Marker)[] = [];
  for (const [i, part] of children(root).join('\n\n').split('\u0000').entries()) {
    if (i % 2) out.push(images[Number(part)]!);
    else if (part.trim()) out.push({ kind: 'markdown', text: part.trim() });
  }
  return out;
}

/**
 * Opens a chat without reloading the page: through its sidebar link when one is shown, otherwise
 * through the browser history, which ChatGPT's router follows.
 */
export function openConversation(id: string): void {
  const link = [...document.querySelectorAll<HTMLAnchorElement>(selectors.conversationLink)]
    .find((a) => parseConversationHref(a.getAttribute('href'))?.id === id);
  if (link) return link.click();
  // No link in the sidebar (it lists only some chats): change the address the way ChatGPT's own
  // router does and let it react. A full load would close the panel and reload its list.
  history.pushState(history.state, '', `/c/${id}`);
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
}
