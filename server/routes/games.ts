import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { gameNameSchema, universeIdSchema, type Game } from '../../shared/contracts.js';
import type { Config } from '../config.js';
import type { Database } from '../db/pool.js';
import {
  createGame,
  deleteGame,
  findOwnedGame,
  listGames,
  renameGame,
  rotateIngestKey,
  UniverseTaken,
  type StoredGame,
} from '../games/games.js';
import { requireUser } from '../http/auth.js';
import { badRequest, HttpError, notFound } from '../http/errors.js';
import { getOverview } from '../reports/overview.js';
import { browseSessions, InvalidCursor } from '../reports/sessions.js';

const gameParams = z.object({ gameId: z.string().uuid('Game not found') });
const environment = z.enum(['production', 'studio']).default('production');
const range = z.enum(['24h', '7d', '30d']).default('24h');
const overviewQuery = z.object({ environment, range });
const sessionsQuery = overviewQuery.extend({
  status: z.enum(['all', 'Active', 'Completed', 'Interrupted']).default('all'),
  search: z.string().trim().max(64).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(2000).optional(),
});

export function gameRoutes(app: FastifyInstance, db: Database, config: Config) {
  const toPublic = ({ ownerId: _owner, ...game }: StoredGame): Game => ({
    ...game,
    legacyKeyActive: config.legacyIngestion?.universeId === game.universeId,
  });

  /** Loads a game owned by the signed-in user; another user's game is reported as missing. */
  async function ownedGame(request: FastifyRequest) {
    const user = requireUser(request);
    const { gameId } = gameParams.parse(request.params);
    const game = await findOwnedGame(db, user.id, gameId);
    if (!game) throw notFound('Game not found');
    return game;
  }

  app.get('/api/games', async (request) => {
    const user = requireUser(request);
    return { games: (await listGames(db, user.id)).map(toPublic) };
  });

  app.post('/api/games', async (request, reply) => {
    const user = requireUser(request);
    const body = z
      .object({ name: gameNameSchema, universeId: universeIdSchema })
      .parse(request.body);
    try {
      const created = await createGame(db, user.id, body);
      return reply.code(201).send({ game: toPublic(created.game), ingestKey: created.ingestKey });
    } catch (error) {
      if (error instanceof UniverseTaken) throw new HttpError(409, error.message);
      throw error;
    }
  });

  app.patch('/api/games/:gameId', async (request) => {
    const game = await ownedGame(request);
    const { name } = z.object({ name: gameNameSchema }).parse(request.body);
    return { game: toPublic(await renameGame(db, game.id, name)) };
  });

  app.post('/api/games/:gameId/key', async (request) => {
    const game = await ownedGame(request);
    const rotated = await rotateIngestKey(db, game.id);
    return { game: toPublic(rotated.game), ingestKey: rotated.ingestKey };
  });

  app.delete('/api/games/:gameId', async (request, reply) => {
    const game = await ownedGame(request);
    const { confirmName } = z.object({ confirmName: z.string() }).parse(request.body ?? {});
    if (confirmName !== game.name) throw badRequest('Type the game name exactly to confirm.');
    await deleteGame(db, game);
    return reply.code(204).send();
  });

  app.get('/api/games/:gameId/overview', async (request) => {
    const game = await ownedGame(request);
    const query = overviewQuery.parse(request.query);
    return getOverview(db, game.universeId, query.environment, query.range);
  });

  app.get('/api/games/:gameId/sessions', async (request) => {
    const game = await ownedGame(request);
    const { environment: env, ...options } = sessionsQuery.parse(request.query);
    try {
      return await browseSessions(db, game.universeId, env, options);
    } catch (error) {
      if (error instanceof InvalidCursor) throw badRequest('Invalid or expired pagination cursor');
      throw error;
    }
  });
}
