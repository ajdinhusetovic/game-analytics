import 'dotenv/config';
import { createPool } from '../db/pool.js';
import { cleanupExpired } from '../retention/cleanup.js';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before running cleanup');
const db = createPool(process.env.DATABASE_URL, { max: 1 });
try {
  console.log('Removed expired rows:', await cleanupExpired(db));
} finally {
  await db.end();
}
