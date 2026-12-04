import { t } from '../i18n.ts';

export const DAY_MS = 86_400_000;

/** Days since `ts`. Undefined timestamp means unknown age — callers must fail safe. */
export function daysSince(ts: number | undefined, now = Date.now()): number | undefined {
  if (ts === undefined || Number.isNaN(ts)) return undefined;
  return Math.floor((now - ts) / DAY_MS);
}

/** Short human age for a row: "today", "6d", "3mo", "2y" in English. */
export function formatAge(ts: number | undefined, now = Date.now()): string {
  const d = daysSince(ts, now);
  if (d === undefined) return t('age_unknown');
  if (d <= 0) return t('age_today');
  if (d < 30) return t('age_days', { n: d });
  if (d < 365) return t('age_months', { n: Math.floor(d / 30) });
  return t('age_years', { n: Math.floor(d / 365) });
}
