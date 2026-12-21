// Builds the development-only prototype extension into spike/export/dist. Nothing here is part of
// the shipping build.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
rmSync(here('dist'), { recursive: true, force: true });
mkdirSync(here('dist'), { recursive: true });
await build({
  entryPoints: [here('page.ts'), here('worker.ts'), here('frame.ts'), here('content.ts')], outdir: here('dist'),
  bundle: true, minify: true, format: 'iife', target: 'chrome120', logLevel: 'warning', loader: { '.svg': 'text' },
});
// The panel's page-world half is the shipping one, unchanged.
await build({
  entryPoints: [fileURLToPath(new URL('../../src/content/pageBridge.ts', import.meta.url))], outfile: here('dist/pageBridge.js'),
  bundle: true, format: 'iife', target: 'chrome120', logLevel: 'warning',
});
cpSync(here('index.html'), here('dist/index.html'));
cpSync(here('frame.html'), here('dist/frame.html'));
cpSync(fileURLToPath(new URL('../../public/_locales', import.meta.url)), here('dist/_locales'), { recursive: true });
cpSync(fileURLToPath(new URL('../../public/icons', import.meta.url)), here('dist/icons'), { recursive: true });
cpSync(here('fonts'), here('dist/fonts'), { recursive: true });
const faces = { NotoSans: ['Regular', 'Bold', 'Italic', 'BoldItalic'], NotoSansMono: ['Regular', 'Bold'] };
const face = (family, file, extra = '') => `@font-face { font-family: ${family}; src: url(fonts/${file}); ${extra} }`;
writeFileSync(here('dist/page.css'), [
  ...Object.entries(faces).flatMap(([family, styles]) => styles.map((s) => face(family, `${family}-${s}.ttf`,
    `font-weight: ${s.includes('Bold') ? 700 : 400}; font-style: ${s.includes('Italic') ? 'italic' : 'normal'};`))),
  ...readdirSync(here('fonts')).filter((f) => f.endsWith('.otf')).map((f) => face(f.split('-')[0], f)),
  face('NotoEmoji', 'NotoEmoji.ttf'),
  readFileSync(here('ui.css'), 'utf8'),
].join('\n'));
// The shipping manifest with Export added. Load this instead of the shipping build, not next to it:
// both would put a panel on chatgpt.com.
const shipping = JSON.parse(readFileSync(fileURLToPath(new URL('../../public/manifest.json', import.meta.url)), 'utf8'));
writeFileSync(here('dist/manifest.json'), JSON.stringify({
  ...shipping, name: 'Chat Cleanup DEV (export)', version: '0.0.1',
  description: 'Development build with Export. Not for distribution.',
  // The prototype page: synthetic chats and the import of an official ChatGPT export.
  options_page: 'index.html',
  // `downloads` saves the file and reports when it is saved: that is when a free PDF is counted.
  permissions: ['storage', 'downloads'],
  // The export view is shown inside the panel. A per-session address keeps pages from finding it.
  web_accessible_resources: [{ resources: ['frame.html'], matches: ['https://chatgpt.com/*'], use_dynamic_url: true }],
  // Stricter than the MV3 default: nothing may be loaded or sent outside the package.
  content_security_policy: { extension_pages: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'" },
}, null, 2));
