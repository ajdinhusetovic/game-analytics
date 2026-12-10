import type { Invite } from '../../shared/contracts.js';
import type { Database } from '../db/pool.js';
import { randomSecret, sha256 } from './secrets.js';
import { INVITE_LIFETIME_MS } from './users.js';

type InviteRow = {
  id: string;
  code_prefix: string;
  created_at: Date;
  expires_at: Date;
  used_by_name: string | null;
  used_at: Date | null;
};

const toInvite = (row: InviteRow): Invite => ({
  id: row.id,
  codePrefix: row.code_prefix,
  createdAt: row.created_at.toISOString(),
  expiresAt: row.expires_at.toISOString(),
  usedBy: row.used_by_name,
  usedAt: row.used_at?.toISOString() ?? null,
});

/** Creates a single-use invite. The full code is returned once and stored only as a hash. */
export async function createInvite(db: Database, createdBy: string, now = new Date()) {
  const code = randomSecret('inv', 18);
  const result = await db.query<InviteRow>(
    `INSERT INTO invites (code_hash, code_prefix, created_by, created_at, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, code_prefix, created_at, expires_at, NULL::text AS used_by_name, used_at`,
    [sha256(code), code.slice(0, 8), createdBy, now, new Date(+now + INVITE_LIFETIME_MS)],
  );
  return { invite: toInvite(result.rows[0]), code };
}

export async function listInvites(db: Database): Promise<Invite[]> {
  const result = await db.query<InviteRow>(
    `SELECT invites.id, invites.code_prefix, invites.created_at, invites.expires_at,
            users.username AS used_by_name, invites.used_at
     FROM invites LEFT JOIN users ON users.id = invites.used_by
     ORDER BY invites.created_at DESC
     LIMIT 100`,
  );
  return result.rows.map(toInvite);
}

/** Revokes an unused invite. Used invites stay as a record of who joined. */
export async function revokeInvite(db: Database, id: string): Promise<boolean> {
  const result = await db.query('DELETE FROM invites WHERE id = $1 AND used_at IS NULL', [id]);
  return Boolean(result.rowCount);
}
