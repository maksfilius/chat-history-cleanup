// Chrome Web Store promotional tile (440×280) from the canonical logo. Deterministic, offline.
// The SVG is the editable source; the PNG is what the Store takes.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './lib/headless.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'docs/store/assets');
const logo = readFileSync(resolve(root, 'public/branding/logo.svg'), 'utf8');
const logoBody = logo.slice(logo.indexOf('>') + 1, logo.lastIndexOf('</svg>'));
const font = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif`;
const promo = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="280" viewBox="0 0 440 280">
  <defs>
    <radialGradient id="lime" cx="0.08" cy="0.05" r="0.75"><stop offset="0" stop-color="#c9f27b" stop-opacity=".2"/><stop offset="1" stop-color="#c9f27b" stop-opacity="0"/></radialGradient>
    <radialGradient id="mint" cx="0.95" cy="1" r="0.7"><stop offset="0" stop-color="#7fd8b0" stop-opacity=".14"/><stop offset="1" stop-color="#7fd8b0" stop-opacity="0"/></radialGradient>
    <linearGradient id="base" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#141a14"/><stop offset="1" stop-color="#0c0f0c"/></linearGradient>
  </defs>
  <rect width="440" height="280" fill="url(#base)"/>
  <rect width="440" height="280" fill="url(#lime)"/>
  <rect width="440" height="280" fill="url(#mint)"/>
  <g transform="translate(34 34) scale(.6)">${logoBody}</g>
  <text x="36" y="160" fill="#F1F4EE" font-family="${font}" font-size="36" font-weight="700" letter-spacing="-1">Chat Cleanup</text>
  <text x="37" y="199" fill="#C9F27B" font-family="${font}" font-size="21" font-weight="700" letter-spacing="-.3">Your chats. Your control.</text>
  <text x="37" y="232" fill="#A9B3AB" font-family="${font}" font-size="16">Manage your ChatGPT history.</text>
</svg>
`;
const svgPath = resolve(output, 'promo-tile-440x280.svg');
writeFileSync(svgPath, promo);
const page = await launch({ width: 440, height: 280 });
await page.navigate(pathToFileURL(svgPath).href);
writeFileSync(resolve(output, 'promo-tile-440x280.png'), await page.shot());
if (page.errors.length) throw new Error('Render errors: ' + JSON.stringify(page.errors));
page.close();
console.log('Store asset: docs/store/assets/promo-tile-440x280.png');
