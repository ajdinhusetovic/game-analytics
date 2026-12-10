import type { FastifyInstance } from 'fastify';
import { envelopeSchema } from '../../shared/contracts.js';
import type { Config } from '../config.js';
import type { Database } from '../db/pool.js';
import { HttpError } from '../http/errors.js';
import { RateLimiter } from '../http/rate-limit.js';
import { resolveIngestKey } from '../ingest/credentials.js';
import { partitionEvents } from '../ingest/validate.js';
import { SessionConflict, writeBatch } from '../ingest/write.js';

/**
 * Many Roblox servers share outgoing IP addresses, so uploads are limited per game server
 * and per game rather than per IP. A healthy server sends a few requests per minute.
 */
const PER_SERVER_PER_MINUTE = 120;
const PER_GAME_PER_MINUTE = 6_000;

export function ingestRoutes(app: FastifyInstance, db: Database, config: Config) {
  const perServer = new RateLimiter(PER_SERVER_PER_MINUTE, 60_000);
  const perGame = new RateLimiter(PER_GAME_PER_MINUTE, 60_000);

  app.post('/api/events', async (request, reply) => {
    const key = request.headers['x-api-key'];
    if (typeof key !== 'string' || !key) throw new HttpError(401, 'Invalid ingestion key');

    const envelope = envelopeSchema.safeParse(request.body);
    if (!envelope.success) throw new HttpError(400, 'Invalid batch envelope');
    const batch = envelope.data;

    const credential = await resolveIngestKey(db, key, config.legacyIngestion);
    if (!credential) throw new HttpError(401, 'Invalid ingestion key');
    if (credential.universeId !== batch.universeId) {
      throw new HttpError(403, 'This ingestion key belongs to a different universe');
    }

    for (const check of [
      perGame.hit(credential.id),
      perServer.hit(`${credential.id}:${batch.serverId}`),
    ]) {
      if (!check.allowed) {
        reply.header('retry-after', String(check.retryAfterSeconds));
        throw new HttpError(429, 'Too many requests');
      }
    }

    const now = new Date();
    const { valid, rejected } = partitionEvents(batch.events, now);
    try {
      const result = valid.length
        ? await writeBatch(db, { ...batch, events: valid }, now)
        : { inserted: 0, duplicates: 0 };
      // The SDK removes acknowledged events from its queue, including rejected ones.
      return {
        acknowledged: true,
        accepted: valid.length,
        ...result,
        rejected,
        receivedAt: now.toISOString(),
      };
    } catch (error) {
      if (error instanceof SessionConflict) {
        throw new HttpError(409, 'Session identity conflict. Batch was not stored.');
      }
      throw error;
    }
  });
}
