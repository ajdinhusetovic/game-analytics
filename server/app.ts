import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import staticFiles from '@fastify/static';
import Fastify from 'fastify';
import type { Config } from './config.js';
import type { Database } from './db/pool.js';
import { registerAuthentication } from './http/auth.js';
import { HttpError, registerErrorHandler } from './http/errors.js';
import { RateLimiter } from './http/rate-limit.js';
import { authRoutes } from './routes/auth.js';
import { gameRoutes } from './routes/games.js';
import { healthRoutes } from './routes/health.js';
import { ingestRoutes } from './routes/ingest.js';
import { inviteRoutes } from './routes/invites.js';

/** Dashboard API requests per IP address per minute. Ingestion has its own limits. */
const DASHBOARD_REQUESTS_PER_MINUTE = 300;

export async function buildApp(db: Database, config: Config) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
    bodyLimit: 128 * 1024,
    trustProxy: config.trustProxy,
  });
  registerErrorHandler(app);

  const dashboardLimiter = new RateLimiter(DASHBOARD_REQUESTS_PER_MINUTE, 60_000);
  app.addHook('onRequest', async (request, reply) => {
    const { url } = request;
    if (!url.startsWith('/api/') || url === '/api/health' || url.startsWith('/api/events')) return;
    const check = dashboardLimiter.hit(request.ip);
    if (!check.allowed) {
      reply.header('retry-after', String(check.retryAfterSeconds));
      throw new HttpError(429, 'Too many requests');
    }
  });

  registerAuthentication(app, db);
  healthRoutes(app);
  ingestRoutes(app, db, config);
  authRoutes(app, db, config);
  gameRoutes(app, db, config);
  inviteRoutes(app, db);

  // In production the same service serves the built dashboard.
  const dashboard = resolve('dist');
  if (existsSync(resolve(dashboard, 'index.html'))) {
    await app.register(staticFiles, { root: dashboard });
    app.setNotFoundHandler((request, reply) =>
      request.url.startsWith('/api/')
        ? reply.code(404).send({ error: 'Not found' })
        : reply.sendFile('index.html'),
    );
  } else {
    app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'Not found' }));
  }

  return app;
}
