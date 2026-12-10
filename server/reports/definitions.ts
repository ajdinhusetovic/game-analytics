/**
 * Metric definitions shared by the SQL reports and their tests.
 * See "Metric definitions" in the README for the reasoning behind each rule.
 */
import type {
  Metrics,
  Quality,
  Range,
  Session,
  SessionRecord,
  SessionStatus,
} from '../../shared/contracts.js';

const DAY_MS = 86_400_000;

/** A visit without gameplay events for this long is no longer considered live. */
export const STALE_MS = 120_000;
/** Visits shorter than this count as early departures. */
export const EARLY_DEPARTURE_SECONDS = 60;
export const SESSION_RETENTION_DAYS = 90;
/** Must exceed the 24-hour replay window accepted by ingestion. */
export const RECEIPT_RETENTION_DAYS = 2;

export const rangeDays = (range: Range): number => (range === '30d' ? 30 : range === '7d' ? 7 : 1);

/** The selected window and the adjacent previous window of the same length. */
export function rangeBounds(range: Range, now: Date) {
  const length = rangeDays(range) * DAY_MS;
  return {
    from: new Date(+now - length),
    to: now,
    previousFrom: new Date(+now - 2 * length),
  };
}

export function sessionStatus(session: Session, now: Date): SessionStatus {
  if (session.ended) return 'Completed';
  const recent = +now - Date.parse(session.lastSeenAt) < STALE_MS;
  return !session.legacy && recent ? 'Active' : 'Interrupted';
}

export const withStatus = (session: Session, now: Date): SessionRecord => ({
  ...session,
  status: sessionStatus(session, now),
});

/** Reference implementation of the SQL aggregates, used to test them. */
export function calculateMetrics(sessions: Session[], now: Date): Metrics {
  const durations = sessions
    .filter((session) => session.ended)
    .map((session) => session.elapsedSeconds)
    .sort((a, b) => a - b);
  const count = durations.length;
  const statuses = sessions.map((session) => sessionStatus(session, now));

  return {
    completedSessions: count,
    averageSeconds: count ? durations.reduce((sum, value) => sum + value, 0) / count : null,
    medianSeconds: count
      ? (durations[Math.floor((count - 1) / 2)] + durations[Math.floor(count / 2)]) / 2
      : null,
    shortSessionPercent: count
      ? (durations.filter((value) => value < EARLY_DEPARTURE_SECONDS).length / count) * 100
      : null,
    activeSessions: statuses.filter((status) => status === 'Active').length,
    interruptedSessions: statuses.filter((status) => status === 'Interrupted').length,
  };
}

export const emptyMetrics = (): Metrics => calculateMetrics([], new Date());

/** Explains when a report covers less history than the selected comparison needs. */
export function dataQuality(
  trackingSince: string | null,
  legacySessions: number,
  comparisonFrom: Date,
  now: Date,
): Quality {
  const reasons: string[] = [];
  if (!trackingSince) {
    reasons.push('No collection received yet.');
  } else if (Date.parse(trackingSince) > +comparisonFrom) {
    reasons.push(
      'Collection began after the comparison window started. Earlier gameplay was not tracked.',
    );
  }
  if (legacySessions) {
    reasons.push(
      'Some older sessions have unverified event timestamps and cannot count as live players.',
    );
  }
  return {
    trackingSince,
    retainedSince: new Date(+now - SESSION_RETENTION_DAYS * DAY_MS).toISOString(),
    retentionDays: SESSION_RETENTION_DAYS,
    legacySessions,
    partial: reasons.length > 0,
    reasons,
  };
}
