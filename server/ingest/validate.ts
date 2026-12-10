import { eventSchema, type GameEvent } from '../../shared/contracts.js';

/** Events older than this are rejected; it bounds how long retry receipts must be kept. */
export const MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000;
/** Tolerates small clock differences between Roblox servers and this API. */
export const MAX_CLOCK_SKEW_MS = 30_000;

export type Rejection = { index: number; reason: string };

/**
 * Validates each event independently. Valid events are stored and acknowledged, so one
 * malformed event cannot block the SDK's retry queue.
 */
export function partitionEvents(events: unknown[], now: Date) {
  const valid: GameEvent[] = [];
  const rejected: Rejection[] = [];

  events.forEach((value, index) => {
    const parsed = eventSchema.safeParse(value);
    if (!parsed.success) {
      rejected.push({ index, reason: 'Invalid event schema' });
      return;
    }
    const occurredAt = Date.parse(parsed.data.occurredAt);
    if (occurredAt > +now + MAX_CLOCK_SKEW_MS || occurredAt < +now - MAX_EVENT_AGE_MS) {
      rejected.push({ index, reason: 'Event outside accepted time window' });
      return;
    }
    valid.push(parsed.data);
  });

  return { valid, rejected };
}
