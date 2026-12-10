import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from './config.js';

const long = 'x'.repeat(32);

test('requires a database URL', () => {
  assert.throws(() => readConfig({}), /DATABASE_URL is missing/);
});

test('legacy ingestion needs both the key and the universe ID', () => {
  assert.equal(
    readConfig({ DATABASE_URL: 'postgres://db', INGEST_KEY: long }).legacyIngestion,
    null,
  );
  assert.deepEqual(
    readConfig({ DATABASE_URL: 'postgres://db', INGEST_KEY: long, ROBLOX_UNIVERSE_ID: '1' })
      .legacyIngestion,
    { ingestKey: long, universeId: '1' },
  );
});

test('production rejects short secrets without printing them', () => {
  const error = (() => {
    try {
      readConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://db', SETUP_CODE: 'short' });
    } catch (caught) {
      return caught as Error;
    }
  })();
  assert.match(error!.message, /SETUP_CODE must contain at least 32 characters/);
  assert.ok(!error!.message.split(/\W+/).includes('short'));
});
