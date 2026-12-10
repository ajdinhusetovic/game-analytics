import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Environment, Game, Overview, Range, User } from '../shared/contracts';
import { api } from './api';
import { AuthScreen } from './auth/AuthScreen';
import { Empty, Icon, Panel } from './components/ui';
import { sampleOverview } from './data/sample';
import { useOverview } from './hooks/useOverview';
import { GameStrip } from './layout/GameStrip';
import { Sidebar } from './layout/Sidebar';
import { currentPage, navigate, pageInfo, type PageId } from './navigation';
import { ActivityPage } from './pages/ActivityPage';
import { ConnectPage } from './pages/ConnectPage';
import { GamesPage } from './pages/GamesPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectPage } from './pages/ProjectPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { SettingsPage } from './pages/SettingsPage';
import { AlertPreview } from './previews/insights';
import { Journey } from './previews/Journey';
import { Releases } from './previews/Releases';
import { Retention } from './previews/Retention';
import { useWorkspace, WorkspaceContext, type Workspace } from './workspace';

const SELECTED_GAME = 'signal-game';
const PREVIEW = 'signal-preview';

/** Pages that show the selected game's live overview data. */
const LIVE_PAGES: PageId[] = ['overview', 'activity', 'connect'];

const storage = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage can be unavailable (private mode); preferences then last for this visit.
    }
  },
};

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [games, setGames] = useState<Game[]>([]);
  const [gameId, setGameId] = useState<string | null>(() => storage.get(SELECTED_GAME));
  const [issuedKeys, setIssuedKeys] = useState<Record<string, string>>({});
  const [preview, setPreviewState] = useState(() => storage.get(PREVIEW) === 'true');
  const [environment, setEnvironment] = useState<Environment>('production');
  const [range, setRange] = useState<Range>('24h');
  const [page, setPage] = useState(currentPage);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    api
      .me()
      .then((result) => setUser(result.user))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setPage(currentPage());
      setMenuOpen(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setPreview = useCallback((value: boolean) => {
    setPreviewState(value);
    storage.set(PREVIEW, String(value));
  }, []);

  const selectGame = useCallback((id: string) => {
    setGameId(id);
    storage.set(SELECTED_GAME, id);
  }, []);

  const reloadGames = useCallback(
    async (selectId?: string) => {
      const result = await api.games();
      setGames(result.games);
      if (selectId) selectGame(selectId);
    },
    [selectGame],
  );

  useEffect(() => {
    if (user) void reloadGames().catch(() => setGames([]));
  }, [user, reloadGames]);

  const game = games.find((item) => item.id === gameId) ?? games[0] ?? null;
  const live = useOverview(
    game?.id ?? null,
    environment,
    range,
    !preview && LIVE_PAGES.includes(page),
    page,
  );

  const workspace = useMemo<Workspace>(
    () => ({
      user: user ?? null,
      games,
      game,
      selectGame,
      reloadGames,
      issuedKeys,
      rememberKey: (id, key) => setIssuedKeys((keys) => ({ ...keys, [id]: key })),
      preview,
      setPreview,
      environment,
      range,
      signOut: async () => {
        await api.logout().catch(() => undefined);
        setUser(null);
        setGames([]);
        setIssuedKeys({});
        setPreview(false);
      },
    }),
    [
      user,
      games,
      game,
      selectGame,
      reloadGames,
      issuedKeys,
      preview,
      setPreview,
      environment,
      range,
    ],
  );

  if (user === undefined) return <div className="auth-screen" aria-busy="true" />;

  if (!user && !preview) {
    return (
      <AuthScreen
        onSignedIn={(signedIn) => {
          setUser(signedIn);
          setPreview(false);
          navigate('overview');
        }}
        onDemo={() => setPreview(true)}
      />
    );
  }

  const info = pageInfo(page);
  const [eyebrow, title, description] = info.heading;
  const example = preview ? sampleOverview(range) : null;
  const data = example ?? live.data;

  return (
    <WorkspaceContext.Provider value={workspace}>
      <div className="app">
        <Sidebar page={page} open={menuOpen} />
        {menuOpen && (
          <button
            aria-label="Close navigation"
            className="menu-scrim"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <div className="main">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-button mobile-menu"
                aria-label="Toggle navigation"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
              >
                <Icon name="menu" />
              </button>
              <span>{user?.username ?? 'Example studio'}</span>
              <span className="slash">/</span>
              <strong>{info.name}</strong>
            </div>
            <div className="topbar-right">
              <span className="roblox-mark" />
              Roblox
              <span className="vertical-line" />
              {user ? (
                <button className="text-button" onClick={() => void workspace.signOut()}>
                  Sign out
                </button>
              ) : (
                <button className="text-button" onClick={() => setPreview(false)}>
                  Sign in
                </button>
              )}
              <span className="account-avatar">{(user?.username ?? 'E')[0].toUpperCase()}</span>
            </div>
          </header>
          <main>
            <GameStrip page={page} />
            {preview && page !== 'project' && (
              <div className="preview-banner">
                <Icon name="info" size={16} />
                <span>
                  <strong>Example workspace.</strong> All players, releases, and results shown here
                  are fictional. Explore the interface without exposing live player data.
                </span>
                <button onClick={() => setPreview(false)}>
                  {user ? 'Use my games' : 'Sign in'} <Icon name="arrow" size={13} />
                </button>
              </div>
            )}
            <div className="page-heading">
              <div>
                <p className="eyebrow">{eyebrow}</p>
                <h1>{title}</h1>
                <p className="page-description">{description}</p>
              </div>
              {info.filters && (
                <div className="filters">
                  <label>
                    <span>ENVIRONMENT</span>
                    <select
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value as Environment)}
                    >
                      <option value="production">Production</option>
                      <option value="studio">Studio testing</option>
                    </select>
                  </label>
                  {info.filters === 'environment+range' && (
                    <label>
                      <span>DATE RANGE · UTC</span>
                      <select value={range} onChange={(e) => setRange(e.target.value as Range)}>
                        <option value="24h">Last 24 hours</option>
                        <option value="7d">Last 7 days</option>
                        <option value="30d">Last 30 days</option>
                      </select>
                    </label>
                  )}
                </div>
              )}
            </div>
            {!preview && live.error && LIVE_PAGES.includes(page) && (
              <div className="error-banner" role="alert">
                <Icon name="info" />
                {live.error}
              </div>
            )}
            <PageContent
              page={page}
              data={data}
              loading={live.loading}
              hasGame={Boolean(game)}
              previousAverageSeconds={
                example
                  ? example.previousAverageSeconds
                  : (live.data?.previous.averageSeconds ?? undefined)
              }
            />
            <footer>
              <span>
                <span className="footer-logo">SIGNAL</span> Built for the people who build games.
              </span>
              <span>
                {preview
                  ? 'EXAMPLE DATA'
                  : !LIVE_PAGES.includes(page)
                    ? 'PRIVATE WORKSPACE'
                    : live.data?.lastReceivedAt
                      ? 'RECEIVING DATA'
                      : 'AWAITING DATA'}
                <span className="footer-separator">/</span>PERSONAL PROJECT
              </span>
            </footer>
          </main>
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}

function PageContent({
  page,
  data,
  loading,
  hasGame,
  previousAverageSeconds,
}: {
  page: PageId;
  data: Overview | null;
  loading: boolean;
  hasGame: boolean;
  previousAverageSeconds?: number;
}) {
  const { user, preview, setPreview, range, environment } = useWorkspace();
  const previewProps = { preview, onPreview: () => setPreview(true), range, environment };
  const needsGame = !preview && !hasGame;

  switch (page) {
    case 'overview':
      if (needsGame) return <NoGame />;
      return data ? (
        <OverviewPage
          data={data}
          preview={preview}
          range={range}
          previousAverageSeconds={previousAverageSeconds}
        />
      ) : (
        <Panel>
          <Empty title={loading ? 'Loading your game…' : 'Waiting for data.'}>
            Reports refresh every 15 seconds.
          </Empty>
        </Panel>
      );
    case 'activity':
      return needsGame ? <NoGame /> : <ActivityPage data={data} />;
    case 'connect':
      return <ConnectPage connected={Boolean(data?.lastReceivedAt)} />;
    case 'journey':
      return <Journey {...previewProps} />;
    case 'releases':
      return <Releases {...previewProps} />;
    case 'retention':
      return <Retention {...previewProps} />;
    case 'sales':
      return <PurchasesPage {...previewProps} />;
    case 'alerts':
      return preview ? (
        <AlertPreview />
      ) : (
        <Panel>
          <Empty title="Alerts are planned." onPreview={previewProps.onPreview}>
            Explore the example workspace to simulate alert rules and scheduled reports.
          </Empty>
        </Panel>
      );
    case 'games':
      return user ? <GamesPage /> : <SignInRequired />;
    case 'settings':
      return user ? <SettingsPage /> : <SignInRequired />;
    case 'project':
      return <ProjectPage />;
  }
}

function NoGame() {
  return (
    <Panel>
      <Empty title="Register your first game." icon="releases">
        Add a Roblox experience to get its ingestion key and script.{' '}
        <a href="#games">Register a game →</a>
      </Empty>
    </Panel>
  );
}

function SignInRequired() {
  const { setPreview } = useWorkspace();
  return (
    <Panel>
      <Empty title="Sign in to manage your games." icon="shield">
        The example workspace doesn’t have an account.{' '}
        <button className="text-button" onClick={() => setPreview(false)}>
          Sign in →
        </button>
      </Empty>
    </Panel>
  );
}
