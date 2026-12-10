import type { Metrics, Session, SessionRecord, Range } from '../shared/contracts.js';
export const STALE_MS = 120000;
export const RETENTION_DAYS = 90;
export const RECEIPT_RETENTION_DAYS = 2;
export const days = (range: Range) => (range === '30d' ? 30 : range === '7d' ? 7 : 1);
export const bounds = (range: Range, now: Date) => ({
  from: new Date(+now - days(range) * 86400000),
  to: now,
  previousFrom: new Date(+now - days(range) * 2 * 86400000),
});
export const status = (s: Session, now: Date) =>
  s.ended
    ? 'Completed'
    : !s.legacy && +now - Date.parse(s.lastSeenAt) < STALE_MS
      ? 'Active'
      : 'Interrupted';
export const record = (s: Session, now: Date): SessionRecord => ({ ...s, status: status(s, now) });
export function metrics(sessions: Session[], now: Date): Metrics {
  const durations = sessions
    .filter((s) => s.ended)
    .map((s) => s.elapsedSeconds)
    .sort((a, b) => a - b);
  const n = durations.length;
  return {
    completedSessions: n,
    averageSeconds: n ? durations.reduce((a, b) => a + b, 0) / n : null,
    medianSeconds: n
      ? (durations[Math.floor((n - 1) / 2)] + durations[Math.floor(n / 2)]) / 2
      : null,
    shortSessionPercent: n ? (durations.filter((v) => v < 60).length / n) * 100 : null,
    activeSessions: sessions.filter((s) => status(s, now) === 'Active').length,
    interruptedSessions: sessions.filter((s) => status(s, now) === 'Interrupted').length,
  };
}
export function quality(
  trackingSince: string | null,
  legacySessions: number,
  from: Date,
  now: Date,
) {
  const reasons: string[] = [];
  if (!trackingSince) reasons.push('No collection received yet.');
  else if (Date.parse(trackingSince) > +from)
    reasons.push(
      'Collection began after the comparison window started. Earlier gameplay was not tracked.',
    );
  if (legacySessions)
    reasons.push(
      'Some older sessions have unverified event timestamps and cannot count as live players.',
    );
  return {
    trackingSince,
    retainedSince: new Date(+now - RETENTION_DAYS * 86400000).toISOString(),
    retentionDays: RETENTION_DAYS,
    legacySessions,
    partial: reasons.length > 0,
    reasons,
  };
}
