import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/chatgpt/api.ts';
import { loadFailure, plural } from '../src/content/messages.ts';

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

test('plural', () => {
  assert.equal(plural(1, 'chat'), '1 chat');
  assert.equal(plural(0, 'chat'), '0 chats');
  assert.equal(plural(2, 'chat'), '2 chats');
});
