import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createInvite, listInvites, revokeInvite } from '../accounts/invites.js';
import type { Database } from '../db/pool.js';
import { requireOwner } from '../http/auth.js';
import { notFound } from '../http/errors.js';

/** Registration is invite-only. The owner creates single-use codes for friends. */
export function inviteRoutes(app: FastifyInstance, db: Database) {
  app.get('/api/invites', async (request) => {
    requireOwner(request);
    return { invites: await listInvites(db) };
  });

  app.post('/api/invites', async (request, reply) => {
    const owner = requireOwner(request);
    return reply.code(201).send(await createInvite(db, owner.id));
  });

  app.delete('/api/invites/:inviteId', async (request, reply) => {
    requireOwner(request);
    const { inviteId } = z
      .object({ inviteId: z.string().uuid('Invite not found') })
      .parse(request.params);
    if (!(await revokeInvite(db, inviteId))) throw notFound('Invite not found or already used');
    return reply.code(204).send();
  });
}
