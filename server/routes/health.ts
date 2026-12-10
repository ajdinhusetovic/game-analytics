import type { FastifyInstance } from 'fastify';

/** Process liveness only. It does not probe the database. */
export function healthRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => ({ status: 'ok' }));
}
