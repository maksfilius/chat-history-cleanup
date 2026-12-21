// Runs both renderers in real Chrome, as an unpacked extension in a throwaway profile, and checks
// the files. Usage: node spike/export/bench.mjs [F1 F2 ...]
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { openPage, outside, pageErrors, rendererMemory, send, stopChrome } from './chrome.mjs';
import { FIXTURES } from './fixtures.ts';
import { verify } from './verify.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FIXTURES);
mkdirSync(here('out'), { recursive: true });
/** Runs `work` and returns its result with the peak growth in memory. */
async function withMemory(work) {
  const before = rendererMemory();
  let peak = before;
  const timer = setInterval(() => { peak = Math.max(peak, rendererMemory()); }, 100);
  try { return [await work(), Math.round(Math.max(peak, rendererMemory()) - before)]; } finally { clearInterval(timer); }
}

const results = [];
let failed = false;
try {
  const candidates = {
    // Printing through DevTools is how this test gets bytes; a user of candidate A gets a dialog.
    'A-print': async ({ cdp, evaluate }, fixture, options) => {
      const start = performance.now();
      await evaluate(`spike.print('${fixture}', ${options})`);
      const { data } = await cdp('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
      return { bytes: Buffer.from(data, 'base64'), ms: performance.now() - start, warnings: [] };
    },
    'B-pdfmake': async ({ evaluate }, fixture, options) => {
      const r = await evaluate(`(async () => {
        let last = performance.now(), stall = 0;
        const beat = setInterval(() => { const now = performance.now(); stall = Math.max(stall, now - last); last = now; }, 20);
        const start = performance.now();
        const { bytes: pdf, warnings } = await spike.pdf('${fixture}', ${options});
        const total = performance.now() - start;
        clearInterval(beat);
        const url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([pdf])); });
        return { data: url.slice(url.indexOf(',') + 1), warnings, total, stall };
      })()`);
      return { bytes: Buffer.from(r.data, 'base64'), ms: r.total, warnings: r.warnings, stall: Math.round(r.stall) };
    },
  };
  const run = async (name, fixtureId, label, options, times, expectedSize, footer) => {
    const timings = [];
    let last;
    let memory = 0;
    let pwned;
    for (let i = 0; i < times; i++) {
      const tab = await openPage();
      [last, memory] = await withMemory(() => candidates[name](tab, fixtureId, options));
      timings.push(Math.round(last.ms));
      pwned = await tab.evaluate('globalThis.pwned');
      await tab.close();
    }
    const file = `${label}-${name}.pdf`;
    writeFileSync(here(`out/${file}`), last.bytes);
    const fixture = FIXTURES[fixtureId]();
    if (options.includes('title: false')) fixture.expected.shift();
    const check = await verify(last.bytes, fixture, { footer });
    if (check.size.some((n, i) => Math.abs(n - expectedSize[i]) > 1)) check.problems.push(`page size ${check.size}`);
    if (name === 'B-pdfmake') for (const w of fixture.warnings) if (!w.test(last.warnings.join())) check.problems.push(`not reported: ${w}`);
    if (name === 'B-pdfmake' && pwned !== undefined) check.problems.push('content ran as code');
    timings.sort((a, b) => a - b);
    const row = {
      file, found: `${check.found}/${check.expected}`, problems: check.problems.length, pages: check.pages,
      kB: Math.round(last.bytes.length / 1024), medianMs: timings[timings.length >> 1], worstMs: timings.at(-1),
      stallMs: last.stall, memoryMB: memory,
    };
    results.push({ ...row, timings, details: check.problems, warnings: last.warnings });
    console.log(JSON.stringify(row));
    for (const p of check.problems.slice(0, 6)) console.log('   ', p);
    if (check.problems.length) failed = true;
  };
  for (const name of Object.keys(candidates)) {
    // The hostile, branch and partial-source fixtures test our own rules, not the print baseline.
    for (const f of ids.filter((x) => name !== 'A-print' || !/^(F7|F10|F11|S)/.test(x))) await run(name, f, f, 'spike.DEFAULT_OPTIONS', 3, [595.28, 841.89], true);
    if (ids.includes('F1')) {
      await run(name, 'F1', 'F1-letter14', "{ pageSize: 'LETTER', fontSize: 14, title: false, date: false, pageNumbers: false }", 1, [612, 792], false);
    }
  }
  console.log(`requests outside the extension: ${outside().length}; page errors: ${pageErrors.length}`);
  if (outside().length || pageErrors.length) { failed = true; console.log(outside(), pageErrors); }
  const { product } = await send('Browser.getVersion');
  writeFileSync(here('out/results.json'), JSON.stringify({
    date: new Date().toISOString(), browser: product, os: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0].model,
    ramGB: os.totalmem() / 2 ** 30, outside: outside(), pageErrors, results,
  }, null, 2));
} finally {
  await stopChrome();
}
process.exitCode = failed ? 1 : 0;
