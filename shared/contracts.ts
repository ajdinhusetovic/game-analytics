import { z } from 'zod';
export const eventSchema = z
  .object({
    eventId: z.string().uuid(),
    sessionId: z.string().uuid(),
    playerId: z.string().regex(/^\d{1,20}$/),
    type: z.enum(['join', 'heartbeat', 'leave']),
    occurredAt: z.string().datetime(),
    elapsedSeconds: z.number().int().min(0).max(604800),
  })
  .strict()
  .refine((e) => e.type !== 'join' || e.elapsedSeconds === 0, {
    message: 'Join elapsedSeconds must be zero',
  });
export const envelopeSchema = z
  .object({
    schemaVersion: z.literal(1),
    universeId: z.string().regex(/^\d{1,20}$/),
    placeId: z.string().regex(/^\d{1,20}$/),
    serverId: z.string().min(1).max(100),
    environment: z.enum(['production', 'studio']),
    events: z.array(z.unknown()).min(1).max(100),
  })
  .strict();
export const batchSchema = envelopeSchema.extend({ events: z.array(eventSchema).min(1).max(100) });
export type Batch = z.infer<typeof batchSchema>;
export type Range = '24h' | '7d' | '30d';
export type Environment = 'production' | 'studio';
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
export type SessionRecord = Session & { status: string };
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
  mode: 'demo' | 'postgres';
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
