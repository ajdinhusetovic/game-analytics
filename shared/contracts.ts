import { z } from 'zod';
export const eventSchema = z.object({
  eventId: z.string().uuid(), sessionId: z.string().uuid(),
  playerId: z.string().regex(/^\d{1,20}$/),
  type: z.enum(['join', 'heartbeat', 'leave']),
  occurredAt: z.string().datetime(), elapsedSeconds: z.number().int().min(0).max(604800),
}).strict();
export const batchSchema = z.object({
  schemaVersion: z.literal(1), universeId: z.string().regex(/^\d{1,20}$/),
  placeId: z.string().regex(/^\d{1,20}$/), serverId: z.string().min(1).max(100),
  environment: z.enum(['production', 'studio']),
  events: z.array(eventSchema).min(1).max(100),
}).strict();
export type Batch = z.infer<typeof batchSchema>;
export type Session = {
  sessionId: string; playerId: string; universeId: string; placeId: string;
  serverId: string; environment: 'production' | 'studio'; startedAt: string;
  lastSeenAt: string; elapsedSeconds: number; ended: boolean;
};
export type Overview = {
  mode: 'demo' | 'postgres'; livePlayers: number; completedSessions: number;
  averageSeconds: number | null; medianSeconds: number | null;
  shortSessionPercent: number | null; sessions: (Session & { status: string })[];
  trend: { hour: string; joins: number }[]; lastReceivedAt: string | null;
};
