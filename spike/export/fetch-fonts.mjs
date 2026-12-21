// Downloads the bundled fonts (SIL OFL 1.1) at pinned revisions, verifies their checksums and
// regenerates src/export/fontCoverage.json. Development only: the extension never downloads fonts.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as fontkit from 'fontkit';

const noto = 'https://raw.githubusercontent.com/notofonts/notofonts.github.io/9e4a4c7c7d739771b1002f1cbedabcc18cdd913d/fonts';
const cjk = 'https://raw.githubusercontent.com/notofonts/noto-cjk/f8d157532fbfaeda587e826d4cd5b21a49186f7c/Sans';
const google = 'https://raw.githubusercontent.com/google/fonts/ff5f6bca9517e1875f133deba6cc680c1212a936/ofl/notoemoji';
const urls = {
  'NotoSans-Regular.ttf': `${noto}/NotoSans/hinted/ttf/NotoSans-Regular.ttf`,
  'NotoSans-Bold.ttf': `${noto}/NotoSans/hinted/ttf/NotoSans-Bold.ttf`,
  'NotoSans-Italic.ttf': `${noto}/NotoSans/hinted/ttf/NotoSans-Italic.ttf`,
  'NotoSans-BoldItalic.ttf': `${noto}/NotoSans/hinted/ttf/NotoSans-BoldItalic.ttf`,
  'NotoSansMono-Regular.ttf': `${noto}/NotoSansMono/hinted/ttf/NotoSansMono-Regular.ttf`,
  'NotoSansMono-Bold.ttf': `${noto}/NotoSansMono/hinted/ttf/NotoSansMono-Bold.ttf`,
  'NotoSansJP-Regular.otf': `${cjk}/SubsetOTF/JP/NotoSansJP-Regular.otf`,
  'NotoSansKR-Regular.otf': `${cjk}/SubsetOTF/KR/NotoSansKR-Regular.otf`,
  'NotoSansTC-Regular.otf': `${cjk}/SubsetOTF/TC/NotoSansTC-Regular.otf`,
  'NotoEmoji.ttf': `${google}/NotoEmoji%5Bwght%5D.ttf`,
  'OFL-NotoCJK.txt': `${cjk}/LICENSE`,
  'OFL-NotoEmoji.txt': `${google}/OFL.txt`,
};
const dir = new URL('./fonts/', import.meta.url);
const lockPath = new URL('./fonts.lock.json', import.meta.url);
const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : {};
mkdirSync(dir, { recursive: true });
for (const [name, url] of Object.entries(urls)) {
  const file = new URL(name, dir);
  if (!existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  const data = readFileSync(file);
  const sha256 = createHash('sha256').update(data).digest('hex');
  if (lock[name] && lock[name].sha256 !== sha256) throw new Error(`${name}: checksum mismatch`);
  lock[name] = { url, bytes: data.length, sha256 };
}
writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');

// Inclusive code point ranges, flattened: [from, to, from, to, ...].
const coverage = {};
for (const [family, name] of Object.entries({
  NotoSans: 'NotoSans-Regular.ttf', NotoSansMono: 'NotoSansMono-Regular.ttf',
  NotoSansJP: 'NotoSansJP-Regular.otf', NotoSansKR: 'NotoSansKR-Regular.otf',
  NotoSansTC: 'NotoSansTC-Regular.otf', NotoEmoji: 'NotoEmoji.ttf',
})) {
  const ranges = [];
  for (const cp of [...new Set(fontkit.create(readFileSync(new URL(name, dir))).characterSet)].sort((a, b) => a - b)) {
    if (ranges.at(-1) === cp - 1) ranges[ranges.length - 1] = cp;
    else ranges.push(cp, cp);
  }
  coverage[family] = ranges;
  console.log(family, ranges.length / 2, 'ranges');
}
writeFileSync(new URL('../../src/export/fontCoverage.json', import.meta.url), JSON.stringify(coverage) + '\n');
