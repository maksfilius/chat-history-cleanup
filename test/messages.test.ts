import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/chatgpt/api.ts';
import { errorText, loadFailure } from '../src/content/messages.ts';

test('a rate limit says how long to wait and that nothing changed', () => {
  assert.match(loadFailure(new ApiError(429, undefined, 90_000)), /Wait about 2 min,.*Nothing was changed\./);
  assert.match(loadFailure(new ApiError(429, undefined, 1_000)), /Wait about 1 min,/);
  assert.match(loadFailure(new ApiError(429)), /Wait a few minutes,/);
});

test('a rate limit never sends the user to check their sign-in', () => {
  assert.doesNotMatch(loadFailure(new ApiError(429)), /sign/i);
});

test('an ended session asks for a reload and sign-in', () => {
  for (const status of [401, 403]) {
    assert.match(loadFailure(new ApiError(status)), /session has ended/);
  }
});

test('a network failure and other statuses are named', () => {
  assert.match(loadFailure(new ApiError(0)), /Could not reach ChatGPT/);
  assert.match(loadFailure(new ApiError(500)), /\(HTTP 500\)/);
});

test('queue failure codes read as the 0.2 sentences', () => {
  assert.equal(errorText('not_found'), 'conversation no longer exists');
  assert.equal(errorText('http:502'), 'HTTP 502');
  assert.equal(errorText('no_effect:remove'), 'remove did not take effect');
  assert.equal(errorText('unresolved:unconfirmed:500'),
    'outcome could not be established; not repeated (could not confirm (500))');
  assert.equal(errorText(undefined), 'unknown error');
});

test('a sentence saved by 0.2 is shown unchanged', () => {
  assert.equal(errorText('rate limited, gave up after retries'), 'rate limited, gave up after retries');
  assert.equal(errorText('HTTP 500'), 'HTTP 500');
});
