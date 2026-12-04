import en from '../public/_locales/en/messages.json' with { type: 'json' };

/**
 * UI strings come from Chrome's own `_locales/<locale>/messages.json`. Chrome picks the user's
 * locale and falls back to `default_locale` (en) for any key a translation lacks.
 *
 * The English file is also bundled, so the same code runs where `chrome.i18n` does not exist:
 * node tests, the browser tests' synthetic `chrome`, and the landing demo. An orphaned content
 * script (extension updated while the tab stayed open) also keeps its text this way.
 *
 * Messages use `{name}` placeholders, not Chrome's `$1`/placeholders block: the same file then
 * works without Chrome, and translators see readable names.
 */
type Messages = Record<string, { message: string }>;
const bundled = en as Messages;

function raw(key: string): string {
  try {
    const value = typeof chrome === 'undefined' ? '' : chrome.i18n?.getMessage(key);
    if (value) return value;
  } catch {
    // Invalidated extension context: fall through to the bundled English.
  }
  return bundled[key]?.message ?? '';
}

/**
 * The language the strings are actually in. A Russian browser without a Russian translation
 * reads English text, so plural rules must be English too, not Russian.
 */
export const lang = (): string => raw('locale') || 'en';

let numberFormat: Intl.NumberFormat | null = null;
export const formatNumber = (n: number): string =>
  (numberFormat ??= new Intl.NumberFormat(lang())).format(n);

type Vars = Record<string, string | number>;

function fill(template: string, vars?: Vars): string {
  if (!vars) return template;
  // One pass, so a substituted title containing "{n}" is never expanded again.
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = vars[name];
    if (value === undefined) return whole;
    return typeof value === 'number' ? formatNumber(value) : value;
  });
}

/** A message by key. A missing key renders as the key itself, so the gap is visible. */
export function t(key: string, vars?: Vars): string {
  return fill(raw(key) || key, vars);
}

/** Has this key a message? For codes stored before they had one (old saved batches). */
export const hasMessage = (key: string): boolean => raw(key) !== '';

/** A counted message: `key_one`, `key_few`, … chosen by the strings' language, then `key_other`. */
export function tn(key: string, n: number, vars?: Vars): string {
  const form = new Intl.PluralRules(lang()).select(n);
  return fill(raw(`${key}_${form}`) || raw(`${key}_other`) || key, { n, ...vars });
}

/** "a, b and c" in the strings' language. */
export const formatList = (items: string[]): string =>
  new Intl.ListFormat(lang(), { style: 'short', type: 'unit' }).format(items);
