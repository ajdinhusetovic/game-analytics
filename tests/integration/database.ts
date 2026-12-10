/**
 * Creates an isolated, uniquely named schema for one test file and drops it afterwards.
 * Integration tests only run with TEST_DATABASE_URL, or RUN_DATABASE_TESTS=1 to explicitly
 * allow the configured DATABASE_URL. Existing tables are never touched.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createPool, type Database } from '../../server/db/pool.js';
import { migrate } from '../../server/db/migrate.js';

export const databaseUrl =
  process.env.TEST_DATABASE_URL ||
  (process.env.RUN_DATABASE_TESTS === '1' ? process.env.DATABASE_URL : undefined);

export const skipWithoutDatabase = { skip: databaseUrl ? false : 'Set TEST_DATABASE_URL' };

export async function createTestDatabase(options: { migrated?: boolean } = {}) {
  const schema = `signal_test_${randomUUID().replaceAll('-', '')}`;
  const admin = createPool(databaseUrl!, { max: 1 });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.end();

  const db: Database = createPool(databaseUrl!, { max: 3, options: `-c search_path=${schema}` });
  if (options.migrated !== false) await migrate(db);

  return {
    db,
    async drop() {
      await db.end();
      const cleanup = createPool(databaseUrl!, { max: 1 });
      await cleanup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await cleanup.end();
    },
  };
}
