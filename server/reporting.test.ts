import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from './store.js';
import type { Batch } from '../shared/contracts.js';
const now = new Date('2026-12-08T12:00:00Z');
function batch(
  at: string,
  type: 'join' | 'heartbeat' | 'leave',
  elapsed = 0,
  id = randomUUID(),
): Batch {
  return {
    schemaVersion: 1,
    universeId: '123',
    placeId: '456',
    serverId: 'server',
    environment: 'production',
    events: [
      {
        eventId: randomUUID(),
        sessionId: id,
        playerId: '42',
        type,
        occurredAt: at,
        elapsedSeconds: elapsed,
      },
    ],
  };
}
test('delayed heartbeat cannot revive stale activity; retries do not change receipt freshness', async () => {
  const store = new Store();
  const b = batch('2026-12-08T11:50:00Z', 'heartbeat', 600);
  await store.ingest(b, now);
  const result = await store.overview('123', 'production', '24h', now);
  assert.equal(result.livePlayers, 0);
  assert.equal(result.interruptedSessions, 1);
  assert.equal(result.lastEventAt, b.events[0].occurredAt);
  await store.ingest(b, new Date(+now + 60000));
  assert.equal(
    (await store.overview('123', 'production', '24h', now)).lastReceivedAt,
    now.toISOString(),
  );
});
test('live count includes active visits started outside selected historical window', async () => {
  const store = new Store();
  await store.ingest(batch('2026-12-08T11:59:30Z', 'heartbeat', 172800), now);
  const report = await store.overview('123', 'production', '24h', now);
  assert.equal(report.livePlayers, 1);
  assert.equal(report.sessions.length, 0);
});
test('ranges and previous periods calculate exact medians and weighted averages', async () => {
  const store = new Store();
  for (const [date, seconds] of [
    ['2026-12-08T10:00:00Z', 30],
    ['2026-12-08T11:00:00Z', 300],
    ['2026-12-06T10:00:00Z', 900],
    ['2026-11-28T10:00:00Z', 1200],
  ] as const)
    await store.ingest(batch(date, 'leave', seconds), now);
  const day = await store.overview('123', 'production', '24h', now),
    week = await store.overview('123', 'production', '7d', now),
    month = await store.overview('123', 'production', '30d', now);
  assert.equal(day.averageSeconds, 165);
  assert.equal(day.medianSeconds, 165);
  assert.equal(day.shortSessionPercent, 50);
  assert.equal(day.previous.completedSessions, 0);
  assert.equal(week.averageSeconds, 410);
  assert.equal(week.medianSeconds, 300);
  assert.equal(week.previous.averageSeconds, 1200);
  assert.equal(month.completedSessions, 4);
});
