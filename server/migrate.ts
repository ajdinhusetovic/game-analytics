import 'dotenv/config';
import { Pool } from 'pg';
import { migrate } from './migrations.js';
if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL before running migrations');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
try {
  await migrate(pool);
  console.log('Versioned schema ready');
} finally {
  await pool.end();
}
