import 'dotenv/config';
import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';
if(!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before running migrations');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
try { await pool.query(await readFile(new URL('../db/001_initial.sql',import.meta.url),'utf8')); console.log('Schema ready'); }
finally { await pool.end(); }
