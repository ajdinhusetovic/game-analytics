import { useEffect, useRef, useState } from 'react';
import type { Overview, SessionPage, SessionRecord } from '../../shared/contracts';
import { api, ApiError } from '../api';
import { Badge, Copy, Empty, Icon, Panel, duration, number } from '../components/ui';
import { useWorkspace } from '../workspace';

/** Searchable, paginated session history for the selected game. */
export function ActivityPage({ data }: { data: Overview | null }) {
  const { preview, game, environment, range } = useWorkspace();
  const gameId = game?.id ?? null;
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<SessionRecord | null>(null);
  const [result, setResult] = useState<SessionPage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const scope = JSON.stringify([range, environment, status, search]);
  const [pageState, setPageState] = useState<{ scope: string; stack: string[] }>({
    scope,
    stack: [],
  });
  const stack = pageState.scope === scope ? pageState.stack : [];
  const cursor = stack.at(-1);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    if (preview || !gameId) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setResult(null);
    setError('');
    api
      .sessions(
        gameId,
        { range, environment, status, search, limit: 25, cursor },
        controller.signal,
      )
      .then((page) => {
        if (!cancelled) setResult(page);
      })
      .catch((caught: Error) => {
        if (cancelled || caught.name === 'AbortError') return;
        setError(
          caught instanceof ApiError && caught.status === 400
            ? 'This page link expired. Return to the first page.'
            : caught.message,
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [preview, gameId, range, environment, status, search, cursor, refresh]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!cursor) setRefresh((v) => v + 1);
    }, 15000);
    return () => clearInterval(timer);
  }, [cursor]);
  useEffect(() => {
    if (!selected) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
      if (e.key === 'Tab') {
        const controls = dialog.current?.querySelectorAll<HTMLElement>('button,[tabindex="0"]');
        if (!controls?.length) return;
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', listener);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', listener);
      document
        .querySelector<HTMLButtonElement>(
          `[aria-label="Inspect session for player ${selected.playerId}"]`,
        )
        ?.focus();
    };
  }, [selected]);
  const exampleSessions = (data?.sessions || []).filter(
    (s) =>
      `${s.playerId} ${s.sessionId}`.includes(search) && (status === 'all' || s.status === status),
  );
  const sessions = preview ? exampleSessions : result?.items || [];
  const detail = selected;
  return (
    <>
      <div className="activity-status">
        <span className="status-dot" />
        <strong>
          {preview
            ? 'Example session records'
            : data?.lastReceivedAt
              ? 'Activity received'
              : 'Waiting for the first session'}
        </strong>
        <span>
          {data?.lastReceivedAt
            ? `Last upload: ${new Date(data.lastReceivedAt).toLocaleString()}`
            : 'No upload received yet'}
        </span>
        <Badge>{preview ? 'Example' : cursor ? 'Browsing history' : 'Refreshes every 15s'}</Badge>
      </div>
      <Panel
        title="Sessions"
        subtitle="Server visits started in the selected period. Interrupted visits are estimates, not confirmed departures."
      >
        <div className="table-toolbar">
          <label className="search-field">
            <Icon name="search" size={16} />
            <input
              aria-label="Search player or session ID"
              placeholder="Search player or session ID…"
              value={query}
              maxLength={64}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter session status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All statuses</option>
            <option>Active</option>
            <option>Completed</option>
            <option>Interrupted</option>
          </select>
          <button
            className="button small"
            onClick={() => {
              setPageState({ scope, stack: [] });
              setRefresh((v) => v + 1);
            }}
          >
            Refresh
          </button>
        </div>
        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button
              className="text-button"
              onClick={() => {
                setPageState({ scope, stack: [] });
                setRefresh((v) => v + 1);
              }}
            >
              Retry from first page
            </button>
          </div>
        )}
        <div className="table-scroll" aria-busy={loading}>
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>Session start</th>
                <th>Last duration</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Inspect</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.sessionId}>
                  <td>
                    <span className="player-avatar">
                      <Icon name="players" size={13} />
                    </span>
                    {s.playerId}
                  </td>
                  <td>{new Date(s.startedAt).toLocaleString()}</td>
                  <td>{duration(s.elapsedSeconds)}</td>
                  <td>
                    <Badge
                      tone={
                        s.status === 'Active'
                          ? 'green'
                          : s.status === 'Interrupted'
                            ? 'amber'
                            : 'neutral'
                      }
                    >
                      {s.status}
                    </Badge>
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={`Inspect session for player ${s.playerId}`}
                      onClick={() => setSelected(s)}
                    >
                      <Icon name="arrow" size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading ? (
          <div className="empty" role="status">
            Loading sessions…
          </div>
        ) : (
          !sessions.length &&
          !error && (
            <Empty
              title={
                search || status !== 'all'
                  ? 'No matching sessions.'
                  : 'Your first session is on its way.'
              }
            >
              {search || status !== 'all'
                ? 'Try another player ID, date range, or status.'
                : 'Install the Roblox SDK and join your game to verify collection.'}
            </Empty>
          )
        )}
        <div className="session-pagination">
          <span>
            {preview
              ? `${sessions.length} example records`
              : `${number(result?.total || 0)} matching visits, page ${stack.length + 1}`}
          </span>
          {!preview && (
            <div>
              <button
                className="button small"
                disabled={!stack.length || loading}
                onClick={() => setPageState({ scope, stack: stack.slice(0, -1) })}
              >
                Previous
              </button>
              <button
                className="button small"
                disabled={!result?.nextCursor || loading}
                onClick={() => {
                  if (result?.nextCursor)
                    setPageState({ scope, stack: [...stack, result.nextCursor] });
                }}
              >
                Next
              </button>
            </div>
          )}
        </div>
        {!preview && result && (
          <div className="panel-footnote">
            Browse window ending {new Date(result.asOf).toLocaleString()}. Later pages pause
            automatic refresh. Refresh returns to the newest page; session status can change as
            events arrive.
          </div>
        )}
      </Panel>
      {detail && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section
            ref={dialog}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Session details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-head">
              <h2>Session details</h2>
              <button
                autoFocus
                className="icon-button"
                onClick={() => setSelected(null)}
                aria-label="Close session details"
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="modal-content">
              <Badge tone="blue">
                {preview
                  ? 'Example record'
                  : detail.environment === 'studio'
                    ? 'Studio'
                    : 'Production'}
              </Badge>
              <h3>Player {detail.playerId}</h3>
              <dl>
                {[
                  ['Session ID', detail.sessionId],
                  ['Place ID', detail.placeId],
                  ['Server', detail.serverId],
                  ['Started', new Date(detail.startedAt).toISOString()],
                  [
                    'Last gameplay',
                    detail.legacy
                      ? 'Legacy timestamp unavailable'
                      : new Date(detail.lastSeenAt).toISOString(),
                  ],
                  [
                    'Last upload',
                    detail.lastReceivedAt ? new Date(detail.lastReceivedAt).toISOString() : '—',
                  ],
                  ['Duration', duration(detail.elapsedSeconds)],
                  ['Status', detail.status],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <Copy label="Copy session JSON" text={JSON.stringify(detail, null, 2)} />
            </div>
          </section>
        </div>
      )}
    </>
  );
}
