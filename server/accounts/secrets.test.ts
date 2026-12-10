import assert from 'node:assert/strict';
import { test } from 'node:test';
import { constantTimeEquals, hashPassword, randomSecret, verifyPassword } from './secrets.js';

test('passwords verify only against their own salted hash', async () => {
  const hash = await hashPassword('correct horse battery');
  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.notEqual(hash, await hashPassword('correct horse battery'));
  assert.equal(await verifyPassword('correct horse battery', hash), true);
  assert.equal(await verifyPassword('wrong password', hash), false);
  assert.equal(await verifyPassword('anything', 'not-a-hash'), false);
});

test('secrets are prefixed, URL-safe and unique', () => {
  const key = randomSecret('sig');
  assert.match(key, /^sig_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(key, randomSecret('sig'));
  assert.equal(constantTimeEquals(key, key), true);
  assert.equal(constantTimeEquals(undefined, key), false);
});
