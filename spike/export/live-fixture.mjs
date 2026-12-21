// A synthetic chatgpt.com: the markup ChatGPT renders for a conversation, with invented content.
// No real chat is used anywhere in these checks.
export const ID1 = '11111111-1111-4111-8111-111111111111';
export const ID2 = '22222222-2222-4222-8222-222222222222';
export const ID3 = '33333333-3333-4333-8333-333333333333';
export const TITLES = { [ID1]: 'Fixture: everything', [ID2]: 'Fixture: long chat', [ID3]: 'Fixture: virtualized 2026-12' };
import { deflateSync } from 'node:zlib';
/** A solid PNG of any size, made here so the fixture needs no files. */
export function makePng(w, h, [r, g, b] = [40, 120, 200], alpha) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = alpha === undefined ? 2 : 6;
  const px = alpha === undefined ? [r, g, b] : [r, g, b, alpha];
  const raw = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => px).flat())])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** The full image of the blurred-preview case. */
/** Fully transparent white, like a chart drawn for a dark chat: invisible on a white page. */
export const BIG_PNG = makePng(300, 200, [255, 255, 255], 0);
const PREVIEW = `data:image/png;base64,${makePng(6, 4).toString('base64')}`;
// 8×8 red PNG
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64');

const katex = (tex, display) => {
  const inner = `<span class="katex"><span class="katex-mathml" style="position:absolute;clip:rect(1px,1px,1px,1px);overflow:hidden;height:1px;width:1px"><math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">RENDERED-MATH</span></span>`;
  return display ? `<span class="katex-display">${inner}</span>` : inner;
};
const turn = (role, id, body) => `<article><h5 class="sr-only">${role === 'user' ? 'You said:' : 'ChatGPT said:'}</h5>
  <div data-message-author-role="${role}" data-message-id="${id}">${body}</div>
  <div class="actions"><button>Copy</button><button aria-label="Good response">👍</button></div></article>`;
const user = (id, text) => turn('user', id, `<div class="whitespace-pre-wrap">${text}</div>`);
const ai = (id, html) => turn('assistant', id, `<div class="markdown prose">${html}</div>`);

const rich = [
  user('u1', 'Привет! Как это сделать?\n  * keep these stars *\n# not a heading\n1. not a list'),
  ai('a1', `<h2>Overview</h2>
    <p>This is <strong>bold</strong>, <em>italic</em>, <del>gone</del> and <code>inline_code()</code> with a <a href="https://example.com/doc">link</a>.</p>
    <ul><li>First point<ul><li>Nested point</li></ul></li><li><p>Second point</p></li></ul>
    <ol start="3"><li>Third step</li><li>Fourth step</li></ol>
    <pre class="overflow-visible!"><div class="contain-inline-size"><div class="flex items-center">python</div><div class="sticky"><button>Copy code</button></div><div class="overflow-y-auto p-4" dir="ltr"><code class="whitespace-pre! language-python"><span>def add(a, b):</span>\n<span>    return a + b  # indented</span></code></div></div></pre>
    <div class="overflow-x-auto"><table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody><tr><td>alpha</td><td>1 | 2</td></tr><tr><td>beta</td><td><code>x</code></td></tr></tbody></table></div>
    <blockquote><p>Quoted wisdom here.</p></blockquote>
    <p>Inline math ${katex('a^2 + b^2 = c^2')} in text.</p>
    ${katex('\\int_0^1 x\\,dx = \\tfrac12', true)}
    <hr><p>Price is $5 &amp; [not a link] *literal*.</p>`),
  user('u2', '日本語のテスト・한국어 테스트・繁體中文測試・Größe ändern'),
  ai('a2', `<p>Here is the chart you asked for.</p><p><img src="/backend-api/estuary/content?id=file_1" alt="Red square chart" width="64" height="64"></p>
    <p><img src="https://images.shop.test/recipe.png" alt="Recipe photo" width="64" height="64"></p>
    <pre><div class="cm-editor"><div class="cm-content"><div class="cm-line">const x = 1;</div><div class="cm-line">  console.log(x);</div></div></div></pre>`),
  turn('assistant', 'a3', '<div class="markdown prose"><p>Canvas follows.</p></div><div class="canvas-card">Canvas: Plan draft</div>'),
];
export const RICH_PIECES = [
  'Привет! Как это сделать?', '* keep these stars *', '# not a heading', '1. not a list',
  'Overview', 'This is bold, italic, gone and inline_code() with a link.', 'First point', 'Nested point', 'Second point',
  '3.', 'Third step', '4.', 'Fourth step', 'def add(a, b):', 'return a + b  # indented', 'Name', 'Value', 'alpha', '1 | 2', 'beta', 'x',
  'Quoted wisdom here.', 'Inline math', 'a^2 + b^2 = c^2', 'in text.', '\\int_0^1 x\\,dx = \\tfrac12',
  'Price is $5 & [not a link] *literal*.',
  '日本語のテスト・한국어 테스트・繁體中文測試・Größe ändern',
  'Here is the chart you asked for.', 'Red square chart', 'Recipe photo', 'Open the image', 'const x = 1;', 'console.log(x);',
  'Canvas follows.', 'Canvas: Plan draft',
];
/** Text that is on the page but is not part of what was written. */
export const NOT_EXPORTED = ['You said', 'ChatGPT said', 'Copy code', 'RENDERED-MATH', 'Good response'];

const long = Array.from({ length: 400 }, (_, i) => i % 2
  ? ai(`l${i}`, `<p>Answer ${i}: ${'lorem ipsum dolor sit amet '.repeat(12)}</p><pre><code class="language-js">console.log(${i});</code></pre>`)
  : user(`l${i}`, `Question ${i}: what about item ${i}?`)).join('');

export const THREADS = { [ID1]: rich.join(''), [ID2]: long };

/** One page for every chat: the address picks the thread, and links switch without a reload. */
export const page = (id) => `<!doctype html><html class="light"><head><meta charset="utf-8"><title>${TITLES[id] ?? 'ChatGPT'}</title></head><body>
<nav aria-label="Chat history">${Object.entries(TITLES).map(([i, t]) => `<a href="/c/${i}">${t}</a>`).join('')}</nav>
<main><div id="thread">${THREADS[id] ?? ''}</div></main>
<script>
const threads = ${JSON.stringify(THREADS)};
const titles = ${JSON.stringify(TITLES)};
// A router like ChatGPT's: links and the browser history switch chats without a reload.
window.loadedOnce = true;
const show = (id) => {
  document.getElementById('thread').innerHTML = '';
  setTimeout(() => { document.getElementById('thread').innerHTML = threads[id] ?? ''; document.title = titles[id]; }, 300);
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('nav a');
  if (!a) return;
  e.preventDefault();
  history.pushState({}, '', a.getAttribute('href'));
  show(a.getAttribute('href').split('/').pop());
});
window.addEventListener('popstate', () => show(location.pathname.split('/').pop()));
</script></body></html>`;

// --- the layout seen on chatgpt.com on 2026-12-18: virtualized question-and-answer turns ---
export const VTURNS = 100;
/** Turns shown at first; older ones come in batches when the chat is at its top. */
const VFIRST = 20, VBATCH = 20;
const vturn = (i) => `<div data-turn-key="turn-${i}-RENDER">
  <div role="separator" data-markdown-copy="exclude"><time datetime="2026-12-18">Today</time></div>
  <div data-transcript-key="t${i}"><h4 class="sr-only" data-conversation-role="user">You said:</h4>
    <div ${i % 4 === 1 ? '' : `data-chatgpt-search-message-ids="${i % 5 ? `user-${i}` : 'shared-id'}"`}><div data-user-message-bubble="true"><div><div class="whitespace-pre-wrap">Virtual question ${i}?</div></div></div>
      <div data-markdown-copy="exclude"><button aria-label="Edit message">Edit</button></div></div></div>
  <div data-open="false" inert aria-hidden="true"><div data-chatgpt-assistant-response=""><div data-markdown-text-style="assistant-message"><p>HIDDEN DRAFT ${i}</p></div></div></div>
  <div data-turn-activity-window="" data-open="true"><div data-transcript-key="assistant-message-${i}" data-turn-response="answer">
    <span hidden data-chatgpt-agent-turn-start=""></span>
    <div data-final-response="" data-chatgpt-assistant-response="" data-chatgpt-search-message-ids="${i % 3 ? `a-${i} b-${i}` : `user-${i}`}">
      <h4 class="sr-only" data-conversation-role="assistant">ChatGPT said:</h4>
      <div data-response-body="r${i}"><div ${i % 3 ? `data-chatgpt-selection-message-id="assistant-${i}"` : ''}>
        <div data-markdown-text-style="assistant-message"><div data-chatgpt-copy-reference="0" data-markdown-copy="contents">
          <p>Virtual answer ${i} with <strong>bold</strong> text.</p><ul><li>Point ${i}</li></ul>${i === 33
            ? '<svg width="200" height="120" aria-label="Sales chart 33"><rect width="200" height="120" fill="#ccc"/></svg>' : ''}${i % 10 === 7
            ? `<p><img alt="Diagram ${i}" src="${PREVIEW}" data-full="/backend-api/estuary/content?id=big" width="240" height="160"></p>` : ''}
        </div></div></div></div></div></div></div>
  ${i === 44 ? `<div data-chatgpt-assistant-response=""><div data-chatgpt-selection-message-id="widget-44"><iframe title="Flight widget 44" style="width:300px;height:150px;border:0"></iframe></div></div>` : ''}
  <div data-markdown-copy="exclude"><button aria-label="Copy">Copy</button></div>
</div>`;
export const VPIECES = Array.from({ length: VTURNS }, (_, i) => [`Virtual question ${i}?`, `Virtual answer ${i} with bold text.`, `Point ${i}`,
  ...(i === 33 ? ['[Content not included: chart or drawing, Sales chart 33]'] : []),
  ...(i % 10 === 7 ? [`Diagram ${i}`] : []),
  ...(i === 44 ? ['[Content not included: embedded app, Flight widget 44]'] : [])]).flat();
export const VNOT_EXPORTED = ['HIDDEN DRAFT', 'You said', 'ChatGPT said', 'Edit', 'Today'];

/** Turns far from the screen are emptied, as on chatgpt.com; it opens scrolled to the end. */
export const virtualPage = () => `<!doctype html><html class="light"><head><meta charset="utf-8"><title>${TITLES[ID3]}</title></head><body>
<nav aria-label="Chat history">${Object.entries(TITLES).map(([i, t]) => `<a href="/c/${i}">${t}</a>`).join('')}</nav>
<aside data-mcp-app-scroll-host="true" style="height:60px;overflow:auto"><div style="height:200px">An embedded app with its own scrolling</div></aside>
<main><div data-mcp-app-scroll-host="true" class="thread-scroll-container" style="height:420px;overflow-y:auto;overflow-anchor:none;background:#212121;color:#eee">
</div></main>
<script>
const html = ${JSON.stringify(Array.from({ length: VTURNS }, (_, i) => vturn(i)))};
const N = ${VTURNS}, WINDOW = 50, BATCH = ${VBATCH};
const scroller = document.querySelector('.thread-scroll-container');
// Turns lo..hi-1 exist as placeholders; at most WINDOW of them, like a sliding window.
let lo = N - ${VFIRST}, hi = N;
// As seen on chatgpt.com (2026-12-18): most turns are not inside a [data-virtualized-turn].
const placeholder = (i) => { const d = document.createElement('div'); if (i % 20 === 0) d.setAttribute('data-virtualized-turn', ''); d.dataset.i = i;
  // Some answers are very long: their turn is many screens tall.
  d.style.cssText = 'height:' + (i % 25 === 12 ? 4000 : 350) + 'px;contain:size;overflow-y:clip'; return d; };
scroller.append(...Array.from({ length: hi - lo }, (_, k) => placeholder(lo + k)));
const turns = () => [...scroller.children].filter((t) => t.dataset.i !== undefined);
const paint = () => turns().forEach((t) => {
  const near = t.offsetTop + t.offsetHeight > scroller.scrollTop - 400 && t.offsetTop < scroller.scrollTop + scroller.clientHeight + 400;
  if (near && !t.firstChild) {
    // Like chatgpt.com may: a redrawn turn gets a new key.
    t.innerHTML = html[t.dataset.i].replace('RENDER', String(++window.renders));
    // Like chatgpt.com: a blurred small preview first, the full image a moment later.
    for (const img of t.querySelectorAll('img[data-full]')) setTimeout(() => { img.src = img.dataset.full; }, 400);
  }
  if (!near && t.firstChild) t.replaceChildren();
});
let loading = false;
const later = (fn) => { loading = true; setTimeout(() => { fn(); loading = false; paint(); }, 700); };
window.scrolls = 0;
window.renders = 0;
scroller.addEventListener('scroll', () => {
  window.scrolls++;
  paint();
  if (loading) return;
  if (scroller.scrollTop < 100 && lo > 0) later(() => {
    // Like chatgpt.com: the chat stays at its very top after older turns arrive, so the next batch
    // needs another scroll event; setting scrollTop to 0 again does not fire one.
    const from = Math.max(0, lo - BATCH);
    mark.after(...Array.from({ length: lo - from }, (_, k) => placeholder(from + k)));
    lo = from;
    scroller.scrollTop = 0;
    while (hi - lo > WINDOW) { scroller.lastElementChild.remove(); hi--; } // the newest are dropped
  });
  else if (scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 100 && hi < N) later(() => {
    const to = Math.min(N, hi + BATCH);
    scroller.append(...Array.from({ length: to - hi }, (_, k) => placeholder(hi + k)));
    hi = to;
    while (hi - lo > WINDOW) { const t = mark.nextElementSibling, h = t.offsetHeight; t.remove(); scroller.scrollTop -= h; lo++; } // the oldest are dropped
  });
});
// A first child that is not a turn, as on chatgpt.com.
const mark = document.createElement('div'); mark.style.height = '1px';
scroller.prepend(mark);
scroller.scrollTop = scroller.scrollHeight;
paint();
</script></body></html>`;
