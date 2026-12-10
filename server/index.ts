import 'dotenv/config';
import { Pool } from 'pg';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import staticPlugin from '@fastify/static';
import { createApp } from './app.js';
import { Store } from './store.js';
const production = process.env.NODE_ENV === 'production';
const ingestKey = process.env.INGEST_KEY || 'local-ingest-key';
const dashboardToken = process.env.DASHBOARD_TOKEN || 'local-dashboard-token';
const configProblems: string[] = [];
if (production) {
  if (!process.env.DATABASE_URL?.trim()) configProblems.push('DATABASE_URL is missing or empty');
  for (const [name, value, localDefault] of [
    ['INGEST_KEY', process.env.INGEST_KEY, 'local-ingest-key'],
    ['DASHBOARD_TOKEN', process.env.DASHBOARD_TOKEN, 'local-dashboard-token'],
  ]) {
    if (!value?.trim()) configProblems.push(`${name} is missing or empty`);
    else if (value === localDefault)
      configProblems.push(`${name} still uses the local development default`);
    else if (value.trim().length < 32)
      configProblems.push(`${name} must contain at least 32 non-padding characters`);
  }
}
if (ingestKey === dashboardToken)
  configProblems.push('INGEST_KEY and DASHBOARD_TOKEN must be different');
// Describe invalid settings by name only; never log credential values.
if (configProblems.length)
  throw new Error(
    `Server configuration invalid: ${configProblems.join('; ')}. Update this Render service's Environment settings, save, and redeploy.`,
  );
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 10000,
      statement_timeout: 15000,
    })
  : undefined;
const store = new Store(pool);
const app = createApp(store, {
  ingestKey,
  dashboardToken,
  universeId: process.env.ROBLOX_UNIVERSE_ID || '0',
});
if (existsSync(resolve('dist/index.html'))) {
  await app.register(staticPlugin, { root: resolve('dist') });
  app.setNotFoundHandler((req, reply) =>
    req.url.startsWith('/api/')
      ? reply.code(404).send({ error: 'Not found' })
      : reply.sendFile('index.html'),
  );
}
let cleaning = false;
const cleanup = async () => {
  if (cleaning) return;
  cleaning = true;
  try {
    await store.cleanup();
  } catch {
    app.log.error('Retention cleanup failed; will retry next hour');
  } finally {
    cleaning = false;
  }
};
// No startup deletion; first scheduled pass is one hour after startup.
const cleanupTimer = setInterval(() => {
  void cleanup();
}, 3600000);
cleanupTimer.unref();
app.addHook('onClose', async () => {
  clearInterval(cleanupTimer);
  await pool?.end();
});
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, () => {
    void app.close();
  });
await app.listen({ port: Number(process.env.PORT || 3001), host: process.env.HOST || '127.0.0.1' });
