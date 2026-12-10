import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { passwordSchema, usernameSchema, type SetupStatus } from '../../shared/contracts.js';
import {
  authenticate,
  createLogin,
  deleteLogin,
  hasAnyUser,
  registerUser,
  RegistrationError,
} from '../accounts/users.js';
import type { Config } from '../config.js';
import type { Database } from '../db/pool.js';
import { clearLoginCookie, loginTokenFrom, requireUser, setLoginCookie } from '../http/auth.js';
import { HttpError } from '../http/errors.js';
import { RateLimiter } from '../http/rate-limit.js';

const loginBody = z.object({ username: usernameSchema, password: z.string().max(200) });
const registerBody = z.object({
  username: usernameSchema,
  password: passwordSchema,
  /** The setup code for the first account, otherwise an invite code. */
  code: z.string().trim().min(1, 'Enter your invite code.').max(200),
});

export function authRoutes(app: FastifyInstance, db: Database, config: Config) {
  // Slows down password guessing: 10 attempts per IP address every 5 minutes.
  const attempts = new RateLimiter(10, 5 * 60_000);
  const throttle = (request: FastifyRequest) => {
    const check = attempts.hit(request.ip);
    if (!check.allowed) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
  };
  const secure = config.production;

  app.get(
    '/api/auth/setup-status',
    async (): Promise<SetupStatus> => ({
      needsSetup: !(await hasAnyUser(db)),
      setupAvailable: Boolean(config.setupCode),
    }),
  );

  app.get('/api/auth/me', async (request) => ({ user: request.user }));

  app.post('/api/auth/register', async (request, reply) => {
    throttle(request);
    const body = registerBody.parse(request.body);
    try {
      const user = await registerUser(db, body, config.setupCode);
      const login = await createLogin(db, user.id);
      setLoginCookie(reply, login.token, secure);
      return reply.code(201).send({ user });
    } catch (error) {
      if (error instanceof RegistrationError) throw new HttpError(400, error.message);
      throw error;
    }
  });

  app.post('/api/auth/login', async (request, reply) => {
    throttle(request);
    const body = loginBody.parse(request.body);
    const user = await authenticate(db, body.username, body.password);
    if (!user) throw new HttpError(401, 'Incorrect username or password.');
    const login = await createLogin(db, user.id);
    setLoginCookie(reply, login.token, secure);
    return { user };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    requireUser(request);
    const token = loginTokenFrom(request);
    if (token) await deleteLogin(db, token);
    clearLoginCookie(reply, secure);
    return reply.code(204).send();
  });
}
