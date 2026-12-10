/**
 * Typed client for the Signal API. Requests are same-origin and carry the HttpOnly login
 * cookie automatically; nothing secret is stored in browser storage.
 */
import type {
  Environment,
  Game,
  GameWithKey,
  Invite,
  Overview,
  Range,
  SessionPage,
  SetupStatus,
  User,
} from '../shared/contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'Could not reach the Signal server. Check your connection.');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, data?.error ?? `Request failed (${response.status}).`);
  }
  return data as T;
}

export type ReportFilters = { environment: Environment; range: Range };
export type SessionFilters = ReportFilters & {
  status: string;
  search: string;
  limit: number;
  cursor?: string;
};

const query = (values: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(values)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  ).toString();

export const api = {
  setupStatus: () => request<SetupStatus>('/api/auth/setup-status'),
  me: () => request<{ user: User | null }>('/api/auth/me'),
  login: (username: string, password: string) =>
    request<{ user: User }>('/api/auth/login', { method: 'POST', body: { username, password } }),
  register: (username: string, password: string, code: string) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: { username, password, code },
    }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),

  games: () => request<{ games: Game[] }>('/api/games'),
  createGame: (name: string, universeId: string) =>
    request<GameWithKey>('/api/games', { method: 'POST', body: { name, universeId } }),
  renameGame: (gameId: string, name: string) =>
    request<{ game: Game }>(`/api/games/${gameId}`, { method: 'PATCH', body: { name } }),
  rotateKey: (gameId: string) =>
    request<GameWithKey>(`/api/games/${gameId}/key`, { method: 'POST' }),
  deleteGame: (gameId: string, confirmName: string) =>
    request<void>(`/api/games/${gameId}`, { method: 'DELETE', body: { confirmName } }),

  overview: (gameId: string, filters: ReportFilters, signal?: AbortSignal) =>
    request<Overview>(`/api/games/${gameId}/overview?${query(filters)}`, { signal }),
  sessions: (gameId: string, filters: SessionFilters, signal?: AbortSignal) =>
    request<SessionPage>(`/api/games/${gameId}/sessions?${query(filters)}`, { signal }),

  invites: () => request<{ invites: Invite[] }>('/api/invites'),
  createInvite: () => request<{ invite: Invite; code: string }>('/api/invites', { method: 'POST' }),
  revokeInvite: (inviteId: string) =>
    request<void>(`/api/invites/${inviteId}`, { method: 'DELETE' }),
};
