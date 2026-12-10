import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partitionEvents } from './validate.js';

const now = new Date('2026-12-08T12:00:00Z');
const event = (overrides: object = {}) => ({
  eventId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  playerId: '42',
  type: 'heartbeat',
  occurredAt: '2026-12-08T11:59:00Z',
  elapsedSeconds: 30,
  ...overrides,
});

test('invalid events are rejected individually with their batch index', () => {
  const { valid, rejected } = partitionEvents(
    [
      event(),
      { bad: true },
      event({ occurredAt: '2026-12-01T00:00:00Z' }),
      event({ occurredAt: '2026-12-08T12:05:00Z' }),
      event({ type: 'join', elapsedSeconds: 5 }),
    ],
    now,
  );
  assert.equal(valid.length, 1);
  assert.deepEqual(
    rejected.map((r) => r.index),
    [1, 2, 3, 4],
  );
  assert.equal(rejected[1].reason, 'Event outside accepted time window');
});
