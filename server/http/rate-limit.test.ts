import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RateLimiter } from './rate-limit.js';

test('requests over the limit are refused until the window resets', () => {
  const limiter = new RateLimiter(2, 60_000);
  assert.equal(limiter.hit('a', 0).allowed, true);
  assert.equal(limiter.hit('a', 1).allowed, true);
  const refused = limiter.hit('a', 2);
  assert.equal(refused.allowed, false);
  assert.equal(refused.retryAfterSeconds, 60);
  assert.equal(limiter.hit('b', 3).allowed, true);
  assert.equal(limiter.hit('a', 60_000).allowed, true);
});

test('the limiter never tracks more than its maximum number of keys', () => {
  const limiter = new RateLimiter(5, 60_000, 2);
  limiter.hit('a', 0);
  limiter.hit('b', 0);
  assert.equal(limiter.hit('c', 1).allowed, false);
  assert.equal(limiter.hit('c', 60_001).allowed, true);
});
