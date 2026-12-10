import type { User } from '../../shared/contracts.js';
import { transaction, type Database } from '../db/pool.js';
import {
  constantTimeEquals,
  hashPassword,
  randomSecret,
  sha256,
  verifyPassword,
} from './secrets.js';

export const LOGIN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
export const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** Arbitrary constant serializing registrations, so only one first (owner) account can exist. */
const REGISTRATION_LOCK_ID = 51_773_201;

type UserRow = { id: string; username: string; is_owner: boolean };
const toUser = (row: UserRow): User => ({
  id: row.id,
  username: row.username,
  isOwner: row.is_owner,
});

export class RegistrationError extends Error {}

export async function hasAnyUser(db: Database): Promise<boolean> {
  const result = await db.query('SELECT 1 FROM users LIMIT 1');
  return Boolean(result.rowCount);
}

/**
 * Creates an account. The first account needs the deployment's setup code and becomes the
 * owner; every later account needs an unused invite, which is consumed in the same transaction.
 */
export async function registerUser(
  db: Database,
  input: { username: string; password: string; code: string },
  setupCode: string | null,
  now = new Date(),
): Promise<User> {
  const passwordHash = await hashPassword(input.password);

  return transaction(db, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [REGISTRATION_LOCK_ID]);
    const first = !(await client.query('SELECT 1 FROM users LIMIT 1')).rowCount;

    let inviteId: string | null = null;
    if (first) {
      if (!setupCode)
        throw new RegistrationError('Set SETUP_CODE on the server to create the first account.');
      if (!constantTimeEquals(input.code, setupCode))
        throw new RegistrationError('The setup code is not correct.');
    } else {
      const invite = await client.query<{ id: string }>(
        `SELECT id FROM invites
         WHERE code_hash = $1 AND used_at IS NULL AND expires_at > $2
         FOR UPDATE`,
        [sha256(input.code), now],
      );
      if (!invite.rowCount)
        throw new RegistrationError('This invite code is invalid, used or expired.');
      inviteId = invite.rows[0].id;
    }

    const taken = await client.query('SELECT 1 FROM users WHERE username = $1', [input.username]);
    if (taken.rowCount) throw new RegistrationError('That username is already taken.');

    const created = await client.query<UserRow>(
      `INSERT INTO users (username, password_hash, is_owner)
       VALUES ($1, $2, $3)
       RETURNING id, username, is_owner`,
      [input.username, passwordHash, first],
    );
    const user = toUser(created.rows[0]);
    if (inviteId) {
      await client.query('UPDATE invites SET used_by = $1, used_at = $2 WHERE id = $3', [
        user.id,
        now,
        inviteId,
      ]);
    }
    return user;
  });
}

export async function authenticate(
  db: Database,
  username: string,
  password: string,
): Promise<User | null> {
  const result = await db.query<UserRow & { password_hash: string }>(
    'SELECT id, username, is_owner, password_hash FROM users WHERE username = $1',
    [username],
  );
  const row = result.rows[0];
  if (!row) {
    // Spend comparable time for unknown usernames so they cannot be detected by timing.
    await hashPassword(password);
    return null;
  }
  return (await verifyPassword(password, row.password_hash)) ? toUser(row) : null;
}

// ---------------------------------------------------------------------------
// Login sessions (cookie tokens)
// ---------------------------------------------------------------------------

export async function createLogin(db: Database, userId: string, now = new Date()) {
  const token = randomSecret('ses');
  const expiresAt = new Date(+now + LOGIN_LIFETIME_MS);
  await db.query(
    'INSERT INTO user_sessions (token_hash, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
    [sha256(token), userId, now, expiresAt],
  );
  return { token, expiresAt };
}

export async function findUserByLogin(
  db: Database,
  token: string,
  now = new Date(),
): Promise<User | null> {
  const result = await db.query<UserRow>(
    `SELECT users.id, users.username, users.is_owner
     FROM user_sessions JOIN users ON users.id = user_sessions.user_id
     WHERE user_sessions.token_hash = $1 AND user_sessions.expires_at > $2`,
    [sha256(token), now],
  );
  return result.rows[0] ? toUser(result.rows[0]) : null;
}

export async function deleteLogin(db: Database, token: string) {
  await db.query('DELETE FROM user_sessions WHERE token_hash = $1', [sha256(token)]);
}
