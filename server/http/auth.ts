import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { User } from '../../shared/contracts.js';
import { findUserByLogin, LOGIN_LIFETIME_MS } from '../accounts/users.js';
import type { Database } from '../db/pool.js';
import { readCookie, serializeCookie } from './cookies.js';
import { HttpError } from './errors.js';

export const LOGIN_COOKIE = 'signal_session';

declare module 'fastify' {
  interface FastifyRequest {
    /** The signed-in user, resolved from the login cookie on `/api` requests. */
    user: User | null;
  }
}

export function registerAuthentication(app: FastifyInstance, db: Database) {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    if (!request.url.startsWith('/api/') || request.url.startsWith('/api/events')) return;
    const token = readCookie(request.headers.cookie, LOGIN_COOKIE);
    if (token) request.user = await findUserByLogin(db, token);
  });
}

export function requireUser(request: FastifyRequest): User {
  if (!request.user) throw new HttpError(401, 'Sign in to continue.');
  return request.user;
}

export function requireOwner(request: FastifyRequest): User {
  const user = requireUser(request);
  if (!user.isOwner) throw new HttpError(403, 'Only the workspace owner can do this.');
  return user;
}

export function setLoginCookie(reply: FastifyReply, token: string, secure: boolean) {
  reply.header(
    'set-cookie',
    serializeCookie(LOGIN_COOKIE, token, { maxAgeSeconds: LOGIN_LIFETIME_MS / 1000, secure }),
  );
}

export function clearLoginCookie(reply: FastifyReply, secure: boolean) {
  reply.header('set-cookie', serializeCookie(LOGIN_COOKIE, '', { maxAgeSeconds: 0, secure }));
}

export const loginTokenFrom = (request: FastifyRequest) =>
  readCookie(request.headers.cookie, LOGIN_COOKIE);
