process.env.NODE_ENV = 'test';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from './store.js';
import { createApp } from './app.js';
import type { Batch } from '../shared/contracts.js';
const batch = (): Batch => ({
  schemaVersion: 1,
  universeId: '123',
  placeId: '456',
  serverId: 'test',
  environment: 'production',
  events: [
    {
      eventId: randomUUID(),
      sessionId: randomUUID(),
      playerId: '42',
      type: 'join',
      occurredAt: new Date().toISOString(),
      elapsedSeconds: 0,
    },
  ],
});
test('retries and out-of-order events preserve completed duration', async () => {
  const store = new Store();
  const b = batch();
  const started = Date.now() - 121000;
  b.events[0].occurredAt = new Date(started).toISOString();
  await store.ingest(b);
  const leave = {
    ...b,
    events: [
      {
        ...b.events[0],
        eventId: randomUUID(),
        type: 'leave' as const,
        occurredAt: new Date(started + 120000).toISOString(),
        elapsedSeconds: 120,
      },
    ],
  };
  await store.ingest(leave);
  await store.ingest(leave);
  await store.ingest({
    ...b,
    events: [
      {
        ...b.events[0],
        eventId: randomUUID(),
        type: 'heartbeat',
        occurredAt: new Date(started + 30000).toISOString(),
        elapsedSeconds: 30,
      },
    ],
  });
  const result = await store.overview('123', 'production', '24h', new Date(started + 121000));
  assert.equal(result.completedSessions, 1);
  assert.equal(result.averageSeconds, 120);
  assert.equal(result.livePlayers, 0);
  assert.equal((await store.overview('123', 'studio')).sessions.length, 0);
});
test('stale visits are interrupted and excluded from completed averages', async () => {
  const store = new Store();
  const b = batch();
  await store.ingest(b);
  for (const session of store.memory.values())
    session.lastSeenAt = new Date(Date.now() - 180000).toISOString();
  const result = await store.overview('123', 'production', '24h', new Date(Date.now() + 1000));
  assert.equal(result.livePlayers, 0);
  assert.equal(result.averageSeconds, null);
  assert.equal(result.sessions[0].status, 'Interrupted');
});
test('API enforces credentials, project scope and schema before accepting data', async () => {
  const store = new Store();
  const app = createApp(store, {
    ingestKey: 'secret',
    dashboardToken: 'dashboard',
    universeId: '123',
  });
  try {
    const b = batch();
    assert.equal(
      (await app.inject({ method: 'POST', url: '/api/events', payload: b })).statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: 'GET',
          url: '/api/overview',
          headers: { authorization: 'Bearer secret' },
        })
      ).statusCode,
      401,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/events',
          headers: { 'x-api-key': 'secret' },
          payload: { ...b, universeId: '999' },
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/events',
          headers: { 'x-api-key': 'secret' },
          payload: { ...b, events: [] },
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/events',
          headers: { 'x-api-key': 'secret' },
          payload: b,
        })
      ).statusCode,
      200,
    );
    const response = await app.inject({
      url: '/api/overview',
      headers: { authorization: 'Bearer dashboard' },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().livePlayers, 1);
  } finally {
    await app.close();
  }
});

test('partial rejection acknowledges valid events so invalid ones cannot poison the SDK queue', async () => {
  const store = new Store();
  const app = createApp(store, {
    ingestKey: 'secret',
    dashboardToken: 'dashboard',
    universeId: '123',
  });
  try {
    const b = batch();
    const response = await app.inject({
      method: 'POST',
      url: '/api/events',
      headers: { 'x-api-key': 'secret' },
      payload: {
        ...b,
        events: [
          b.events[0],
          { bad: true },
          { ...b.events[0], eventId: randomUUID(), occurredAt: '2020-01-01T00:00:00.000Z' },
        ],
      },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().acknowledged, true);
    assert.equal(response.json().accepted, 1);
    assert.equal(response.json().rejected.length, 2);
    const retry = await app.inject({
      method: 'POST',
      url: '/api/events',
      headers: { 'x-api-key': 'secret' },
      payload: b,
    });
    assert.equal(retry.json().duplicates, 1);
    assert.equal(
      (
        await app.inject({
          url: '/api/sessions?range=99d',
          headers: { authorization: 'Bearer dashboard' },
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await app.inject({
          url: '/api/sessions?cursor=bad',
          headers: { authorization: 'Bearer dashboard' },
        })
      ).statusCode,
      400,
    );
  } finally {
    await app.close();
  }
});
