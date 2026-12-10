/**
 * The HTTP API end to end: first-account setup, invites, game registration, scoped
 * ingestion keys, report access between users, key rotation and deletion.
 */
process.env.NODE_ENV = 'test';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import type { Game } from '../../shared/contracts.js';
import { buildApp } from '../../server/app.js';
import type { Config } from '../../server/config.js';
import { batch } from './batches.js';
import { createTestDatabase, skipWithoutDatabase } from './database.js';

const SETUP_CODE = 'setup-code-for-tests';
const LEGACY_KEY = 'legacy-key-for-tests';

const config: Config = {
  production: false,
  host: '127.0.0.1',
  port: 0,
  databaseUrl: '',
  setupCode: SETUP_CODE,
  trustProxy: false,
  legacyIngestion: { ingestKey: LEGACY_KEY, universeId: '555' },
};

describe('HTTP API', skipWithoutDatabase, () => {
  let app: FastifyInstance;
  let drop: () => Promise<void>;

  before(async () => {
    const database = await createTestDatabase();
    drop = database.drop;
    app = await buildApp(database.db, config);
  });
  after(async () => {
    await app.close();
    await drop();
  });

  /** Sends a request with an optional login cookie and returns status, JSON and cookie. */
  async function call(
    method: string,
    url: string,
    options: { body?: unknown; cookie?: string; key?: string } = {},
  ) {
    const response = await app.inject({
      method: method as 'GET',
      url,
      payload: options.body as object,
      headers: {
        ...(options.cookie ? { cookie: options.cookie } : {}),
        ...(options.key ? { 'x-api-key': options.key } : {}),
      },
    });
    const setCookie = response.headers['set-cookie'];
    return {
      status: response.statusCode,
      json: response.body ? response.json() : null,
      cookie: typeof setCookie === 'string' ? setCookie.split(';')[0] : undefined,
    };
  }

  const recent = () => new Date(Date.now() - 5_000).toISOString();
  let owner = '';
  let friend = '';
  let game: Game;
  let ingestKey = '';

  test('the first account needs the setup code and becomes the owner', async () => {
    assert.deepEqual((await call('GET', '/api/auth/setup-status')).json, {
      needsSetup: true,
      setupAvailable: true,
    });
    const wrong = await call('POST', '/api/auth/register', {
      body: { username: 'ajdin', password: 'a long password', code: 'nope' },
    });
    assert.equal(wrong.status, 400);

    const created = await call('POST', '/api/auth/register', {
      body: { username: 'Ajdin', password: 'a long password', code: SETUP_CODE },
    });
    assert.equal(created.status, 201);
    assert.deepEqual(
      { username: created.json.user.username, isOwner: created.json.user.isOwner },
      { username: 'ajdin', isOwner: true },
    );
    owner = created.cookie!;
    assert.equal(
      (await call('GET', '/api/auth/me', { cookie: owner })).json.user.username,
      'ajdin',
    );
  });

  test('later accounts need a single-use invite from the owner', async () => {
    const noInvite = await call('POST', '/api/auth/register', {
      body: { username: 'friend', password: 'another long password', code: SETUP_CODE },
    });
    assert.equal(noInvite.status, 400);

    const invite = await call('POST', '/api/invites', { cookie: owner });
    assert.equal(invite.status, 201);
    assert.match(invite.json.code, /^inv_/);

    const joined = await call('POST', '/api/auth/register', {
      body: { username: 'friend', password: 'another long password', code: invite.json.code },
    });
    assert.equal(joined.status, 201);
    assert.equal(joined.json.user.isOwner, false);
    friend = joined.cookie!;

    const reused = await call('POST', '/api/auth/register', {
      body: { username: 'someone', password: 'another long password', code: invite.json.code },
    });
    assert.equal(reused.status, 400);
    assert.equal((await call('POST', '/api/invites', { cookie: friend })).status, 403);
    const list = await call('GET', '/api/invites', { cookie: owner });
    assert.equal(list.json.invites[0].usedBy, 'friend');
  });

  test('login, logout and wrong passwords', async () => {
    const wrong = await call('POST', '/api/auth/login', {
      body: { username: 'friend', password: 'not the password' },
    });
    assert.equal(wrong.status, 401);
    const login = await call('POST', '/api/auth/login', {
      body: { username: 'FRIEND', password: 'another long password' },
    });
    assert.equal(login.status, 200);
    assert.equal((await call('POST', '/api/auth/logout', { cookie: login.cookie })).status, 204);
    assert.equal((await call('GET', '/api/auth/me', { cookie: login.cookie })).json.user, null);
    assert.equal((await call('GET', '/api/games')).status, 401);
  });

  test('registering a game returns its ingestion key once', async () => {
    const created = await call('POST', '/api/games', {
      cookie: owner,
      body: { name: 'Obby Rush', universeId: '123' },
    });
    assert.equal(created.status, 201);
    game = created.json.game;
    ingestKey = created.json.ingestKey;
    assert.match(ingestKey, /^sig_/);
    assert.equal(game.keyPrefix, ingestKey.slice(0, 8));

    const listed = await call('GET', '/api/games', { cookie: owner });
    assert.equal(listed.json.games.length, 1);
    assert.equal(JSON.stringify(listed.json).includes(ingestKey), false);

    const duplicate = await call('POST', '/api/games', {
      cookie: friend,
      body: { name: 'Copy', universeId: '123' },
    });
    assert.equal(duplicate.status, 409);
    const placeId = await call('POST', '/api/games', {
      cookie: friend,
      body: { name: 'Bad', universeId: 'not-a-number' },
    });
    assert.equal(placeId.status, 400);
  });

  test('a game key can only upload to its own universe', async () => {
    const accepted = await call('POST', '/api/events', {
      key: ingestKey,
      body: batch(recent(), 'join', 0),
    });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.json.inserted, 1);

    const otherUniverse = await call('POST', '/api/events', {
      key: ingestKey,
      body: batch(recent(), 'join', 0, { universeId: '999' }),
    });
    assert.equal(otherUniverse.status, 403);
    const unknown = await call('POST', '/api/events', {
      key: 'sig_unknown',
      body: batch(recent(), 'join', 0),
    });
    assert.equal(unknown.status, 401);
    assert.equal(
      (await call('POST', '/api/events', { body: batch(recent(), 'join', 0) })).status,
      401,
    );
  });

  test('partial rejections acknowledge valid events so the SDK queue cannot stall', async () => {
    const valid = batch(recent(), 'join', 0);
    const response = await call('POST', '/api/events', {
      key: ingestKey,
      body: {
        ...valid,
        events: [
          valid.events[0],
          { bad: true },
          { ...valid.events[0], occurredAt: '2020-01-01T00:00:00Z' },
        ],
      },
    });
    assert.equal(response.json.acknowledged, true);
    assert.equal(response.json.accepted, 1);
    assert.equal(response.json.rejected.length, 2);
    const retry = await call('POST', '/api/events', { key: ingestKey, body: valid });
    assert.equal(retry.json.duplicates, 1);
  });

  test('the pre-account INGEST_KEY still works for its configured universe', async () => {
    const legacy = await call('POST', '/api/events', {
      key: LEGACY_KEY,
      body: batch(recent(), 'join', 0, { universeId: '555' }),
    });
    assert.equal(legacy.status, 200);
    const wrongUniverse = await call('POST', '/api/events', {
      key: LEGACY_KEY,
      body: batch(recent(), 'join', 0),
    });
    assert.equal(wrongUniverse.status, 403);
  });

  test('reports are only visible to the game owner', async () => {
    const report = await call('GET', `/api/games/${game.id}/overview`, { cookie: owner });
    assert.equal(report.status, 200);
    assert.equal(report.json.livePlayers, 1);
    const sessions = await call('GET', `/api/games/${game.id}/sessions?range=24h`, {
      cookie: owner,
    });
    assert.equal(sessions.json.total, 2);

    assert.equal(
      (await call('GET', `/api/games/${game.id}/overview`, { cookie: friend })).status,
      404,
    );
    assert.equal((await call('GET', `/api/games/${game.id}/overview`)).status, 401);
    assert.equal(
      (await call('GET', `/api/games/not-a-uuid/overview`, { cookie: owner })).status,
      400,
    );
    assert.equal(
      (await call('GET', `/api/games/${game.id}/sessions?range=99d`, { cookie: owner })).status,
      400,
    );
    assert.equal(
      (await call('GET', `/api/games/${game.id}/sessions?cursor=bad`, { cookie: owner })).status,
      400,
    );
  });

  test('rotating the key disables the old one', async () => {
    const rotated = await call('POST', `/api/games/${game.id}/key`, { cookie: owner });
    assert.notEqual(rotated.json.ingestKey, ingestKey);
    const old = await call('POST', '/api/events', {
      key: ingestKey,
      body: batch(recent(), 'join', 0),
    });
    assert.equal(old.status, 401);
    ingestKey = rotated.json.ingestKey;
    const fresh = await call('POST', '/api/events', {
      key: ingestKey,
      body: batch(recent(), 'join', 0),
    });
    assert.equal(fresh.status, 200);
  });

  test('uploads are rate limited per game server', async () => {
    let status = 200;
    for (let i = 0; i < 121 && status === 200; i++) {
      status = (
        await call('POST', '/api/events', {
          key: ingestKey,
          body: batch(recent(), 'heartbeat', 30, { serverId: 'busy-server' }),
        })
      ).status;
    }
    assert.equal(status, 429);
    const otherServer = await call('POST', '/api/events', {
      key: ingestKey,
      body: batch(recent(), 'heartbeat', 30, { serverId: 'quiet-server' }),
    });
    assert.equal(otherServer.status, 200);
  });

  test('renaming and deleting a game', async () => {
    const renamed = await call('PATCH', `/api/games/${game.id}`, {
      cookie: owner,
      body: { name: 'Obby Rush 2' },
    });
    assert.equal(renamed.json.game.name, 'Obby Rush 2');
    const unconfirmed = await call('DELETE', `/api/games/${game.id}`, {
      cookie: owner,
      body: { confirmName: 'Obby Rush' },
    });
    assert.equal(unconfirmed.status, 400);
    const deleted = await call('DELETE', `/api/games/${game.id}`, {
      cookie: owner,
      body: { confirmName: 'Obby Rush 2' },
    });
    assert.equal(deleted.status, 204);
    assert.deepEqual((await call('GET', '/api/games', { cookie: owner })).json.games, []);
    // The universe can be registered again, with no history left behind.
    const again = await call('POST', '/api/games', {
      cookie: friend,
      body: { name: 'Fresh start', universeId: '123' },
    });
    const report = await call('GET', `/api/games/${again.json.game.id}/overview`, {
      cookie: friend,
    });
    assert.equal(report.json.livePlayers, 0);
  });
});
