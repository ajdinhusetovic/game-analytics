import type { Game } from '../../shared/contracts.js';
import { randomSecret, sha256 } from '../accounts/secrets.js';
import { transaction, type Database } from '../db/pool.js';

export class UniverseTaken extends Error {
  constructor() {
    super('This universe is already registered.');
  }
}

type GameRow = {
  id: string;
  owner_id: string;
  name: string;
  universe_id: string;
  ingest_key_prefix: string;
  ingest_key_created_at: Date;
  created_at: Date;
};

const GAME_COLUMNS =
  'id, owner_id, name, universe_id, ingest_key_prefix, ingest_key_created_at, created_at';

export type StoredGame = Omit<Game, 'legacyKeyActive'> & { ownerId: string };

const toGame = (row: GameRow): StoredGame => ({
  id: row.id,
  ownerId: row.owner_id,
  name: row.name,
  universeId: row.universe_id,
  keyPrefix: row.ingest_key_prefix,
  keyCreatedAt: row.ingest_key_created_at.toISOString(),
  createdAt: row.created_at.toISOString(),
});

/** Ingestion keys look like `sig_…`. Only the hash and a short display prefix are stored. */
function newIngestKey() {
  const key = randomSecret('sig');
  return { key, hash: sha256(key), prefix: key.slice(0, 8) };
}

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505';

export async function createGame(
  db: Database,
  ownerId: string,
  input: { name: string; universeId: string },
): Promise<{ game: StoredGame; ingestKey: string }> {
  const { key, hash, prefix } = newIngestKey();
  try {
    const result = await db.query<GameRow>(
      `INSERT INTO games (owner_id, name, universe_id, ingest_key_hash, ingest_key_prefix)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${GAME_COLUMNS}`,
      [ownerId, input.name, input.universeId, hash, prefix],
    );
    return { game: toGame(result.rows[0]), ingestKey: key };
  } catch (error) {
    if (isUniqueViolation(error)) throw new UniverseTaken();
    throw error;
  }
}

export async function listGames(db: Database, ownerId: string): Promise<StoredGame[]> {
  const result = await db.query<GameRow>(
    `SELECT ${GAME_COLUMNS} FROM games WHERE owner_id = $1 ORDER BY created_at`,
    [ownerId],
  );
  return result.rows.map(toGame);
}

/** Returns the game only if it belongs to `ownerId`, so other users' games read as missing. */
export async function findOwnedGame(
  db: Database,
  ownerId: string,
  gameId: string,
): Promise<StoredGame | null> {
  const result = await db.query<GameRow>(
    `SELECT ${GAME_COLUMNS} FROM games WHERE id = $1 AND owner_id = $2`,
    [gameId, ownerId],
  );
  return result.rows[0] ? toGame(result.rows[0]) : null;
}

export async function findGameByIngestKey(db: Database, key: string): Promise<StoredGame | null> {
  const result = await db.query<GameRow>(
    `SELECT ${GAME_COLUMNS} FROM games WHERE ingest_key_hash = $1`,
    [sha256(key)],
  );
  return result.rows[0] ? toGame(result.rows[0]) : null;
}

export async function renameGame(db: Database, gameId: string, name: string) {
  const result = await db.query<GameRow>(
    `UPDATE games SET name = $2 WHERE id = $1 RETURNING ${GAME_COLUMNS}`,
    [gameId, name],
  );
  return toGame(result.rows[0]);
}

/** Replaces the ingestion key. Scripts using the old key stop uploading immediately. */
export async function rotateIngestKey(
  db: Database,
  gameId: string,
  now = new Date(),
): Promise<{ game: StoredGame; ingestKey: string }> {
  const { key, hash, prefix } = newIngestKey();
  const result = await db.query<GameRow>(
    `UPDATE games
     SET ingest_key_hash = $2, ingest_key_prefix = $3, ingest_key_created_at = $4
     WHERE id = $1
     RETURNING ${GAME_COLUMNS}`,
    [gameId, hash, prefix, now],
  );
  return { game: toGame(result.rows[0]), ingestKey: key };
}

/** Removes the registration and every row collected for its universe. */
export async function deleteGame(db: Database, game: StoredGame) {
  await transaction(db, async (client) => {
    for (const table of ['sessions', 'event_receipts', 'collection_metadata']) {
      await client.query(`DELETE FROM ${table} WHERE universe_id = $1`, [game.universeId]);
    }
    await client.query('DELETE FROM games WHERE id = $1', [game.id]);
  });
}
