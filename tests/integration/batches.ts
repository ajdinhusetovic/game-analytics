import { randomUUID } from 'node:crypto';
import type { Batch } from '../../shared/contracts.js';

type EventType = Batch['events'][number]['type'];

/** A one-event batch, as the SDK would send it. */
export function batch(
  occurredAt: string,
  type: EventType,
  elapsedSeconds: number,
  options: { sessionId?: string; playerId?: string; universeId?: string; serverId?: string } = {},
): Batch {
  return {
    schemaVersion: 1,
    universeId: options.universeId ?? '123',
    placeId: '456',
    serverId: options.serverId ?? 'server',
    environment: 'production',
    events: [
      {
        eventId: randomUUID(),
        sessionId: options.sessionId ?? randomUUID(),
        playerId: options.playerId ?? '42',
        type,
        occurredAt,
        elapsedSeconds,
      },
    ],
  };
}
