import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Database } from './pool.js';
import { transaction } from './pool.js';

const MIGRATION_LOCK_ID = 98217341;
const MIGRATION_FILE = /^\d+_.*\.sql$/;

/**
 * Applies pending SQL files from `db/` in name order, inside one transaction guarded by an
 * advisory lock. Applied files are checksummed: editing one is an error, so schema changes
 * always go into a new migration.
 */
export async function migrate(db: Database, directory = resolve('db')): Promise<string[]> {
  return transaction(db, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    await client.query('ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY');

    const applied: string[] = [];
    const files = (await readdir(directory)).filter((name) => MIGRATION_FILE.test(name)).sort();
    for (const name of files) {
      const source = await readFile(resolve(directory, name), 'utf8');
      const checksum = createHash('sha256').update(source).digest('hex');
      const existing = await client.query<{ checksum: string }>(
        'SELECT checksum FROM schema_migrations WHERE name = $1',
        [name],
      );
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) {
          throw new Error(`Applied migration was changed: ${name}`);
        }
        continue;
      }
      // The original bootstrap file manages its own transaction; the runner owns it now.
      await client.query(source.replace(/^BEGIN;\s*|^COMMIT;\s*/gm, ''));
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [
        name,
        checksum,
      ]);
      applied.push(name);
    }
    return applied;
  });
}
