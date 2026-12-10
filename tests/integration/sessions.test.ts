/**
 * Collection and reporting against a real PostgreSQL database: idempotent retries,
 * out-of-order delivery, SQL aggregates, pagination, rollback and retention.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import type { Database } from '../../server/db/pool.js';
import { migrate } from '../../server/db/migrate.js';
import { SessionConflict, writeBatch } from '../../server/ingest/write.js';
import { getOverview } from '../../server/reports/overview.js';
import { browseSessions } from '../../server/reports/sessions.js';
import { cleanupExpired } from '../../server/retention/cleanup.js';
import { batch } from './batches.js';
import { createTestDatabase, skipWithoutDatabase } from './database.js';

const now = new Date('2026-12-08T12:00:00Z');

describe('sessions in PostgreSQL', skipWithoutDatabase, () => {
  let db: Database;
  let drop: () => Promise<void>;
  const overview = (range: '24h' | '7d' | '30d', at = now, universeId = '123') =>
    getOverview(db, universeId, 'production', range, at);

  before(async () => {
    ({ db, drop } = await createTestDatabase({ migrated: false }));
    // Adopt a database created by the original bootstrap script, including a legacy row.
    await db.query(await readFile('db/001_initial.sql', 'utf8'));
    await db.query(
      `INSERT INTO sessions VALUES ($1, 'legacy-test', 'production', '1', '456', 'server', $2, $2, 60, false)`,
      [randomUUID(), now],
    );
    await migrate(db);
    await migrate(db);
  });
  after(() => drop());

  test('migrations apply once and are recorded', async () => {
    const { rows } = await db.query('SELECT name FROM schema_migrations ORDER BY name');
    assert.deepEqual(
      rows.map((row) => row.name),
      ['001_initial.sql', '002_reliable_sessions.sql', '003_accounts_and_games.sql'],
    );
  });

  test('legacy records are flagged and excluded from the live count', async () => {
    const result = await overview('24h', new Date(+now + 1000), 'legacy-test');
    assert.equal(result.livePlayers, 0);
    assert.equal(result.quality.legacySessions, 1);
  });

  const visit = randomUUID();
  test('leave before join, duplicate retries and a late heartbeat are safe', async () => {
    const leave = batch('2026-12-08T10:02:00Z', 'leave', 120, { sessionId: visit });
    await writeBatch(db, leave, now);
    await writeBatch(db, batch('2026-12-08T10:00:00Z', 'join', 0, { sessionId: visit }), now);
    await writeBatch(db, batch('2026-12-08T10:01:00Z', 'heartbeat', 60, { sessionId: visit }), now);
    const retry = await writeBatch(db, leave, new Date(+now + 60_000));
    assert.equal(retry.duplicates, 1);

    const result = await overview('24h');
    assert.equal(result.completedSessions, 1);
    assert.equal(result.averageSeconds, 120);
    assert.equal(result.livePlayers, 0);
    assert.equal(result.lastEventAt, '2026-12-08T10:02:00.000Z');
    assert.equal(result.sessions[0].startedAt, '2026-12-08T10:00:00.000Z');
  });

  test('a retried upload does not change when data was last received', async () => {
    const heartbeat = batch('2026-12-08T09:00:00Z', 'heartbeat', 30, { playerId: '7' });
    await writeBatch(db, heartbeat, now);
    await writeBatch(db, heartbeat, new Date(+now + 60_000));
    const { rows } = await db.query('SELECT last_received_at FROM sessions WHERE session_id = $1', [
      heartbeat.events[0].sessionId,
    ]);
    assert.equal(rows[0].last_received_at.toISOString(), now.toISOString());
  });

  test('delayed activity does not look live, while long live sessions count', async () => {
    await writeBatch(db, batch('2026-12-08T11:50:00Z', 'heartbeat', 600), now);
    // Started two days ago, outside the 24-hour window, but still playing.
    await writeBatch(
      db,
      batch('2026-12-08T11:59:30Z', 'heartbeat', 172_800, { playerId: '99' }),
      now,
    );
    const result = await overview('24h');
    assert.equal(result.livePlayers, 1);
    assert.equal(result.interruptedSessions, 2);
  });

  test('SQL aggregates match expected values and range boundaries', async () => {
    await writeBatch(db, batch('2026-12-08T11:00:00Z', 'leave', 30), now);
    await writeBatch(db, batch('2026-12-06T10:00:00Z', 'leave', 900), now);
    await writeBatch(db, batch('2026-11-28T10:00:00Z', 'leave', 1200), now);

    const [day, week, month] = await Promise.all([
      overview('24h'),
      overview('7d'),
      overview('30d'),
    ]);
    assert.equal(day.completedSessions, 2);
    assert.equal(day.averageSeconds, 75);
    assert.equal(day.medianSeconds, 75);
    assert.equal(day.shortSessionPercent, 50);
    assert.equal(week.completedSessions, 3);
    assert.equal(week.averageSeconds, 350);
    assert.equal(week.medianSeconds, 120);
    assert.equal(week.previous.averageSeconds, 1200);
    assert.equal(month.completedSessions, 4);
    assert.equal(week.quality.partial, true);
    assert.equal(
      day.trend.reduce((sum, bucket) => sum + bucket.joins, 0),
      4,
    );
    assert.equal((await getOverview(db, '123', 'studio', '30d', now)).completedSessions, 0);
  });

  test('keyset pagination, search and status filters never repeat a session', async () => {
    const options = { range: '30d' as const, status: 'all' as const, search: '', limit: 4 };
    const first = await browseSessions(db, '123', 'production', options, new Date(+now + 1));
    assert.ok(first.nextCursor);
    const second = await browseSessions(
      db,
      '123',
      'production',
      { ...options, cursor: first.nextCursor! },
      new Date(+now + 2000),
    );
    const ids = [...first.items, ...second.items].map((session) => session.sessionId);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, first.total);

    const filtered = await browseSessions(
      db,
      '123',
      'production',
      { ...options, status: 'Completed', search: visit, limit: 25 },
      new Date(+now + 1),
    );
    assert.deepEqual(
      filtered.items.map((session) => session.sessionId),
      [visit],
    );
    await assert.rejects(
      browseSessions(db, '123', 'studio', { ...options, cursor: first.nextCursor! }, now),
      /Invalid cursor/,
    );
  });

  test('an identity conflict rolls back the receipt and the whole batch', async () => {
    const conflict = batch('2026-12-08T10:03:00Z', 'heartbeat', 180, {
      sessionId: visit,
      playerId: '1000',
    });
    await assert.rejects(writeBatch(db, conflict, now), SessionConflict);
    const { rows } = await db.query(
      'SELECT count(*)::int AS n FROM event_receipts WHERE event_id = $1',
      [conflict.events[0].eventId],
    );
    assert.equal(rows[0].n, 0);
  });

  test('cleanup removes expired rows but keeps recent sessions', async () => {
    await writeBatch(
      db,
      batch('2026-08-01T00:00:00Z', 'leave', 60),
      new Date('2026-08-01T00:01:00Z'),
    );
    const count = async () => (await db.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n;
    const before = await count();
    const removed = await cleanupExpired(db, now);
    assert.equal(removed.sessions, 1);
    assert.equal(await count(), before - 1);
    const { rows } = await db.query(
      `SELECT count(*)::int AS n FROM event_receipts WHERE received_at < $1::timestamptz - interval '2 days'`,
      [now],
    );
    assert.equal(rows[0].n, 0);
  });
});
