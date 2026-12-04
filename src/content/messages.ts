import type { ApiError } from '../chatgpt/api.ts';

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
      ? `about ${Math.max(1, Math.ceil(e.retryAfterMs / 60_000))} min`
      : 'a few minutes';
    return `ChatGPT is rate-limiting this account, so the chat list could not be loaded. ` +
      `Wait ${wait}, then reopen Chat Cleanup. Nothing was changed.`;
  }
  if (e.status === 401 || e.status === 403) {
    return 'Your ChatGPT session has ended. Reload the page, sign in, then reopen Chat Cleanup.';
  }
  if (e.status === 0) {
    return 'Could not reach ChatGPT. Check your connection, then reopen Chat Cleanup.';
  }
  return `Could not load the chat list (HTTP ${e.status}). Reload the page and try again.`;
}
