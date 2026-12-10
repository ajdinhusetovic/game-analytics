import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCookie, serializeCookie } from './cookies.js';

test('reads one cookie from a header with several', () => {
  assert.equal(readCookie('a=1; signal_session=ses_x%2By; b=2', 'signal_session'), 'ses_x+y');
  assert.equal(readCookie('a=1', 'signal_session'), null);
  assert.equal(readCookie(undefined, 'signal_session'), null);
});

test('login cookies are HttpOnly, SameSite and Secure in production', () => {
  const cookie = serializeCookie('signal_session', 'token', { maxAgeSeconds: 60, secure: true });
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Max-Age=60/);
});
