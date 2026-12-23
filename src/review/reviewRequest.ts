import { t } from '../i18n.ts';
import { readKeyState, removeKey, writeKey } from '../storage/local.ts';

/**
 * Asks for a Chrome Web Store review after a finished operation, quietly and rarely:
 * at most twice per install, at least 14 days apart, never again once the review page was opened.
 * The timing lives here, so any finished operation (cleanup today, export later) can ask.
 */

export const REVIEW_KEY = 'reviewRequest';
export const REVIEW_URL = 'https://chromewebstore.google.com/detail/ldaeofnbfjlljghcfflkalndgfkdeahi/reviews';
export const REVIEW_INTERVAL_MS = 14 * 24 * 60 * 60 * 1000;
export const REVIEW_MAX_SHOWS = 2;

export interface ReviewState {
  /** How many times the request was shown automatically. */
  shows: number;
  lastShownAt?: number;
  /** The review page was opened, from the request or the menu. It does not mean a review was left. */
  visited: boolean;
}

export function parseReviewState(value: unknown): ReviewState {
  const v = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const shows = Number.isSafeInteger(v.shows) && (v.shows as number) > 0 ? v.shows as number : 0;
  const last = typeof v.lastShownAt === 'number' && Number.isFinite(v.lastShownAt) ? v.lastShownAt : undefined;
  return { shows, ...(last === undefined ? {} : { lastShownAt: last }), visited: v.visited === true };
}

/**
 * Which operations may be followed by the request: finished (nothing left pending, so not
 * stopped or interrupted) and at least one chat done. How many failed does not matter: the
 * request is never filtered by how well things went.
 */
export const reviewDue = (done: number, pending: number): boolean => pending === 0 && done > 0;

export function shouldAskForReview(state: ReviewState, now: number): boolean {
  if (state.visited || state.shows >= REVIEW_MAX_SHOWS) return false;
  return state.lastShownAt === undefined || now - state.lastShownAt >= REVIEW_INTERVAL_MS;
}

/** The record of v0.2–v0.3.0, which asked once after the second successful batch. */
export const LEGACY_FEEDBACK_KEY = 'feedback';

/**
 * From the old record: someone who already answered the old line (rated or "Not now", which it did
 * not tell apart) counts as asked once, so they are asked at most once more. Then it is removed.
 */
export function fromLegacyFeedback(value: unknown): ReviewState {
  const v = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return { shows: v.dismissed === true ? 1 : 0, visited: false };
}

async function migrateFeedback(): Promise<ReviewState> {
  const legacy = await readKeyState<unknown>(LEGACY_FEEDBACK_KEY);
  if (!legacy.ok || legacy.value === undefined) return parseReviewState(undefined);
  await removeKey(LEGACY_FEEDBACK_KEY);
  return fromLegacyFeedback(legacy.value);
}

/** Opens the Store review page in a new tab and remembers it. The user rates there themselves. */
export async function openReviewPage(): Promise<void> {
  window.open(REVIEW_URL, '_blank', 'noopener,noreferrer');
  const stored = await readKeyState<unknown>(REVIEW_KEY);
  if (!stored.ok) return;
  // Straight from the menu before any request was shown: the old record has nothing left to say.
  const state = stored.value === undefined ? await migrateFeedback() : parseReviewState(stored.value);
  await writeKey(REVIEW_KEY, { ...state, visited: true });
}

/**
 * After a finished operation: adds the request to `container` when it is due. The show is recorded
 * before it appears; with storage unavailable nothing is shown, so it can never repeat unbounded.
 */
export async function maybeAskForReview(container: HTMLElement, now = Date.now()): Promise<boolean> {
  const stored = await readKeyState<unknown>(REVIEW_KEY);
  if (!stored.ok) return false;
  const state = stored.value === undefined ? await migrateFeedback() : parseReviewState(stored.value);
  if (!shouldAskForReview(state, now)) return false;
  if (!(await writeKey(REVIEW_KEY, { ...state, shows: state.shows + 1, lastShownAt: now }))) return false;
  if (!container.isConnected) return false;
  container.append(reviewBlock());
  return true;
}

function reviewBlock(): HTMLElement {
  const box = document.createElement('section');
  box.className = 'cc-review';
  box.setAttribute('aria-label', t('review_title'));
  const title = document.createElement('strong');
  title.textContent = t('review_title');
  const body = document.createElement('span');
  body.textContent = t('review_body');
  const actions = document.createElement('div');
  actions.className = 'cc-review-actions';
  const leave = document.createElement('button');
  leave.type = 'button';
  leave.className = 'cc-review-leave';
  leave.textContent = t('review_leave');
  leave.onclick = () => { box.remove(); void openReviewPage(); };
  const later = document.createElement('button');
  later.type = 'button';
  later.className = 'cc-review-later';
  later.textContent = t('review_later');
  later.onclick = () => box.remove(); // the show is already recorded: the next one waits 14 days
  actions.append(leave, later);
  box.append(title, body, actions);
  return box;
}
