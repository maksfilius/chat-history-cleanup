import coverage from './fontCoverage.json' with { type: 'json' };

/**
 * PDF libraries draw with exactly the font they are told to use, so each character is matched to
 * a bundled font that has its glyph. Coverage is generated from the font files by
 * spike/export/fetch-fonts.mjs.
 */
export type FontFamily = keyof typeof coverage;

const all = (file: string) => ({ normal: file, bold: file, italics: file, bolditalics: file });
// ponytail: CJK and emoji ship in one weight (bold CJK adds about 14 MB); decide in the ADR.
export const FONT_FILES: Record<FontFamily, Record<'normal' | 'bold' | 'italics' | 'bolditalics', string>> = {
  NotoSans: {
    normal: 'NotoSans-Regular.ttf', bold: 'NotoSans-Bold.ttf',
    italics: 'NotoSans-Italic.ttf', bolditalics: 'NotoSans-BoldItalic.ttf',
  },
  NotoSansMono: {
    normal: 'NotoSansMono-Regular.ttf', bold: 'NotoSansMono-Bold.ttf',
    italics: 'NotoSansMono-Regular.ttf', bolditalics: 'NotoSansMono-Bold.ttf',
  },
  NotoSansJP: all('NotoSansJP-Regular.otf'),
  NotoSansKR: all('NotoSansKR-Regular.otf'),
  NotoSansTC: all('NotoSansTC-Regular.otf'),
  NotoEmoji: all('NotoEmoji.ttf'),
};

function covers(family: FontFamily, cp: number): boolean {
  const ranges = coverage[family];
  let lo = 0;
  let hi = ranges.length / 2 - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < ranges[mid * 2]!) hi = mid - 1;
    else if (cp > ranges[mid * 2 + 1]!) lo = mid + 1;
    else return true;
  }
  return false;
}

export type HanHint = 'ja' | 'ko' | 'zh';
/** Han characters are drawn differently per language; kana or hangul nearby tells which. */
export const hanHint = (text: string, fallback: HanHint = 'zh'): HanHint =>
  /[\u3040-\u30ff]/.test(text) ? 'ja' : /[\uac00-\ud7af\u1100-\u11ff]/.test(text) ? 'ko' : fallback;

const CJK: Record<HanHint, FontFamily[]> = {
  ja: ['NotoSansJP', 'NotoSansTC', 'NotoSansKR'],
  ko: ['NotoSansKR', 'NotoSansTC', 'NotoSansJP'],
  zh: ['NotoSansTC', 'NotoSansJP', 'NotoSansKR'],
};

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
/** Joiners and variation selectors shape a cluster but need no glyph of their own. */
const INVISIBLE = /[\u200b-\u200f\u2060\ufeff\ufe00-\ufe0f]/u;
/** Direction overrides can make a line read as something else, so they are printed as codes. */
const OVERRIDE = /[\u202a-\u202e\u2066-\u2069]/;
const EMOJI = /\p{Emoji_Presentation}|\ufe0f/u;
const SIMPLE = /^[\n\x20-\x7e\u00a0-\u017f\u0400-\u045f\u2013\u2014\u2018-\u201e\u2026]*$/;

export interface Run { text: string; font: FontFamily }

export function splitRuns(text: string, base: 'NotoSans' | 'NotoSansMono', hint: HanHint): { runs: Run[]; missing: string[] } {
  if (SIMPLE.test(text)) return { runs: text ? [{ text, font: base }] : [], missing: [] };
  const runs: Run[] = [];
  const missing: string[] = [];
  const push = (piece: string, font: FontFamily) => {
    const last = runs.at(-1);
    if (last?.font === font) last.text += piece;
    else runs.push({ text: piece, font });
  };
  const fallbacks: FontFamily[] = [base, 'NotoSans', 'NotoSansMono', ...CJK[hint], 'NotoEmoji'];
  const pick = (chars: string[], order: FontFamily[]) =>
    chars.some((c) => OVERRIDE.test(c)) ? undefined : order.find((f) => chars.every((c) => c === '\n' || covers(f, c.codePointAt(0)!)));

  for (const { segment } of segmenter.segment(text)) {
    const chars = [...segment].filter((c) => !INVISIBLE.test(c));
    if (chars.length === 0) continue;
    const order: FontFamily[] = EMOJI.test(segment) ? ['NotoEmoji', ...fallbacks] : fallbacks;
    const font = pick(chars, order);
    if (font) { push(font === 'NotoEmoji' ? segment : chars.join(''), font); continue; }
    // No font has the whole cluster: draw its characters one by one and name what is left.
    for (const c of chars) {
      const single = pick([c], order);
      if (single) { push(c, single); continue; }
      const name = `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
      push(`[${name}]`, base);
      missing.push(name);
    }
  }
  return { runs, missing };
}
