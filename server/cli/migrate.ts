import 'dotenv/config';
import { createPool } from '../db/pool.js';
import { migrate } from '../db/migrate.js';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before running migrations');
const db = createPool(process.env.DATABASE_URL, { max: 1, statement_timeout: 0 });
try {
  const applied = await migrate(db);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Schema is up to date');
} finally {
  await db.end();
}
