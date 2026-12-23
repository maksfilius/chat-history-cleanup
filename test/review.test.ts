import assert from 'node:assert/strict';
import test from 'node:test';
import { fromLegacyFeedback, parseReviewState, REVIEW_INTERVAL_MS, reviewDue, shouldAskForReview } from '../src/review/reviewRequest.ts';
import { popupState } from '../src/popup/decide.ts';

const day = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 21);

test('asks after the first finished operation of a new or existing install', () => {
  assert.equal(shouldAskForReview(parseReviewState(undefined), now), true);
});

test('the v0.3.0 record: an answered old prompt counts as one show, so one more at most', () => {
  const answered = fromLegacyFeedback({ successes: 3, dismissed: true });
  assert.deepEqual(answered, { shows: 1, visited: false });
  assert.equal(shouldAskForReview(answered, now), true);
  assert.equal(shouldAskForReview({ ...answered, shows: 2, lastShownAt: now }, now + 100 * day), false);
  assert.deepEqual(fromLegacyFeedback({ successes: 1, dismissed: false }), { shows: 0, visited: false });
});

test('toolbar popup: opens the panel when reachable, else reload on ChatGPT, else offer ChatGPT', () => {
  assert.equal(popupState('https://chatgpt.com/c/1', true), 'opened');
  assert.equal(popupState('https://chatgpt.com/', false), 'reload');
  assert.equal(popupState(undefined, false), 'open_chatgpt');
  assert.equal(popupState('https://chatgpt.com.evil.test/', false), 'open_chatgpt');
});

test('after "Maybe later" (or ignoring it), asks again only after 14 days', () => {
  const shown = parseReviewState({ shows: 1, lastShownAt: now });
  assert.equal(shouldAskForReview(shown, now + 13 * day), false);
  assert.equal(shouldAskForReview(shown, now + REVIEW_INTERVAL_MS), true);
});

test('at most two automatic requests per install', () => {
  assert.equal(shouldAskForReview(parseReviewState({ shows: 2, lastShownAt: now - 100 * day }), now), false);
});

test('never again once the review page was opened', () => {
  assert.equal(shouldAskForReview(parseReviewState({ shows: 1, lastShownAt: now - 100 * day, visited: true }), now), false);
  assert.equal(shouldAskForReview(parseReviewState({ visited: true }), now), false);
});

test('a damaged record is read safely', () => {
  assert.deepEqual(parseReviewState({ shows: -1, lastShownAt: 'x', visited: 'yes' }), { shows: 0, visited: false });
  assert.deepEqual(parseReviewState('nonsense'), { shows: 0, visited: false });
});

test('asks only after a finished operation that did something, partial success included', () => {
  assert.equal(reviewDue(5, 0), true, 'all done');
  assert.equal(reviewDue(3, 0), true, 'partial success: 3 done, the rest failed');
  assert.equal(reviewDue(0, 0), false, 'every chat failed');
  assert.equal(reviewDue(2, 3), false, 'stopped or interrupted: chats still pending');
});
