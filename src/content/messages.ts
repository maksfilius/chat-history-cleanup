import type { ApiError } from '../chatgpt/api.ts';
import { hasMessage, t, tn } from '../i18n.ts';

/**
 * Why the chat list could not be loaded, in terms the reader can act on.
 *
 * This used to append "Are you signed in?" to every failure. A rate limit is the common one and
 * has nothing to do with signing in, so the question sent people to check the one thing that was
 * already fine.
 */
export function loadFailure(e: ApiError): string {
  if (e.status === 429) {
    const wait = e.retryAfterMs
      ? tn('wait_minutes', Math.max(1, Math.ceil(e.retryAfterMs / 60_000)))
      : t('wait_few_minutes');
    return t('load_rate_limited', { wait });
  }
  if (e.status === 401 || e.status === 403) return t('load_signed_out');
  if (e.status === 0) return t('load_offline');
  return t('load_http', { status: String(e.status) });
}

/**
 * Words a queue failure code (`code` or `code:detail`, see operationQueue.ts). Batches saved by
 * 0.2 hold English sentences instead of codes; those are shown as they are.
 */
export function errorText(code: string | undefined): string {
  if (!code) return t('error_unknown');
  if (!/^[a-z_]+(?::.*)?$/.test(code)) return code;
  const at = code.indexOf(':');
  const head = at < 0 ? code : code.slice(0, at);
  const detail = at < 0 ? '' : code.slice(at + 1);
  if (head === 'unresolved') return t('error_unresolved', { reason: errorText(detail) });
  if (head === 'http' || head === 'unconfirmed') return t(`error_${head}`, { status: detail });
  if (head === 'no_effect' && hasMessage(`error_no_effect_${detail}`)) {
    return t(`error_no_effect_${detail}`);
  }
  return hasMessage(`error_${code}`) ? t(`error_${code}`) : code;
}

/** Fixed destinations for feedback. Opened by the user; nothing is sent automatically. */
export const links = {
  support: 'mailto:chatcleanup.support@gmail.com?subject=Chat%20Cleanup',
  reviews: 'https://chromewebstore.google.com/detail/ldaeofnbfjlljghcfflkalndgfkdeahi/reviews',
} as const;
