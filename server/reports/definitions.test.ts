import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Session } from '../../shared/contracts.js';
import { calculateMetrics, dataQuality, rangeBounds, sessionStatus } from './definitions.js';

const now = new Date('2026-12-08T12:00:00Z');

function session(overrides: Partial<Session>): Session {
  return {
    sessionId: crypto.randomUUID(),
    playerId: '42',
    universeId: '123',
    placeId: '456',
    serverId: 'server',
    environment: 'production',
    startedAt: '2026-12-08T11:00:00Z',
    lastSeenAt: '2026-12-08T11:59:30Z',
    elapsedSeconds: 0,
    ended: false,
    ...overrides,
  };
}

test('a visit is active only while its gameplay events are recent', () => {
  assert.equal(sessionStatus(session({}), now), 'Active');
  assert.equal(sessionStatus(session({ lastSeenAt: '2026-12-08T11:57:00Z' }), now), 'Interrupted');
  assert.equal(sessionStatus(session({ ended: true }), now), 'Completed');
  assert.equal(sessionStatus(session({ legacy: true }), now), 'Interrupted');
});

test('duration metrics use completed visits only, with an exact median', () => {
  const metrics = calculateMetrics(
    [
      session({ ended: true, elapsedSeconds: 30 }),
      session({ ended: true, elapsedSeconds: 300 }),
      session({ ended: true, elapsedSeconds: 900 }),
      session({ ended: true, elapsedSeconds: 1200 }),
      session({ elapsedSeconds: 5000 }),
    ],
    now,
  );
  assert.equal(metrics.completedSessions, 4);
  assert.equal(metrics.averageSeconds, 607.5);
  assert.equal(metrics.medianSeconds, 600);
  assert.equal(metrics.shortSessionPercent, 25);
  assert.equal(metrics.activeSessions, 1);
});

test('empty duration metrics are null, not zero', () => {
  const metrics = calculateMetrics([], now);
  assert.equal(metrics.averageSeconds, null);
  assert.equal(metrics.medianSeconds, null);
  assert.equal(metrics.shortSessionPercent, null);
});

test('ranges compare against the adjacent previous window', () => {
  const week = rangeBounds('7d', now);
  assert.equal(week.from.toISOString(), '2026-12-01T12:00:00.000Z');
  assert.equal(week.previousFrom.toISOString(), '2026-11-24T12:00:00.000Z');
});

test('reports are marked partial when collection started inside the comparison window', () => {
  const { previousFrom } = rangeBounds('7d', now);
  assert.equal(dataQuality('2026-12-07T00:00:00Z', 0, previousFrom, now).partial, true);
  assert.equal(dataQuality('2026-10-01T00:00:00Z', 0, previousFrom, now).partial, false);
  assert.equal(dataQuality(null, 0, previousFrom, now).partial, true);
});
