import { GameplayAnalysis } from './insights';
import React, { useState, useEffect, useRef } from 'react';
import type { Overview, SessionPage, SessionRecord } from '../shared/contracts';
import { Icon, Panel, Badge, Empty, Metric, Copy, duration, number } from './ui';
import { steps, versions } from './sample';
import sdkSource from '../sdk/Analytics.server.luau?raw';
type Props = { preview: boolean; onPreview: () => void; range: string; environment: string };
function PreviewRequired({
  title,
  children,
  onPreview,
}: {
  title: string;
  children: React.ReactNode;
  onPreview: () => void;
}) {
  return (
    <Panel>
      <Empty title={title} onPreview={onPreview}>
        {children}
      </Empty>
    </Panel>
  );
}
export function Journey({ preview, onPreview, range }: Props) {
  const [selected, setSelected] = useState(3);
  const [window, setWindow] = useState('20');
  const [journey, setJourney] = useState('onboarding');
  const journeySteps =
    journey === 'onboarding'
      ? steps
      : [
          { id: 'join', name: 'Joined game', count: 2000, seconds: 0, event: 'session_join' },
          {
            id: 'round_start',
            name: 'Started first round',
            count: 1700,
            seconds: 50,
            event: 'round_started',
          },
          {
            id: 'round_finish',
            name: 'Finished first round',
            count: 1360,
            seconds: 310,
            event: 'round_finished',
          },
          {
            id: 'another_round',
            name: 'Started another round',
            count: 1020,
            seconds: 360,
            event: 'next_round_started',
          },
        ];
  if (!preview)
    return (
      <PreviewRequired title="Your player journey starts with milestones." onPreview={onPreview}>
        Session collection is connected. Gameplay milestones need the next SDK version. Explore the
        example to see how a journey will work.
      </PreviewRequired>
    );
  const factor = range === '7d' ? 7 : range === '30d' ? 30 : 1;
  const counts = journeySteps.map((s, i) =>
    Math.round(
      s.count * factor * (window === '10' && i > 1 ? 0.82 : window === '60' && i > 1 ? 1.12 : 1),
    ),
  );
  const step = journeySteps[selected];
  const conversion = selected ? (counts[selected] / counts[selected - 1]) * 100 : 100;
  return (
    <>
      <GameplayAnalysis />
      <label className="analysis-select journey-selector">
        Gameplay journey
        <select value={journey} onChange={(e) => setJourney(e.target.value)}>
          <option value="onboarding">Onboarding</option>
          <option value="rounds">Round participation</option>
        </select>
      </label>
      <div className="context-note">
        <Icon name="info" size={16} />
        <span>
          Genre-neutral example: steps represent developer-defined actions. First-seen players have
          a full {window}-minute observation window. Repeated milestones count once per player.
        </span>
      </div>
      <div className="metric-grid three">
        <Metric
          label="Eligible new players"
          value={number(counts[0])}
          detail="Enough time to observe progress"
          icon="players"
        />
        <Metric
          label={journey === 'rounds' ? 'Started another round' : 'Started next activity'}
          value={`${((counts[3] / counts[0]) * 100).toFixed(1)}%`}
          detail={`${number(counts[3])} of ${number(counts[0])} players`}
        />
        <Metric
          label="Time to next activity"
          value={journey === 'rounds' ? '6m 00s' : '5m 04s'}
          detail="Median among players who reached it"
        />
      </div>
      <div className="journey-layout">
        <Panel
          title="Example player journey"
          subtitle="Select a step to inspect its conversion and definition."
          action={
            <label className="inline-label">
              Within
              <select
                value={window}
                onChange={(e) => setWindow(e.target.value)}
                aria-label="Journey observation window"
              >
                <option value="10">10 minutes</option>
                <option value="20">20 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </label>
          }
        >
          <div className="funnel">
            {journeySteps.map((s, i) => (
              <button
                className={`funnel-row ${selected === i ? 'selected' : ''}`}
                key={s.id}
                onClick={() => setSelected(i)}
              >
                <div className="funnel-title">
                  <span className="step-number">0{i + 1}</span>
                  <strong>{s.name}</strong>
                  <span>{number(counts[i])} players</span>
                </div>
                <div className="funnel-track">
                  <span style={{ width: `${(counts[i] / counts[0]) * 100}%` }} />
                </div>
                <div className="funnel-caption">
                  <span>{((counts[i] / counts[0]) * 100).toFixed(1)}% of eligible players</span>
                  <span>
                    {i
                      ? `${((counts[i] / counts[i - 1]) * 100).toFixed(1)}% from previous step`
                      : 'Starting cohort'}
                  </span>
                </div>
              </button>
            ))}
          </div>
          <div className="panel-footnote">
            Players are first-seen since installation. This example uses ordered steps within a
            single server visit.
          </div>
        </Panel>
        <Panel className="step-detail">
          <span className="eyebrow">
            STEP 0{selected + 1} / {journeySteps.length}
          </span>
          <h2>{step.name}</h2>
          <div className="detail-number">
            {conversion.toFixed(1)}
            <span>%</span>
          </div>
          <p>
            {selected
              ? 'of players at the previous step reached this milestone.'
              : 'of eligible players entered this journey.'}
          </p>
          <div className="detail-line">
            <span>Players reached</span>
            <strong>{number(counts[selected])}</strong>
          </div>
          <div className="detail-line">
            <span>Median time from join</span>
            <strong>{duration(step.seconds)}</strong>
          </div>
          <div className="detail-line">
            <span>Did not reach this step</span>
            <strong>{selected ? number(counts[selected - 1] - counts[selected]) : '—'}</strong>
          </div>
          <div className="definition">
            <h3>What counts?</h3>
            <p>
              {selected
                ? `The server confirms ${step.name.toLowerCase()} after all previous steps, within ${window} minutes of joining.`
                : 'A first-seen player joins and has enough elapsed time for the selected observation window.'}
            </p>
          </div>
          <code className="event-name">{step.event}</code>
          <a className="text-button" href="#setup">
            View instrumentation guide <Icon name="arrow" size={13} />
          </a>
        </Panel>
      </div>
      <div className="callout">
        <span className="insight-symbol amber">
          <Icon name="search" />
        </span>
        <div>
          <h3>A place to investigate, not a verdict.</h3>
          <p>
            Players may leave, explore something else, or need more time. Use the funnel to choose
            where to test a change.
          </p>
        </div>
      </div>
    </>
  );
}
export function Releases({ preview, onPreview }: Props) {
  const [current, setCurrent] = useState('v1.4.2');
  const [baseline, setBaseline] = useState('v1.4.1');
  if (!preview)
    return (
      <PreviewRequired title="Give your next release a baseline." onPreview={onPreview}>
        Release attribution is not collecting yet. The example shows how comparisons will work once
        versions are attached to sessions.
      </PreviewRequired>
    );

  const a = versions.find((v) => v.id === current)!;
  const b = versions.find((v) => v.id === baseline)!;
  const metrics = [
    { label: 'Average completed session', a: a.avg, b: b.avg, format: duration, unit: ' seconds' },
    {
      label: 'Early departures · under 1 minute',
      a: a.shortSessionPercent,
      b: b.shortSessionPercent,
      format: (v: number) => `${v}%`,
      unit: ' pp',
    },
    {
      label: 'D1 retention · matured cohort',
      a: a.d1,
      b: b.d1,
      format: (v: number) => `${v}%`,
      unit: ' pp',
    },
  ];
  return (
    <>
      <Panel className="comparison-controls">
        <div>
          <Icon name="releases" />
          <span>
            Compare two releases<small>Separate versions. The same metric definitions.</small>
          </span>
        </div>
        <label>
          RELEASE
          <select
            value={current}
            onChange={(e) => {
              setCurrent(e.target.value);
              if (e.target.value === baseline)
                setBaseline(versions.find((v) => v.id !== e.target.value)!.id);
            }}
          >
            {versions.map((v) => (
              <option key={v.id}>{v.id}</option>
            ))}
          </select>
        </label>
        <span className="compare-vs">vs.</span>
        <label>
          BASELINE
          <select value={baseline} onChange={(e) => setBaseline(e.target.value)}>
            {versions
              .filter((v) => v.id !== current)
              .map((v) => (
                <option key={v.id}>{v.id}</option>
              ))}
          </select>
        </label>
      </Panel>
      <div className="release-heading">
        <div>
          <Badge tone="blue">{a.id}</Badge>
          <h2>{a.name}</h2>
          <p>
            {number(a.players)} eligible first-seen players · Illustrative first 24 hours after
            release
          </p>
        </div>
        <Badge>COMPARED WITH {b.id}</Badge>
      </div>
      <div className="metric-grid three">
        {metrics.map((m) => (
          <Metric
            key={m.label}
            label={m.label}
            value={m.format(m.a)}
            detail={`Baseline: ${m.format(m.b)}`}
            change={`${m.a - m.b >= 0 ? '+' : ''}${Number((m.a - m.b).toFixed(1))}${m.unit}`}
          />
        ))}
      </div>
      <Panel
        title="What changed?"
        subtitle="Comparable example windows. D1 uses only cohorts whose next calendar day has ended."
        action={<Badge tone="purple">EXAMPLE ANALYSIS</Badge>}
      >
        <div className="comparison-table-wrap">
          <table>
            <thead>
              <tr>
                <th>METRIC</th>
                <th>{a.id}</th>
                <th>{b.id}</th>
                <th>OBSERVED DIFFERENCE</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => (
                <tr key={m.label}>
                  <td>{m.label}</td>
                  <td>{m.format(m.a)}</td>
                  <td>{m.format(m.b)}</td>
                  <td>
                    <Badge>
                      {m.a - m.b >= 0 ? '+' : ''}
                      {Number((m.a - m.b).toFixed(1))}
                      {m.unit}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel-footnote">
          These are fictional comparisons. No significance test or causal conclusion is implied.
          Acquisition mix and overlapping server versions can affect results.
        </div>
      </Panel>
      <div className="section-heading">
        <div>
          <span className="eyebrow">YOUR RELEASE TIMELINE</span>
          <h2>A history of getting better</h2>
        </div>
      </div>
      <div className="release-list">
        {versions.map((v, i) => (
          <button
            key={v.id}
            className={`release-row ${current === v.id ? 'selected' : ''}`}
            onClick={() => {
              setCurrent(v.id);
              if (v.id === baseline) setBaseline(versions.find((x) => x.id !== v.id)!.id);
            }}
          >
            <span className="timeline-node">
              <Icon name="releases" />
            </span>
            <div>
              <span className="release-version">{v.id}</span>
              <h3>{v.name}</h3>
              <p>
                Example release {i + 1} · {number(v.players)} eligible players
              </p>
            </div>
            <span className="release-date">
              Relative example timeline
              <Icon name="arrow" size={15} />
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
export function Retention({ preview, onPreview }: Props) {
  const [day, setDay] = useState('1');
  const [cell, setCell] = useState<{ row: number; day: number } | null>(null);
  if (!preview)
    return (
      <PreviewRequired title="Good things take a second visit." onPreview={onPreview}>
        Retention needs first-seen player tracking and matured cohorts. The session API does not
        calculate retention yet.
      </PreviewRequired>
    );
  const cohortDays = Array.from({ length: 8 }, (_, i) => i);
  const rows = Array.from({ length: 7 }, (_, row) => ({
    label: `${row + 2} days ago`,
    eligible: 320 + row * 43,
    age: row + 1,
  }));
  const percent = (row: number, d: number) =>
    d === 0 ? 100 : Math.max(4, Math.round((28 - row * 0.9 - d * 1.8) * 10) / 10);
  const total = rows.reduce((n, row) => n + row.eligible, 0);
  const returned = rows.reduce(
    (n, row, i) => n + Math.round((row.eligible * percent(i, 1)) / 100),
    0,
  );
  return (
    <>
      <RetentionSegments />
      <div className="metric-grid three">
        <Metric
          label="D1 retention"
          value={`${((returned / total) * 100).toFixed(1)}%`}
          detail="Return on the next UTC calendar day"
          icon="retention"
        />
        <Metric
          label="D7 retention"
          value={`${percent(6, 7).toFixed(1)}%`}
          detail="One fully observed example cohort"
        />
        <Metric
          label="Eligible D1 players"
          value={number(total)}
          detail="Next calendar day fully observed"
          icon="players"
        />
      </div>
      <Panel
        title="Who comes back?"
        subtitle="Each row follows players first seen on the same day."
        action={
          <label className="inline-label">
            Highlight
            <select
              value={day}
              onChange={(e) => setDay(e.target.value)}
              aria-label="Highlighted retention day"
            >
              <option value="1">Day 1</option>
              <option value="7">Day 7</option>
            </select>
          </label>
        }
      >
        <div className="retention-scroll">
          <table className="retention-table">
            <thead>
              <tr>
                <th>FIRST-SEEN COHORT</th>
                <th>PLAYERS</th>
                {cohortDays.map((d) => (
                  <th key={d} className={Number(day) === d ? 'highlight-col' : ''}>
                    DAY {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{number(row.eligible)}</td>
                  {cohortDays.map((d) => (
                    <td key={d} className={Number(day) === d ? 'highlight-col' : ''}>
                      {d > row.age ? (
                        <span className="immature" title="Not enough time has passed">
                          —
                        </span>
                      ) : (
                        <button
                          className={`heat-cell ${cell?.row === ri && cell.day === d ? 'selected' : ''}`}
                          style={{
                            backgroundColor: `rgba(91,139,245,${d === 0 ? 0.13 : percent(ri, d) / 38})`,
                          }}
                          onClick={() => setCell({ row: ri, day: d })}
                          aria-label={`${row.label}, day ${d}: ${percent(ri, d)} percent retention`}
                        >
                          {percent(ri, d)}%
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="heat-legend">
          <span>— Still collecting</span>
          <span>
            Lower <i />
            <i />
            <i />
            <i /> Higher retention
          </span>
        </div>
      </Panel>
      {cell && (
        <div className="context-note" role="status">
          <Icon name="info" />
          <span>
            Example cohort first seen {rows[cell.row].label}:{' '}
            {Math.round((rows[cell.row].eligible * percent(cell.row, cell.day)) / 100)} /{' '}
            {rows[cell.row].eligible} players {cell.day ? 'returned on' : 'were first seen on'} day{' '}
            {cell.day}. Percentages are rounded.
          </span>
        </div>
      )}
      <div className="two-col">
        <Panel title="What does D1 mean?">
          <div className="explanation">
            <span className="explanation-number">01 → 02</span>
            <p>
              A player first joins on Monday and plays again on Tuesday. They count toward Monday’s
              D1 retention.
            </p>
            <small>
              Calendar days use UTC. This is different from returning within a rolling 24-hour
              window.
            </small>
          </div>
        </Panel>
        <Panel title="Wait for the full picture.">
          <div className="explanation">
            <Icon name="clock" size={32} />
            <p>
              An unfinished cohort is still collecting. We leave future cells blank rather than
              treating players as lost.
            </p>
            <small>
              “New” means first seen since the SDK was installed, not necessarily the player’s
              first-ever visit.
            </small>
          </div>
        </Panel>
      </div>
    </>
  );
}
function RetentionSegments() {
  const [segment, setSegment] = useState('new');
  const examples: Record<string, { eligible: number; returned: number; label: string }> = {
    new: { eligible: 2000, returned: 496, label: 'All first-seen players' },
    mobile: { eligible: 1200, returned: 264, label: 'First-seen players · mobile' },
    desktop: { eligible: 800, returned: 232, label: 'First-seen players · desktop' },
  };
  const d = examples[segment];
  return (
    <Panel
      title="Segmented retention · example"
      subtitle="Fictional, separate release cohort: v1.4.2. Every D1 observation window is complete."
      action={<Badge tone="purple">DESIGN PREVIEW</Badge>}
    >
      <div className="retention-segment">
        <label className="field">
          Player group
          <select
            aria-label="Retention player segment"
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
          >
            <option value="new">All first-seen players</option>
            <option value="mobile">Mobile players</option>
            <option value="desktop">Desktop players</option>
          </select>
        </label>
        <div>
          <strong>{((d.returned / d.eligible) * 100).toFixed(1)}% D1</strong>
          <p>
            {d.returned} / {d.eligible} returned · {d.label}
          </p>
          <small>The all-player history below uses different example cohorts.</small>
        </div>
      </div>
    </Panel>
  );
}
export function Activity({
  preview,
  data,
  onPreview,
  range,
  environment,
  token,
}: Props & { data: Overview | null; token: string }) {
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
    if (preview || !token) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setResult(null);
    setError('');
    const load = async () => {
      try {
        const params = new URLSearchParams({ range, environment, status, search, limit: '25' });
        if (cursor) params.set('cursor', cursor);
        const response = await fetch(`/api/sessions?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.ok)
          throw Error(
            response.status === 400
              ? 'This page link expired. Return to the first page.'
              : 'Could not load sessions. Check the connection and retry.',
          );
        const page: SessionPage = await response.json();
        if (!cancelled) {
          setResult(page);
          setError('');
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [preview, token, range, environment, status, search, cursor, refresh]);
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
        <Badge>{preview ? 'EXAMPLE' : cursor ? 'BROWSING HISTORY' : '15s REFRESH'}</Badge>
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
                <th>PLAYER</th>
                <th>SESSION START</th>
                <th>LAST DURATION</th>
                <th>STATUS</th>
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
              : `${number(result?.total || 0)} matching visits · Page ${stack.length + 1}`}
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
                {preview ? 'EXAMPLE RECORD' : detail.environment.toUpperCase()}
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
export function Setup({
  preview,
  connected,
  navigate,
}: Props & { connected: boolean; navigate: (page: string) => void }) {
  const [step, setStep] = useState(0);
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [template, setTemplate] = useState('custom');
  const [feedback, setFeedback] = useState('');
  const templateEvents: Record<string, string[]> = {
    simulator: ['first_block', 'first_sell', 'first_upgrade', 'first_rebirth'],
    obby: ['first_checkpoint', 'first_stage_complete', 'first_finish'],
    tycoon: ['first_claim', 'first_purchase', 'first_floor'],
    trivia: [
      'first_round_started',
      'first_answer_submitted',
      'first_round_finished',
      'next_round_started',
    ],
    custom: ['gameplay_started', 'first_goal_completed', 'next_activity_started'],
  };
  const validUrl = (() => {
    try {
      return new URL(url).protocol === 'https:';
    } catch {
      return false;
    }
  })();
  const download = () => {
    if (!validUrl || !key.trim()) {
      setFeedback('Enter a valid HTTPS API address and ingestion key first.');
      return;
    }
    const configured = sdkSource
      .replace(
        'https://YOUR-SERVICE.onrender.com/api/events',
        url.replace(/\/$/, '') + '/api/events',
      )
      .replace(
        'REPLACE_WITH_INGEST_KEY',
        key.trim().replaceAll('\\', '\\\\').replaceAll('"', '\\"'),
      );
    const object = URL.createObjectURL(new Blob([configured], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = object;
    a.download = 'Analytics.server.luau';
    a.click();
    URL.revokeObjectURL(object);
    setFeedback('Script downloaded. Keep it in ServerScriptService.');
  };
  return (
    <>
      <div className="setup-progress">
        {['Install the SDK', 'Verify a session', 'Map your milestones'].map((label, i) => (
          <button key={label} className={step === i ? 'selected' : ''} onClick={() => setStep(i)}>
            <span>{i === 1 && connected ? <Icon name="check" size={14} /> : i + 1}</span>
            <div>
              <small>STEP 0{i + 1}</small>
              <strong>{label}</strong>
            </div>
            {i < 2 && <Icon name="arrow" size={15} />}
          </button>
        ))}
      </div>
      <div className="setup-layout">
        <Panel
          title={
            [
              'A small script. A direct connection.',
              'Make sure your signal arrives.',
              'Track the moments that matter.',
            ][step]
          }
          subtitle={
            [
              'Session tracking installs as one server script.',
              'Test the integration before trusting the numbers.',
              'Define your own milestones, or choose an optional genre template.',
            ][step]
          }
        >
          <div className="setup-body">
            {step === 0 ? (
              <>
                <div className="context-note compact">
                  <Icon name="shield" size={16} />
                  <span>
                    Use your game’s ingestion key. Never enter the Supabase password or dashboard
                    token here. Values stay in memory until you leave this page.
                  </span>
                </div>
                <label className="field">
                  Public API base URL
                  <input
                    type="url"
                    placeholder="https://your-service.onrender.com"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                  <small>Base address only, without /api/events. Deploy your API first.</small>
                </label>
                <label className="field">
                  Ingestion key
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="Your server-side INGEST_KEY"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  />
                </label>
                <div className="install-instructions">
                  <span>01</span>
                  <p>
                    Download the configured script and paste it into a{' '}
                    <strong>Script in ServerScriptService</strong>.
                  </p>
                  <span>02</span>
                  <p>
                    Enable <strong>Allow HTTP Requests</strong> in your experience’s Security
                    settings.
                  </p>
                  <span>03</span>
                  <p>
                    Set your server’s universe ID to this experience, publish, and join your game.
                  </p>
                </div>
                <button className="button primary" onClick={download}>
                  Download configured SDK <Icon name="arrow" size={15} />
                </button>
                {feedback && (
                  <p className="form-message" role="status">
                    {feedback}
                  </p>
                )}
              </>
            ) : step === 1 ? (
              <>
                <div className="verification">
                  <span className={`verification-icon ${connected && !preview ? 'success' : ''}`}>
                    <Icon name={connected && !preview ? 'check' : 'activity'} size={32} />
                  </span>
                  <h3>
                    {preview
                      ? 'Preview the connection flow'
                      : connected
                        ? 'Your first signal arrived.'
                        : 'Waiting for your first signal.'}
                  </h3>
                  <p>
                    {preview
                      ? 'Switch to Connected game to verify your own SDK installation.'
                      : connected
                        ? 'At least one session has been received in the selected environment. Open Live activity to inspect it.'
                        : 'Use Studio testing for Play tests, or Production for a published Roblox session. Then open Live activity and check for your player.'}
                  </p>
                  <button className="button" onClick={() => navigate('activity')}>
                    Open live activity <Icon name="arrow" size={14} />
                  </button>
                </div>
                <div className="definition">
                  <h3>No session yet?</h3>
                  <p>
                    Check Allow HTTP Requests, the API address, ingestion key, and universe ID.
                    Roblox cannot send to your computer’s localhost address.
                  </p>
                </div>
              </>
            ) : (
              <>
                <label className="field">
                  Your game’s starting point
                  <select value={template} onChange={(e) => setTemplate(e.target.value)}>
                    <option value="custom">Custom / any Roblox game</option>
                    <option value="trivia">Trivia / quiz</option>
                    <option value="simulator">Simulator / incremental</option>
                    <option value="obby">Obby / platformer</option>
                    <option value="tycoon">Tycoon</option>
                  </select>
                </label>
                <div className="context-note compact">
                  <Icon name="info" size={16} />
                  <span>
                    Milestone instrumentation is a planned SDK extension. These examples are a
                    design preview and cannot be used with the current session-only SDK.
                  </span>
                </div>
                {templateEvents[template].map((event, i) => (
                  <div className="milestone-guide" key={event}>
                    <div>
                      <span className="step-number">0{i + 1}</span>
                      <strong>{event.replaceAll('_', ' ')}</strong>
                      <Badge>PLANNED</Badge>
                    </div>
                    <code>Analytics:milestone(player, "{event}")</code>
                    <p>
                      Add after the server confirms the action succeeded. Count the first successful
                      occurrence per player.
                    </p>
                  </div>
                ))}
              </>
            )}
            {step < 2 && (
              <div className="setup-next">
                <button className="text-button" onClick={() => setStep(step + 1)}>
                  Next: {step === 0 ? 'verify collection' : 'choose milestones'}{' '}
                  <Icon name="arrow" size={14} />
                </button>
              </div>
            )}
          </div>
        </Panel>
        <div className="setup-side">
          <span className="eyebrow">A GOOD FIRST CONNECTION</span>
          <h2>
            Small steps.
            <br />
            Useful signals.
          </h2>
          <div>
            <Icon name="players" />
            <strong>Sessions, automatically</strong>
            <p>Joins, leaves, and periodic heartbeats with retries.</p>
          </div>
          <div>
            <Icon name="shield" />
            <strong>Server-side by design</strong>
            <p>Keep credentials and authoritative game events on the server.</p>
          </div>
          <div>
            <Icon name="journey" />
            <strong>Your game, your milestones</strong>
            <p>Start with a few meaningful actions, then build your journey.</p>
          </div>
        </div>
      </div>
    </>
  );
}
export function Settings({
  game,
  workspace,
  setGame,
  setWorkspace,
  token,
  setToken,
}: {
  game: string;
  workspace: string;
  setGame: (v: string) => void;
  setWorkspace: (v: string) => void;
  token: string;
  setToken: (v: string) => void;
}) {
  const [tab, setTab] = useState('workspace');
  const [gameInput, setGameInput] = useState(game);
  const [workspaceInput, setWorkspaceInput] = useState(workspace);
  const [tokenInput, setTokenInput] = useState('');
  const [message, setMessage] = useState('');
  return (
    <>
      <div className="page-tabs" role="group" aria-label="Settings section">
        {['workspace', 'connection', 'data & storage'].map((t) => (
          <button
            key={t}
            className={tab === t ? 'active' : ''}
            onClick={() => {
              setTab(t);
              setMessage('');
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'workspace' ? (
        <Panel
          title="Your workspace"
          subtitle="Personal display preferences saved on this browser. This deployment connects to one universe configured on the server."
        >
          <form
            className="settings-form"
            onSubmit={(e) => {
              e.preventDefault();
              setGame(gameInput.trim());
              setWorkspace(workspaceInput.trim());
              localStorage.setItem('signal-game', gameInput.trim());
              localStorage.setItem('signal-workspace', workspaceInput.trim());
              setMessage('Display preferences saved on this browser.');
            }}
          >
            <label className="field">
              Studio name
              <input
                required
                maxLength={40}
                value={workspaceInput}
                onChange={(e) => setWorkspaceInput(e.target.value)}
              />
            </label>
            <label className="field">
              Game display name
              <input
                required
                maxLength={60}
                value={gameInput}
                onChange={(e) => setGameInput(e.target.value)}
              />
              <small>This label does not change the universe ID configured on the server.</small>
            </label>
            <button className="button primary">Save preferences</button>
          </form>
        </Panel>
      ) : tab === 'connection' ? (
        <Panel
          title="Dashboard connection"
          subtitle="Private dashboard access. This token reads analytics; use a separate ingestion key in your Roblox script."
        >
          <form
            className="settings-form"
            onSubmit={(e) => {
              e.preventDefault();
              sessionStorage.setItem('dashboard-token', tokenInput);
              setToken(tokenInput);
              setTokenInput('');
              setMessage('Dashboard token updated for this browser session.');
            }}
          >
            <Badge tone={token ? 'green' : 'neutral'}>
              {token ? 'TOKEN CONFIGURED' : 'NOT CONFIGURED'}
            </Badge>
            <label className="field">
              Replace dashboard token
              <input
                required
                type="password"
                autoComplete="off"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="DASHBOARD_TOKEN from your server"
              />
            </label>
            <div className="button-row">
              <button className="button primary">Update connection</button>
              {token && (
                <button
                  className="button"
                  type="button"
                  onClick={() => {
                    sessionStorage.removeItem('dashboard-token');
                    setToken('');
                    setMessage('Dashboard disconnected.');
                  }}
                >
                  Disconnect
                </button>
              )}
            </div>
            <p className="muted">
              Stored in sessionStorage until this browser session ends. Use this dashboard only for
              your own games. Never publish the token in a portfolio demo.
            </p>
          </form>
        </Panel>
      ) : (
        <>
          <Panel
            title="Data retention"
            subtitle="Current server policy. These are storage rules, not paid allowances."
          >
            <div className="explanation">
              <p>
                <strong>Session details:</strong> 90 days. <strong>Retry receipts:</strong> 2 days.
                The running server performs a bounded cleanup once per hour.
              </p>
              <p>
                Cleanup does not run while the service is asleep. Backlogs can take multiple passes
                to drain. Changes to retention require a server change.
              </p>
            </div>
          </Panel>
          <Panel
            title="Infrastructure capacity"
            subtitle="No capacity estimate is presented as measured usage."
          >
            <div className="explanation">
              <p>
                Check database storage and outbound traffic in your hosting dashboards. This app
                does not yet report those measurements.
              </p>
              <p>
                A personal deployment still needs capacity planning. No CCU limit has been validated
                by load testing.
              </p>
              <a className="text-button" href="#project">
                View project status and roadmap <Icon name="arrow" size={14} />
              </a>
            </div>
          </Panel>
        </>
      )}
      {message && (
        <div className="save-toast" role="status">
          <Icon name="check" size={16} />
          {message}
        </div>
      )}
    </>
  );
}
