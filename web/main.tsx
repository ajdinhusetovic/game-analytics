import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Overview } from '../shared/contracts';
import { Icon, Badge, Panel, Empty, Metric, Chart, duration, number } from './ui';
import { sampleOverview, steps } from './sample';
import { Journey, Releases, Retention, Activity, Setup, Settings } from './pages';
import './style.css';
import { PurchaseAnalysis, AlertPreview } from './insights';
import { ProjectStatus } from './project';
import { ShopStats } from './shop';
const pages = [
  { id: 'overview', name: 'Overview', icon: 'overview', group: 'YOUR GAME' },
  { id: 'activity', name: 'Live activity', icon: 'activity' },
  { id: 'setup', name: 'Connect your game', icon: 'setup' },
  { id: 'journey', name: 'Player journey', icon: 'journey', group: 'DESIGN PREVIEWS' },
  { id: 'releases', name: 'Releases', icon: 'releases' },
  { id: 'retention', name: 'Retention', icon: 'retention' },
  { id: 'sales', name: 'Purchases', icon: 'activity' },
  { id: 'alerts', name: 'Alerts & reports', icon: 'bolt' },
  { id: 'project', name: 'Project & roadmap', icon: 'setup', group: 'WORKSPACE' },
  { id: 'settings', name: 'Settings', icon: 'settings' },
];
const plannedPages = ['journey', 'releases', 'retention', 'sales', 'alerts'];
const titles: Record<string, [string, string, string]> = {
  sales: [
    'FROM OFFER TO PURCHASE',
    'Your game’s purchases.',
    'Track recorded purchases and understand the steps that lead to them.',
  ],
  alerts: [
    'LET YOUR GAME KEEP YOU INFORMED',
    'Stay in the loop.',
    'Monitor the metrics that matter and get a regular briefing.',
  ],
  project: [
    'BUILT. MEASURED. UNDERSTOOD.',
    'A personal game observatory.',
    'A working collection pipeline, honest examples, and a focused engineering roadmap.',
  ],
  overview: [
    'YOUR GAME. IN FOCUS.',
    'Mission control.',
    'Your players have a story. Find the next chapter worth improving.',
  ],
  journey: [
    'FROM FIRST JOIN TO FIRST WIN',
    'Every step matters.',
    'Understand where new players make progress—and where they stop.',
  ],
  releases: [
    'SHIP. MEASURE. ITERATE.',
    'Make every update count.',
    'Compare releases and find the changes worth investigating.',
  ],
  retention: [
    'GIVE THEM A REASON TO RETURN',
    'The next visit matters.',
    'See which first-time players come back to your game.',
  ],
  activity: [
    'A DIRECT LINE TO YOUR GAME',
    'Watch the signal.',
    'Inspect recent sessions and verify your collection is working.',
  ],
  setup: [
    'YOUR FIRST SIGNAL STARTS HERE',
    'Connect. Play. Learn.',
    'Get your Roblox game talking to your developer workspace.',
  ],
  settings: [
    'MAKE IT YOUR WORKSPACE',
    'Behind the scenes.',
    'Manage your workspace preferences, connection, and collection capacity.',
  ],
};
function route() {
  const hash = location.hash.slice(1);
  const name = hash === 'pro' ? 'project' : hash;
  return pages.some((p) => p.id === name) ? name : 'overview';
}
function App() {
  const [page, setPage] = useState(route);
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState(() => localStorage.getItem('signal-preview') !== 'false');
  const [environment, setEnvironment] = useState('production');
  const [range, setRange] = useState('24h');
  const [token, setToken] = useState(() => sessionStorage.getItem('dashboard-token') || '');
  const [input, setInput] = useState('');
  const [live, setLive] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [game, setGame] = useState(() => localStorage.getItem('signal-game') || 'My Roblox game');
  const [workspace, setWorkspace] = useState(
    () => localStorage.getItem('signal-workspace') || 'My studio',
  );
  useEffect(() => {
    const change = () => {
      setPage(route());
      setMenu(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    localStorage.setItem('signal-preview', String(preview));
    if (!preview) setRange('24h');
  }, [preview]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLive(null);
    setError('');
    if (!token || preview || page === 'project') return;
    setLoading(true);
    const load = async () => {
      try {
        const response = await fetch(`/api/overview?environment=${environment}&range=${range}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.ok)
          throw Error(
            response.status === 401
              ? 'The dashboard token was not accepted. Update it in Settings.'
              : 'Could not reach your analytics service. Try again shortly.',
          );
        const result = await response.json();
        if (!cancelled) {
          setLive(result);
          setError('');
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(load, 15000);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
    };
  }, [token, environment, preview, range, page]);
  const example = preview ? sampleOverview(range) : null;
  const data = example || live;
  const [eyebrow, title, subtitle] = titles[page];
  const navigate = (id: string) => {
    location.hash = id;
  };
  const shared = { preview, onPreview: () => setPreview(true), range, environment };
  return (
    <div className="app">
      <aside className={menu ? 'sidebar open' : 'sidebar'}>
        <a className="brand" href="#overview">
          <span className="brand-icon">
            <Icon name="activity" size={24} />
          </span>
          <span>
            SIGNAL<span className="brand-beta">ALPHA</span>
            <small>GAME INTELLIGENCE</small>
          </span>
        </a>
        <div className="workspace-card">
          <div className="workspace-avatar">{workspace[0]?.toUpperCase() || 'S'}</div>
          <span>
            {workspace}
            <small>Personal workspace</small>
          </span>
          <Icon name="down" size={12} />
        </div>
        <nav aria-label="Main navigation">
          {pages.map((p) => (
            <React.Fragment key={p.id}>
              {p.group && <p className="nav-label">{p.group}</p>}
              <a
                href={`#${p.id}`}
                className={`nav-link ${page === p.id ? 'active' : ''}`}
                aria-current={page === p.id ? 'page' : undefined}
              >
                <Icon name={p.icon} size={17} />
                {p.name}
                {plannedPages.includes(p.id) && <span className="preview-nav-tag">PREVIEW</span>}
                {p.id === 'setup' && <span className="nav-counter">3</span>}
              </a>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebar-note">
          <Icon name="bolt" />
          <strong>Build something they return to.</strong>
          <p>A better next release starts with a little more understanding.</p>
        </div>
        <div className="sidebar-footer">
          <span className="status-dot" />
          Personal project<span>v0.3</span>
        </div>
      </aside>
      {menu && (
        <button
          aria-label="Close navigation"
          className="menu-scrim"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Toggle navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Icon name="menu" />
            </button>
            <span>{workspace}</span>
            <span className="slash">/</span>
            <strong>{pages.find((p) => p.id === page)?.name}</strong>
          </div>
          <div className="topbar-right">
            <span className="roblox-mark" />
            Roblox
            <span className="vertical-line" />
            <span className="account-avatar">{workspace[0]?.toUpperCase()}</span>
          </div>
        </header>
        <main>
          <div className="game-strip">
            <div className="game-avatar">
              <Icon name="releases" size={21} />
            </div>
            <div>
              <strong>
                {page === 'project'
                  ? 'Signal · personal analytics'
                  : preview
                    ? 'Example Roblox game'
                    : game}
              </strong>
              <span>
                {page === 'project'
                  ? 'Implementation status and engineering roadmap'
                  : preview
                    ? 'Roblox experience · fictional data'
                    : 'Roblox experience'}
              </span>
            </div>
            {page === 'project' ? (
              <Badge tone="blue">PERSONAL PROJECT</Badge>
            ) : (
              <div className="source-switch" role="group" aria-label="Data source">
                <button className={!preview ? 'selected' : ''} onClick={() => setPreview(false)}>
                  <span className="status-dot" />
                  Connected game
                </button>
                <button className={preview ? 'selected' : ''} onClick={() => setPreview(true)}>
                  Example workspace
                </button>
              </div>
            )}
          </div>

          {preview && page !== 'project' && (
            <div className="preview-banner">
              <Icon name="info" size={16} />
              <span>
                <strong>Example workspace.</strong> All players, releases, and results shown here
                are fictional. Explore the interface without exposing live player data.
              </span>
              <button onClick={() => setPreview(false)}>
                Use my game <Icon name="arrow" size={13} />
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <p className="eyebrow">{eyebrow}</p>
              <h1>{title}</h1>
              <p className="page-description">{subtitle}</p>
            </div>
            {!['setup', 'settings', 'project'].includes(page) && (
              <div className="filters">
                <label>
                  <span>ENVIRONMENT</span>
                  <select value={environment} onChange={(e) => setEnvironment(e.target.value)}>
                    <option value="production">Production</option>
                    <option value="studio">Studio testing</option>
                  </select>
                </label>
                {['overview', 'journey', 'activity'].includes(page) && (
                  <label>
                    <span>DATE RANGE · UTC</span>
                    <select value={range} onChange={(e) => setRange(e.target.value)}>
                      <option value="24h">Last 24 hours</option>
                      <option value="7d">Last 7 days</option>
                      <option value="30d">Last 30 days</option>
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
          {page !== 'project' && !preview && live?.mode === 'demo' && (
            <div className="preview-banner">
              <Icon name="info" />
              <span>
                The server uses temporary in-memory storage. Received sessions reset on restart;
                configure PostgreSQL for durable collection.
              </span>
            </div>
          )}
          {page !== 'project' && error && !preview && (
            <div className="error-banner" role="alert">
              <Icon name="info" />
              {error}
              <button className="text-button" onClick={() => navigate('settings')}>
                Update connection
              </button>
            </div>
          )}
          {!preview && !token && !['setup', 'settings', 'project'].includes(page) ? (
            <Panel>
              <div className="connect-state">
                <Icon name="shield" size={30} />
                <h2>Connect to your private dashboard</h2>
                <p>
                  Use the dashboard token from your server configuration. Your database password
                  stays on the server.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sessionStorage.setItem('dashboard-token', input);
                    setToken(input);
                  }}
                >
                  <label>
                    Dashboard token
                    <input
                      type="password"
                      required
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                  <button className="button primary">
                    Connect dashboard <Icon name="arrow" size={14} />
                  </button>
                </form>
              </div>
            </Panel>
          ) : (
            <>
              {page === 'overview' &&
                (data ? (
                  <OverviewPage
                    data={data}
                    preview={preview}
                    range={range}
                    navigate={navigate}
                    previousAverageSeconds={
                      preview
                        ? example?.previousAverageSeconds
                        : (live?.previous.averageSeconds ?? undefined)
                    }
                  />
                ) : (
                  <Panel>
                    <Empty
                      title={loading ? 'Loading your game…' : 'Your workspace is ready.'}
                      onPreview={() => setPreview(true)}
                    >
                      Connect your dashboard to load player activity.
                    </Empty>
                  </Panel>
                ))}
              {page === 'sales' && <PurchasesPage preview={preview} />}{' '}
              {page === 'alerts' &&
                (preview ? (
                  <AlertPreview />
                ) : (
                  <Panel>
                    <Empty title="Alerts are planned." onPreview={() => setPreview(true)}>
                      Explore the example workspace to simulate alert rules and scheduled reports.
                    </Empty>
                  </Panel>
                ))}{' '}
              {page === 'project' && <ProjectStatus />}
              {page === 'journey' && <Journey {...shared} />}
              {page === 'releases' && <Releases {...shared} />}
              {page === 'retention' && <Retention {...shared} />}
              {page === 'activity' && <Activity {...shared} data={data} token={token} />}
              {page === 'setup' && (
                <Setup {...shared} connected={Boolean(live?.lastReceivedAt)} navigate={navigate} />
              )}
              {page === 'settings' && (
                <Settings
                  game={game}
                  workspace={workspace}
                  setGame={setGame}
                  setWorkspace={setWorkspace}
                  token={token}
                  setToken={setToken}
                />
              )}
            </>
          )}
          <footer>
            <span>
              <span className="footer-logo">SIGNAL</span> Built for the people who build games.
            </span>
            <span>
              {page === 'project'
                ? 'PROJECT NOTES'
                : preview
                  ? 'EXAMPLE DATA'
                  : live
                    ? 'DATABASE CONNECTED'
                    : 'AWAITING CONNECTION'}
              <span className="footer-separator">/</span>PERSONAL PROJECT
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
function OverviewPage({
  data,
  preview,
  range,
  navigate,
  previousAverageSeconds,
}: {
  data: Overview;
  preview: boolean;
  range: string;
  navigate: (id: string) => void;
  previousAverageSeconds?: number;
}) {
  const periodLabel =
    range === '7d' ? 'last 7 days' : range === '30d' ? 'last 30 days' : 'last 24 hours';
  const comparisonLabel =
    range === '7d' ? 'previous 7 days' : range === '30d' ? 'previous 30 days' : 'previous 24 hours';
  const averageDelta =
    data.averageSeconds !== null && previousAverageSeconds !== undefined
      ? Math.round(data.averageSeconds - previousAverageSeconds)
      : null;
  const [tab, setTab] = useState('activity');
  const activityValues = data.trend.map((t) => t.joins);
  const hasData = activityValues.some((v) => v > 0);
  return (
    <>
      {!preview && data.quality?.partial && (
        <div className="context-note">
          <Icon name="info" />
          <div>
            <strong>Partial history</strong>
            <p>
              {data.quality.reasons.join(' ')} Reports describe received data; untracked gameplay is
              not assumed to be zero.
            </p>
          </div>
        </div>
      )}
      {!preview && (
        <div className="collection-freshness">
          <span>Report as of {new Date(data.generatedAt).toLocaleTimeString()}</span>
          <span>
            Last gameplay:{' '}
            {data.lastEventAt ? new Date(data.lastEventAt).toLocaleString() : 'Not received'}
          </span>
          <span>
            Last upload:{' '}
            {data.lastReceivedAt ? new Date(data.lastReceivedAt).toLocaleString() : 'Not received'}
          </span>
        </div>
      )}
      <div className="section-label">
        <span className="status-dot" />
        {preview
          ? 'Example performance snapshot'
          : data.lastReceivedAt
            ? 'Player activity received'
            : 'Database ready · waiting for your game'}
        <span>
          {preview
            ? 'Illustrative comparisons'
            : `Updates every 15 seconds · ${data.completedSessions} completed visits`}
        </span>
      </div>
      <div className="metric-grid">
        <Metric
          label="Live players"
          value={number(data.livePlayers)}
          icon="players"
          detail="Estimated now · last 2 minutes"
        />
        <Metric
          label="Average session"
          value={duration(data.averageSeconds)}
          detail={`Completed visits · ${periodLabel}`}
          change={
            averageDelta !== null
              ? `${averageDelta >= 0 ? '+' : ''}${averageDelta}s vs. ${comparisonLabel}`
              : undefined
          }
        />
        <Metric
          label="Median session"
          value={duration(data.medianSeconds)}
          detail={`Typical completed visit · ${periodLabel}`}
        />
        <Metric
          label="Early departures"
          value={
            data.shortSessionPercent === null ? '—' : `${data.shortSessionPercent.toFixed(1)}%`
          }
          icon="arrow"
          detail={`Under 1 min · ${periodLabel}`}
        />
      </div>
      <div className="overview-grid">
        <Panel
          title="Player activity"
          subtitle="Every new session is another chance to get it right."
          action={
            <Badge tone="blue">
              {range === '24h' ? '24 HOURS' : range === '7d' ? '7 DAYS' : '30 DAYS'}
            </Badge>
          }
        >
          <div className="chart-tabs" role="group" aria-label="Chart metric">
            <button
              className={tab === 'activity' ? 'active' : ''}
              onClick={() => setTab('activity')}
            >
              Session starts
            </button>
            <button
              className={tab === 'duration' ? 'active' : ''}
              onClick={() => setTab('duration')}
            >
              Session length
            </button>
          </div>
          {tab === 'activity' ? (
            <Chart
              values={activityValues}
              labels={data.trend.map((t) =>
                range === '24h'
                  ? new Date(t.hour).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'UTC',
                    }) + ' UTC'
                  : new Date(t.hour).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      timeZone: 'UTC',
                    }),
              )}
              empty={!hasData}
            />
          ) : (
            <div className="duration-breakdown">
              <div>
                <strong>{duration(data.averageSeconds)}</strong>
                <span>Average</span>
              </div>
              <div>
                <strong>{duration(data.medianSeconds)}</strong>
                <span>Median</span>
              </div>
              <p>
                Calculated from {number(data.completedSessions)} completed visits in the{' '}
                {periodLabel}. Active and interrupted visits are excluded.
              </p>
            </div>
          )}
          <div className="chart-caption">
            <span>{number(data.completedSessions)} completed visits</span>
            <button className="text-button" onClick={() => navigate('activity')}>
              Inspect activity <Icon name="arrow" size={13} />
            </button>
          </div>
        </Panel>
        <Panel className="release-spotlight">
          <div className="spotlight-top">
            <span className="eyebrow">RELEASE TRACKING · PREVIEW</span>
            <Icon name="flag" size={20} />
          </div>
          {preview ? (
            <>
              <Badge tone="blue">v1.4.2 · EXAMPLE</Badge>
              <h2>Gameplay update</h2>
              <p>Compare session length, early departures, and returning players.</p>
              <div className="release-mini">
                <span>
                  Average session
                  <strong>
                    12m 14s <small>+53s</small>
                  </strong>
                </span>
                <span>
                  Early departures
                  <strong>
                    12.4% <small>−3.8 pp</small>
                  </strong>
                </span>
              </div>
              <button className="button full" onClick={() => navigate('releases')}>
                Investigate this release <Icon name="arrow" size={14} />
              </button>
              <small className="muted">
                First 24 hours after release · independent of date filter. An observed difference,
                not proof of cause.
              </small>
            </>
          ) : (
            <>
              <h2>
                Your next update,
                <br />
                with more clarity.
              </h2>
              <p>Version comparisons will appear here when release tracking is connected.</p>
              <button className="button" onClick={() => navigate('setup')}>
                View setup <Icon name="arrow" size={14} />
              </button>
            </>
          )}
        </Panel>
      </div>
      {preview && (
        <div className="analysis-overview-tools">
          <div className="section-heading">
            <div>
              <Badge tone="purple">EXAMPLE INVESTIGATIONS</Badge>
              <h2>Keep an eye on every change.</h2>
            </div>
          </div>
          <div className="insight-grid">
            <button className="insight-card" onClick={() => navigate('journey')}>
              <Badge tone="purple">EXAMPLE · GAMEPLAY</Badge>
              <h3>First goal completion fell 8 pp.</h3>
              <p>
                52% reached the first goal in v1.4.2, compared with 60% in v1.4.1. Inspect the
                changed steps.
              </p>
              <span className="insight-link">
                Investigate gameplay <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('releases')}>
              <Badge tone="purple">EXAMPLE · RELEASE ANALYSIS</Badge>
              <h3>Connect purchases to your updates.</h3>
              <p>
                Use saved release comparisons to investigate changes in recorded buying behavior.
              </p>
              <span className="insight-link">
                Compare release results <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('alerts')}>
              <Badge tone="purple">EXAMPLE · AUTOMATION</Badge>
              <h3>Your rules. Your weekly briefing.</h3>
              <p>Try a conversion threshold and a scheduled report in the interactive demo.</p>
              <span className="insight-link">
                Manage alerts & reports <Icon name="arrow" size={14} />
              </span>
            </button>
          </div>
          <p className="muted">
            Fictional release observations use their own windows, independently of the Overview date
            range.
          </p>
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="eyebrow">UNDERSTAND YOUR ROBLOX GAME</span>
          <h2>Explore your game</h2>
        </div>
        <Badge>{preview ? 'WORKSPACE SHORTCUTS' : 'GETTING STARTED'}</Badge>
      </div>
      <div className="insight-grid">
        {preview ? (
          <>
            <button className="insight-card" onClick={() => navigate('journey')}>
              <span className="insight-symbol amber">
                <Icon name="journey" />
              </span>
              <Badge tone="amber">YOUR JOURNEYS</Badge>
              <h3>Track what matters in your game.</h3>
              <p>Define your own milestones, then measure how players move between them.</p>
              <span className="insight-link">
                Explore player journey <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('releases')}>
              <span className="insight-symbol blue">
                <Icon name="releases" />
              </span>
              <Badge tone="blue">RELEASE SIGNAL</Badge>
              <h3>Compare your releases.</h3>
              <p>Completed visits average 53 seconds longer than the previous example release.</p>
              <span className="insight-link">
                Compare releases <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('retention')}>
              <span className="insight-symbol purple">
                <Icon name="retention" />
              </span>
              <Badge tone="purple">RETURNING PLAYERS</Badge>
              <h3>See who comes back.</h3>
              <p>Explore eligible cohorts and see how many first-time players return.</p>
              <span className="insight-link">
                View retention <Icon name="arrow" size={14} />
              </span>
            </button>
          </>
        ) : (
          <Panel className="wide">
            <Empty title="Start with one real session." icon="bolt">
              Connect your Roblox script, then play your game to verify collection.{' '}
              <a href="#setup">Open setup →</a>
            </Empty>
          </Panel>
        )}
      </div>
      {!preview && (
        <div className="context-note">
          <Icon name="info" />
          <span>
            {number(data.activeSessions)} active and {number(data.interruptedSessions)} interrupted
            visits started in this period. Neither is included in average duration. Long-running
            active visits may also count toward live players.
          </span>
        </div>
      )}
      <Panel
        title="Your player journey"
        subtitle="Example milestones. Choose the actions and goals that fit your game."
        action={
          <button className="text-button" onClick={() => navigate('journey')}>
            View journey <Icon name="arrow" size={14} />
          </button>
        }
      >
        {preview ? (
          <div className="mini-journey">
            {steps.map((step, i) => (
              <React.Fragment key={step.id}>
                <button onClick={() => navigate('journey')}>
                  <span className="step-number">0{i + 1}</span>
                  <strong>{number(step.count)}</strong>
                  <span>{step.name}</span>
                  <small>{((step.count / steps[0].count) * 100).toFixed(0)}% of new players</small>
                </button>
                {i < steps.length - 1 && <Icon name="arrow" size={15} />}
              </React.Fragment>
            ))}
          </div>
        ) : (
          <Empty title="Make your milestones visible." icon="journey">
            Guided gameplay instrumentation is next. Preview the journey to explore the planned
            experience.
          </Empty>
        )}
      </Panel>
    </>
  );
}
function PurchasesPage({ preview }: { preview: boolean }) {
  if (!preview)
    return (
      <Panel>
        <Empty title="Purchase collection is planned.">
          Switch to the example workspace to explore item statistics and purchase funnels with
          fictional data.
        </Empty>
      </Panel>
    );
  return (
    <>
      <ShopStats />
      <PurchaseAnalysis />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
