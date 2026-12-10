import 'dotenv/config';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';
import { migrate } from './migrations.js';
import { Store, SessionConflict } from './store.js';
import type { Batch } from '../shared/contracts.js';
// Explicit opt-in. Isolated schema only; no production session rows are touched.
const url =
  process.env.TEST_DATABASE_URL ||
  (process.env.RUN_DATABASE_TESTS === '1' ? process.env.DATABASE_URL : undefined);
test(
  'PostgreSQL migrations, durable sessions, reporting, browsing, rollback and retention',
  { skip: !url },
  async (t) => {
    const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 10000 });
    const schema = 'analytics_test_' + randomUUID().replaceAll('-', '');
    const now = new Date('2026-12-08T12:00:00Z');
    try {
      await pool.query(`CREATE SCHEMA "${schema}"`);
      await pool.query(`SET search_path TO "${schema}"`);
      // Exercise adoption of the already-installed bootstrap, including legacy timestamp handling.
      await pool.query(await readFile('db/001_initial.sql', 'utf8'));
      const legacy = randomUUID();
      await pool.query(
        "INSERT INTO sessions VALUES($1,'legacy-test','production','1','456','server',$2,$2,60,false)",
        [legacy, now],
      );
      await migrate(pool);
      await migrate(pool);
      assert.equal(
        (await pool.query('SELECT COUNT(*)::int AS n FROM schema_migrations')).rows[0].n,
        2,
      );
      const store = new Store(pool);
      const batch = (
        at: string,
        type: 'join' | 'heartbeat' | 'leave',
        elapsed: number,
        id = randomUUID(),
        player = '42',
      ): Batch => ({
        schemaVersion: 1,
        universeId: '123',
        placeId: '456',
        serverId: 'server',
        environment: 'production',
        events: [
          {
            eventId: randomUUID(),
            sessionId: id,
            playerId: player,
            type,
            occurredAt: at,
            elapsedSeconds: elapsed,
          },
        ],
      });
      await t.test('legacy records are flagged and excluded from live count', async () => {
        const result = await store.overview(
          'legacy-test',
          'production',
          '24h',
          new Date(+now + 1000),
        );
        assert.equal(result.livePlayers, 0);
        assert.equal(result.quality.legacySessions, 1);
      });
      const id = randomUUID();
      const join = batch('2026-12-08T10:00:00Z', 'join', 0, id);
      const leave = batch('2026-12-08T10:02:00Z', 'leave', 120, id);
      const heartbeat = batch('2026-12-08T10:01:00Z', 'heartbeat', 60, id);
      await t.test(
        'leave before join, duplicate retries, and late heartbeat are safe',
        async () => {
          await store.ingest(leave, now);
          await store.ingest(join, now);
          await store.ingest(heartbeat, now);
          const retry = await store.ingest(leave, new Date(+now + 60000));
          assert.equal(retry.duplicates, 1);
          const result = await store.overview('123', 'production', '24h', now);
          assert.equal(result.completedSessions, 1);
          assert.equal(result.averageSeconds, 120);
          assert.equal(result.livePlayers, 0);
          assert.equal(result.lastEventAt, '2026-12-08T10:02:00.000Z');
          assert.equal(
            Date.parse(result.sessions[0].startedAt),
            Date.parse('2026-12-08T10:00:00Z'),
          );
        },
      );
      await t.test(
        'delayed activity does not look live, while long live sessions count independently',
        async () => {
          await store.ingest(batch('2026-12-08T11:50:00Z', 'heartbeat', 600), now);
          await store.ingest(
            batch('2026-12-08T11:59:30Z', 'heartbeat', 172800, randomUUID(), '99'),
            now,
          );
          const result = await store.overview('123', 'production', '24h', now);
          assert.equal(result.livePlayers, 1);
          assert.equal(result.interruptedSessions, 1);
        },
      );
      await t.test('SQL aggregates match expected values and range boundaries', async () => {
        await store.ingest(batch('2026-12-08T11:00:00Z', 'leave', 30), now);
        await store.ingest(batch('2026-12-06T10:00:00Z', 'leave', 900), now);
        await store.ingest(batch('2026-11-28T10:00:00Z', 'leave', 1200), now);
        const day = await store.overview('123', 'production', '24h', now),
          week = await store.overview('123', 'production', '7d', now),
          month = await store.overview('123', 'production', '30d', now);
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
          day.trend.reduce((n, b) => n + b.joins, 0),
          3,
        );
        assert.equal((await store.overview('123', 'studio', '30d', now)).completedSessions, 0);
      });
      await t.test(
        'keyset pagination, searches and status filters use SQL without duplicates',
        async () => {
          const opts = { range: '30d' as const, status: 'all' as const, search: '', limit: 2 };
          const first = await store.browse('123', 'production', opts, new Date(+now + 1));
          assert.ok(first.nextCursor);
          const second = await store.browse(
            '123',
            'production',
            { ...opts, cursor: first.nextCursor! },
            new Date(+now + 2000),
          );
          assert.equal(new Set([...first.items, ...second.items].map((s) => s.sessionId)).size, 4);
          const filtered = await store.browse(
            '123',
            'production',
            { ...opts, status: 'Completed', search: id, limit: 25 },
            new Date(+now + 1),
          );
          assert.equal(filtered.items.length, 1);
          assert.equal(filtered.items[0].sessionId, id);
          await assert.rejects(
            store.browse('123', 'studio', { ...opts, cursor: first.nextCursor! }, now),
            /Invalid cursor/,
          );
        },
      );
      await t.test('identity conflicts roll back the receipt and entire transaction', async () => {
        const bad = batch('2026-12-08T10:03:00Z', 'heartbeat', 180, id, 'different');
        await assert.rejects(store.ingest(bad, now), SessionConflict);
        assert.equal(
          (
            await pool.query('SELECT count(*)::int AS n FROM event_receipts WHERE event_id=$1', [
              bad.events[0].eventId,
            ])
          ).rows[0].n,
          0,
        );
      });
      await t.test(
        'cleanup removes expired data but preserves recent sessions and first-collection metadata',
        async () => {
          await store.ingest(
            batch('2026-08-01T00:00:00Z', 'leave', 60),
            new Date('2026-08-01T00:01:00Z'),
          );
          const before = (await pool.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n;
          await store.cleanup(now);
          assert.equal(
            (await pool.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n,
            before - 1,
          );
          assert.equal(
            (
              await pool.query(
                "SELECT count(*)::int AS n FROM event_receipts WHERE received_at < $1::timestamptz-interval '2 days'",
                [now],
              )
            ).rows[0].n,
            0,
          );
        },
      );
    } finally {
      await pool.query('SET search_path TO public');
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await pool.end();
    }
  },
);
