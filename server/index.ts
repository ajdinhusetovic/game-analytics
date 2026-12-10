import 'dotenv/config';
import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db/pool.js';
import { cleanupExpired } from './retention/cleanup.js';

const config = readConfig();
const db = createPool(config.databaseUrl);
const app = await buildApp(db, config);

// Retention cleanup runs hourly while the process is up; `npm run db:cleanup` runs it on demand.
let cleaning = false;
const timer = setInterval(async () => {
  if (cleaning) return;
  cleaning = true;
  try {
    const removed = await cleanupExpired(db);
    app.log.info({ removed }, 'Retention cleanup finished');
  } catch (error) {
    app.log.error(error, 'Retention cleanup failed; retrying next hour');
  } finally {
    cleaning = false;
  }
}, 3_600_000);
timer.unref();

app.addHook('onClose', async () => {
  clearInterval(timer);
  await db.end();
});
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ port: config.port, host: config.host });
