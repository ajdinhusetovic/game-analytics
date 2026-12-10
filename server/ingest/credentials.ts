import type { LegacyIngestion } from '../config.js';
import { constantTimeEquals } from '../accounts/secrets.js';
import type { Database } from '../db/pool.js';
import { findGameByIngestKey } from '../games/games.js';

/** Who an upload belongs to, and the only universe it may write to. */
export type IngestCredential = { id: string; universeId: string };

/**
 * Resolves an `x-api-key` header to a registered game. The pre-account deployment key
 * (INGEST_KEY + ROBLOX_UNIVERSE_ID) is still accepted so an installed script keeps
 * working until it is replaced with a per-game key.
 */
export async function resolveIngestKey(
  db: Database,
  key: string,
  legacy: LegacyIngestion | null,
): Promise<IngestCredential | null> {
  if (key.startsWith('sig_')) {
    const game = await findGameByIngestKey(db, key);
    return game ? { id: `game:${game.id}`, universeId: game.universeId } : null;
  }
  if (legacy && constantTimeEquals(key, legacy.ingestKey)) {
    return { id: 'legacy', universeId: legacy.universeId };
  }
  return null;
}
