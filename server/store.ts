import type { Batch, Session, Overview } from '../shared/contracts.js';
import type { Pool } from 'pg';
export const STALE_MS = 120_000;
export function applyEvent(current: Session | undefined, batch: Batch, event: Batch['events'][number], now: Date): Session {
  const startedAt = new Date(new Date(event.occurredAt).getTime() - event.elapsedSeconds * 1000).toISOString();
  return { sessionId: event.sessionId, playerId: event.playerId, universeId: batch.universeId,
    placeId: batch.placeId, serverId: batch.serverId, environment: batch.environment,
    startedAt: current?.startedAt ?? startedAt,
    lastSeenAt: now.toISOString(), elapsedSeconds: Math.max(current?.elapsedSeconds ?? 0, event.elapsedSeconds),
    ended: Boolean(current?.ended || event.type === 'leave') };
}
export class Store {
  memory = new Map<string, Session>();
  seen = new Map<string, number>();
  lastReceivedAt: string | null = null;
  constructor(public pool?: Pool) {}
  async ingest(batch: Batch) {
    const now = new Date();
    if (!this.pool) {
      // Disposable demo only; cap memory so retries cannot grow it forever.
      for (const [id, time] of this.seen) if (time < Date.now() - 86400000) this.seen.delete(id);
      for (const event of batch.events) {
        if (this.seen.has(event.eventId)) continue;
        this.seen.set(event.eventId, Date.now());
        const key = `${batch.environment}:${batch.universeId}:${event.sessionId}`;
        this.memory.set(key, applyEvent(this.memory.get(key), batch, event, now));
      }
      while (this.memory.size > 10000) this.memory.delete(this.memory.keys().next().value!);
      while (this.seen.size > 50000) this.seen.delete(this.seen.keys().next().value!);
    } else {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        for (const event of batch.events) {
          const inserted = await client.query('INSERT INTO event_receipts (event_id, received_at) VALUES ($1, now()) ON CONFLICT DO NOTHING RETURNING event_id', [event.eventId]);
          if (!inserted.rowCount) continue;
          const session = applyEvent(undefined, batch, event, now);
          await client.query(`INSERT INTO sessions (session_id, universe_id, environment, player_id, place_id, server_id, started_at, last_seen_at, elapsed_seconds, ended)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
            ON CONFLICT (universe_id, environment, session_id) DO UPDATE SET
            elapsed_seconds = GREATEST(sessions.elapsed_seconds, EXCLUDED.elapsed_seconds),
            ended = sessions.ended OR EXCLUDED.ended,
            last_seen_at = GREATEST(sessions.last_seen_at, EXCLUDED.last_seen_at)`,
            [session.sessionId, session.universeId, session.environment, session.playerId, session.placeId, session.serverId, session.startedAt, session.lastSeenAt, session.elapsedSeconds, session.ended]);
        }
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    }
    this.lastReceivedAt = now.toISOString();
  }
  async overview(universeId: string, environment: 'production' | 'studio'): Promise<Overview> {
    let sessions: Session[];
    if (this.pool) {
      // Bounded pilot view. Replace with SQL aggregates/pagination before lifting this limit.
      const result = await this.pool.query(`SELECT session_id AS "sessionId", player_id AS "playerId", universe_id AS "universeId", place_id AS "placeId", server_id AS "serverId", environment, started_at AS "startedAt", last_seen_at AS "lastSeenAt", elapsed_seconds AS "elapsedSeconds", ended FROM sessions WHERE universe_id=$1 AND environment=$2 AND started_at >= now() - interval '24 hours' ORDER BY started_at DESC LIMIT 10000`, [universeId, environment]);
      sessions = result.rows.map(row => ({...row, startedAt: new Date(row.startedAt).toISOString(), lastSeenAt: new Date(row.lastSeenAt).toISOString()}));
    } else sessions = [...this.memory.values()].filter(s => s.universeId === universeId && s.environment === environment && Date.parse(s.startedAt) >= Date.now()-86400000);
    const completed = sessions.filter(s => s.ended).map(s => s.elapsedSeconds).sort((a,b) => a-b);
    const n = completed.length;
    const trend = Array.from({length:24}, (_, i) => {
      const date = new Date(); date.setUTCMinutes(0,0,0); date.setUTCHours(date.getUTCHours()-23+i);
      return {hour: date.toISOString(), joins: sessions.filter(s => Date.parse(s.startedAt) >= +date && Date.parse(s.startedAt) < +date+3600000).length};
    });
    return { mode: this.pool ? 'postgres' : 'demo',
      livePlayers: new Set(sessions.filter(s => !s.ended && Date.now()-Date.parse(s.lastSeenAt)<STALE_MS).map(s=>s.playerId)).size,
      completedSessions:n, averageSeconds:n ? completed.reduce((a,b)=>a+b,0)/n : null,
      medianSeconds:n ? (completed[Math.floor((n-1)/2)]+completed[Math.floor(n/2)])/2 : null,
      shortSessionPercent:n ? completed.filter(s=>s<60).length/n*100 : null,
      sessions:sessions.sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).slice(0,25).map(s=>({...s,status:s.ended?'Completed':Date.now()-Date.parse(s.lastSeenAt)<STALE_MS?'Active':'Interrupted'})),
      trend, lastReceivedAt:sessions.reduce<string|null>((latest,s)=>!latest || s.lastSeenAt>latest?s.lastSeenAt:latest,null) };
  }
}
