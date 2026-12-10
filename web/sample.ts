import type { Overview } from '../shared/contracts';
export const steps = [
  { id: 'joined', name: 'Joined game', event: 'session_start', count: 1240, seconds: 0 },
  { id: 'started', name: 'Gameplay started', event: 'gameplay_started', count: 1087, seconds: 28 },
  {
    id: 'goal',
    name: 'First goal completed',
    event: 'first_goal_completed',
    count: 806,
    seconds: 156,
  },
  {
    id: 'continued',
    name: 'Next activity started',
    event: 'next_activity_started',
    count: 508,
    seconds: 304,
  },
];
export const versions = [
  {
    id: 'v1.4.2',
    name: 'Gameplay update',
    date: 'Dec 8, 2026',
    players: 1240,
    avg: 734,
    shortSessionPercent: 12.4,
    d1: 24.8,
    color: 'blue',
  },
  {
    id: 'v1.4.1',
    name: 'Experience improvements',
    date: 'Dec 1, 2026',
    players: 1390,
    avg: 681,
    shortSessionPercent: 16.2,
    d1: 26.1,
    color: 'purple',
  },
  {
    id: 'v1.4.0',
    name: 'Initial release',
    date: 'Nov 24, 2026',
    players: 1180,
    avg: 625,
    shortSessionPercent: 18.1,
    d1: 22.4,
    color: 'orange',
  },
];
// Explicit fictional snapshots for each period, not live reporting calculations.
const periodSummaries = {
  '24h': {
    completedSessions: 1486,
    averageSeconds: 734,
    medianSeconds: 492,
    shortSessionPercent: 12.4,
    previousAverageSeconds: 681,
  },
  '7d': {
    completedSessions: 10402,
    averageSeconds: 681,
    medianSeconds: 456,
    shortSessionPercent: 14.8,
    previousAverageSeconds: 625,
  },
  '30d': {
    completedSessions: 44580,
    averageSeconds: 625,
    medianSeconds: 421,
    shortSessionPercent: 17.1,
    previousAverageSeconds: 602,
  },
};
export function sampleOverview(range: string): Overview & { previousAverageSeconds: number } {
  const summary = periodSummaries[range as keyof typeof periodSummaries] || periodSummaries['24h'];
  const base = [
    24, 18, 13, 10, 16, 30, 48, 72, 95, 124, 143, 115, 98, 112, 147, 181, 208, 196, 164, 132, 110,
    83, 61, 40,
  ];
  const now = Date.now();
  const buckets = range === '24h' ? 24 : range === '7d' ? 7 : 30;
  const trend = Array.from({ length: buckets }, (_, i) => ({
    hour: new Date(now - (buckets - 1 - i) * (range === '24h' ? 3600000 : 86400000)).toISOString(),
    joins: range === '24h' ? base[i] : 1180 + ((i * 173) % 890),
  }));
  return {
    mode: 'demo',
    livePlayers: 84,
    ...summary,
    activeSessions: 84,
    interruptedSessions: 12,
    range: range as '24h' | '7d' | '30d',
    generatedAt: new Date(now).toISOString(),
    period: {
      from: new Date(now - factorForRange(range) * 86400000).toISOString(),
      to: new Date(now).toISOString(),
    },
    previous: {
      completedSessions: 1200,
      averageSeconds: summary.previousAverageSeconds,
      medianSeconds: 420,
      shortSessionPercent: 15,
      activeSessions: 0,
      interruptedSessions: 8,
    },
    quality: {
      trackingSince: new Date(now - 90 * 86400000).toISOString(),
      retainedSince: new Date(now - 90 * 86400000).toISOString(),
      retentionDays: 90,
      legacySessions: 0,
      partial: false,
      reasons: [],
    },
    lastEventAt: new Date(now - 12000).toISOString(),
    lastReceivedAt: new Date(now - 12000).toISOString(),
    trend,
    sessions: Array.from({ length: 25 }, (_, i) => ({
      sessionId: `sample-${i}`,
      playerId: String(5824010 + i * 137),
      universeId: 'example',
      placeId: '123456',
      serverId: `example-server-${i % 3}`,
      environment: 'production' as const,
      startedAt: new Date(now - i * 124000).toISOString(),
      lastSeenAt: new Date(now - i * 6000).toISOString(),
      elapsedSeconds: 140 + i * 71,
      ended: i > 3,
      status: i < 4 ? 'Active' : i === 8 ? 'Interrupted' : 'Completed',
    })),
  };
}

function factorForRange(range: string) {
  return range === '30d' ? 30 : range === '7d' ? 7 : 1;
}
