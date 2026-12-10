/**
 * Types and validation shared by the API, the dashboard and the tests.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Ingestion contract (sent by sdk/Analytics.server.luau)
// ---------------------------------------------------------------------------

const robloxId = z.string().regex(/^\d{1,20}$/);

export const eventSchema = z
  .object({
    eventId: z.string().uuid(),
    sessionId: z.string().uuid(),
    playerId: robloxId,
    type: z.enum(['join', 'heartbeat', 'leave']),
    occurredAt: z.string().datetime(),
    elapsedSeconds: z.number().int().min(0).max(604_800),
  })
  .strict()
  .refine((event) => event.type !== 'join' || event.elapsedSeconds === 0, {
    message: 'Join elapsedSeconds must be zero',
  });

/** Events are validated one by one so a single bad event cannot reject a whole batch. */
export const envelopeSchema = z
  .object({
    schemaVersion: z.literal(1),
    universeId: robloxId,
    placeId: robloxId,
    serverId: z.string().min(1).max(100),
    environment: z.enum(['production', 'studio']),
    events: z.array(z.unknown()).min(1).max(100),
  })
  .strict();

export const batchSchema = envelopeSchema.extend({
  events: z.array(eventSchema).min(1).max(100),
});

export type Batch = z.infer<typeof batchSchema>;
export type GameEvent = Batch['events'][number];

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export type Range = '24h' | '7d' | '30d';
export type Environment = 'production' | 'studio';
export type SessionStatus = 'Active' | 'Completed' | 'Interrupted';

export type Session = {
  sessionId: string;
  playerId: string;
  universeId: string;
  placeId: string;
  serverId: string;
  environment: Environment;
  startedAt: string;
  lastSeenAt: string;
  lastReceivedAt?: string;
  elapsedSeconds: number;
  ended: boolean;
  joinedAt?: string | null;
  legacy?: boolean;
  createdAt?: string;
};

export type SessionRecord = Session & { status: SessionStatus };

export type Metrics = {
  completedSessions: number;
  averageSeconds: number | null;
  medianSeconds: number | null;
  shortSessionPercent: number | null;
  activeSessions: number;
  interruptedSessions: number;
};

export type Quality = {
  trackingSince: string | null;
  retainedSince: string;
  retentionDays: number;
  legacySessions: number;
  partial: boolean;
  reasons: string[];
};

export type Overview = Metrics & {
  livePlayers: number;
  sessions: SessionRecord[];
  trend: { hour: string; joins: number }[];
  lastReceivedAt: string | null;
  lastEventAt: string | null;
  generatedAt: string;
  range: Range;
  period: { from: string; to: string };
  previous: Metrics;
  quality: Quality;
};

export type SessionPage = {
  items: SessionRecord[];
  total: number;
  nextCursor: string | null;
  asOf: string;
  limit: number;
};

// ---------------------------------------------------------------------------
// Accounts and games
// ---------------------------------------------------------------------------

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]{3,32}$/, 'Use 3–32 letters, numbers, dashes or underscores.');

export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(200, 'Use at most 200 characters.');

export const gameNameSchema = z.string().trim().min(1, 'Enter a name.').max(60);
export const universeIdSchema = z
  .string()
  .trim()
  .regex(/^\d{1,20}$/, 'Enter the numeric universe ID (game.GameId), not the place ID.');

export type User = { id: string; username: string; isOwner: boolean };

export type Game = {
  id: string;
  name: string;
  universeId: string;
  keyPrefix: string;
  keyCreatedAt: string;
  createdAt: string;
  /** The deployment still accepts the pre-account INGEST_KEY for this universe. */
  legacyKeyActive: boolean;
};

/** Returned only when a key is created or rotated. The key is never readable again. */
export type GameWithKey = { game: Game; ingestKey: string };

export type Invite = {
  id: string;
  codePrefix: string;
  createdAt: string;
  expiresAt: string;
  usedBy: string | null;
  usedAt: string | null;
};

export type SetupStatus = { needsSetup: boolean; setupAvailable: boolean };
