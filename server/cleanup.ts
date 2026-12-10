import 'dotenv/config';
import { Pool } from 'pg';
import { Store } from './store.js';
if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
try {
  await new Store(pool).cleanup();
  console.log('Bounded retention cleanup complete');
} finally {
  await pool.end();
}
