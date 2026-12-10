import Fastify from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { envelopeSchema, eventSchema } from '../shared/contracts.js';
import { Store, SessionConflict } from './store.js';
function matches(value: unknown, secret: string) {
  if (typeof value !== 'string') return false;
  const a = Buffer.from(value),
    b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
const reportQuery = z.object({
  environment: z.enum(['production', 'studio']).default('production'),
  range: z.enum(['24h', '7d', '30d']).default('24h'),
});
const browseQuery = reportQuery.extend({
  status: z.enum(['all', 'Active', 'Completed', 'Interrupted']).default('all'),
  search: z.string().trim().max(64).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(2000).optional(),
});
export function createApp(
  store: Store,
  config: { ingestKey: string; dashboardToken: string; universeId: string },
) {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test', bodyLimit: 128 * 1024 });
  const requests = new Map<string, { count: number; until: number }>();
  app.addHook('onRequest', async (req, reply) => {
    if (req.url === '/api/health') return;
    if (requests.size >= 10000)
      for (const [key, value] of requests) if (value.until < Date.now()) requests.delete(key);
    const value = requests.get(req.ip);
    if (!value || value.until < Date.now()) {
      if (requests.size >= 10000)
        return reply.code(429).header('Retry-After', '60').send({ error: 'Too many requests' });
      requests.set(req.ip, { count: 1, until: Date.now() + 60000 });
      return;
    }
    if (++value.count > 180)
      return reply.code(429).header('Retry-After', '60').send({ error: 'Too many requests' });
  });
  app.get('/api/health', async () => ({ status: 'ok', storage: store.pool ? 'postgres' : 'demo' }));
  app.post('/api/events', async (req, reply) => {
    if (!matches(req.headers['x-api-key'], config.ingestKey))
      return reply.code(401).send({ error: 'Invalid ingestion key' });
    const envelope = envelopeSchema.safeParse(req.body);
    if (!envelope.success) return reply.code(400).send({ error: 'Invalid batch envelope' });
    if (envelope.data.universeId !== config.universeId)
      return reply.code(403).send({ error: 'Universe is not configured for this key' });
    const now = new Date();
    const valid = [];
    const rejected: { index: number; reason: string }[] = [];
    for (const [index, value] of envelope.data.events.entries()) {
      const parsed = eventSchema.safeParse(value);
      if (!parsed.success) {
        rejected.push({ index, reason: 'Invalid event schema' });
        continue;
      }
      const time = Date.parse(parsed.data.occurredAt);
      if (time > +now + 30000 || time < +now - 86400000) {
        rejected.push({ index, reason: 'Event outside accepted time window' });
        continue;
      }
      valid.push(parsed.data);
    }
    try {
      const result = valid.length
        ? await store.ingest({ ...envelope.data, events: valid }, now)
        : { inserted: 0, duplicates: 0 };
      return {
        acknowledged: true,
        accepted: valid.length,
        ...result,
        rejected,
        receivedAt: now.toISOString(),
      };
    } catch (error) {
      if (error instanceof SessionConflict)
        return reply.code(409).send({ error: 'Session identity conflict. Batch was not stored.' });
      throw error;
    }
  });
  app.get('/api/overview', async (req, reply) => {
    if (!matches(req.headers.authorization, `Bearer ${config.dashboardToken}`))
      return reply.code(401).send({ error: 'Dashboard token required' });
    const parsed = reportQuery.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid report filters' });
    return store.overview(config.universeId, parsed.data.environment, parsed.data.range);
  });
  app.get('/api/sessions', async (req, reply) => {
    if (!matches(req.headers.authorization, `Bearer ${config.dashboardToken}`))
      return reply.code(401).send({ error: 'Dashboard token required' });
    const parsed = browseQuery.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid session filters' });
    try {
      return await store.browse(config.universeId, parsed.data.environment, parsed.data);
    } catch (error) {
      if (error instanceof Error && error.message === 'Invalid cursor')
        return reply.code(400).send({ error: 'Invalid or expired pagination cursor' });
      throw error;
    }
  });
  return app;
}
