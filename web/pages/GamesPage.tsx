import { useState, type FormEvent } from 'react';
import type { Game } from '../../shared/contracts';
import { api } from '../api';
import { KeyReveal } from '../components/KeyReveal';
import { Badge, Empty, Icon, Panel } from '../components/ui';
import { navigate } from '../navigation';
import { useWorkspace } from '../workspace';

/** Register games, issue and rotate their ingestion keys, rename or delete them. */
export function GamesPage() {
  const { games, issuedKeys, reloadGames } = useWorkspace();

  return (
    <div className="stack">
      <RegisterGame />
      <Panel
        title="Registered games"
        subtitle="Each game has its own ingestion key and can only upload to its own universe."
      >
        {games.length ? (
          <div className="game-list">
            {games.map((game) => (
              <GameRow
                key={game.id}
                game={game}
                issuedKey={issuedKeys[game.id]}
                onChanged={reloadGames}
              />
            ))}
          </div>
        ) : (
          <Empty title="No games yet." icon="releases">
            Register your first Roblox experience above to get its ingestion key.
          </Empty>
        )}
      </Panel>
    </div>
  );
}

function RegisterGame() {
  const { reloadGames, rememberKey } = useWorkspace();
  const [name, setName] = useState('');
  const [universeId, setUniverseId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { game, ingestKey } = await api.createGame(name, universeId);
      rememberKey(game.id, ingestKey);
      await reloadGames(game.id);
      setName('');
      setUniverseId('');
      navigate('connect');
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Register a game"
      subtitle="You’ll get an ingestion key and a ready-to-paste server script."
    >
      <form className="settings-form" onSubmit={submit}>
        <label className="field">
          Game name
          <input
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Obby Rush"
          />
        </label>
        <label className="field">
          Universe ID
          <input
            required
            inputMode="numeric"
            pattern="[0-9]{1,20}"
            value={universeId}
            onChange={(e) => setUniverseId(e.target.value.trim())}
            placeholder="1234567890"
          />
          <small>
            The experience ID, not the place ID. In Studio, run <code>print(game.GameId)</code> in
            the command bar. It’s also in the Creator Hub URL for the experience.
          </small>
        </label>
        {error && (
          <p className="form-message error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary" disabled={busy}>
          {busy ? 'Registering…' : 'Register game'} <Icon name="arrow" size={14} />
        </button>
      </form>
    </Panel>
  );
}

type Mode = 'idle' | 'rename' | 'delete' | 'rotate';

function GameRow({
  game,
  issuedKey,
  onChanged,
}: {
  game: Game;
  issuedKey?: string;
  onChanged: () => Promise<void>;
}) {
  const { rememberKey, selectGame } = useWorkspace();
  const [mode, setMode] = useState<Mode>('idle');
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (next: Mode) => {
    setMode(next);
    setInput(next === 'rename' ? game.name : '');
    setError('');
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
      setMode('idle');
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="game-row">
      <div className="game-row-main">
        <div className="game-avatar">
          <Icon name="releases" size={19} />
        </div>
        <div>
          <strong>{game.name}</strong>
          <span>
            Universe {game.universeId} · key <code>{game.keyPrefix}…</code> · issued{' '}
            {new Date(game.keyCreatedAt).toLocaleDateString()}
          </span>
        </div>
        {game.legacyKeyActive && <Badge tone="amber">LEGACY KEY ACTIVE</Badge>}
        <div className="game-row-actions">
          <button
            className="button small"
            onClick={() => {
              selectGame(game.id);
              navigate('overview');
            }}
          >
            Open
          </button>
          <button className="button small" onClick={() => open('rename')}>
            Rename
          </button>
          <button className="button small" onClick={() => open('rotate')}>
            New key
          </button>
          <button className="button small danger" onClick={() => open('delete')}>
            Delete
          </button>
        </div>
      </div>

      {game.legacyKeyActive && mode === 'idle' && (
        <p className="muted game-row-note">
          This deployment also accepts the old <code>INGEST_KEY</code> for this universe. Install
          the script with this game’s key, then remove <code>INGEST_KEY</code> and{' '}
          <code>ROBLOX_UNIVERSE_ID</code> from the server environment.
        </p>
      )}

      {issuedKey && mode === 'idle' && <KeyReveal ingestKey={issuedKey} />}

      {mode === 'rename' && (
        <form
          className="game-row-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api.renameGame(game.id, input);
              await onChanged();
            });
          }}
        >
          <input
            aria-label="New game name"
            required
            maxLength={60}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button className="button small primary" disabled={busy}>
            Save
          </button>
          <button type="button" className="button small" onClick={() => setMode('idle')}>
            Cancel
          </button>
        </form>
      )}

      {mode === 'rotate' && (
        <div className="game-row-form">
          <p>
            The current key stops working immediately. Running servers keep failing until you
            install the script with the new key and restart them.
          </p>
          <button
            className="button small primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { ingestKey } = await api.rotateKey(game.id);
                rememberKey(game.id, ingestKey);
                await onChanged();
              })
            }
          >
            Issue new key
          </button>
          <button className="button small" onClick={() => setMode('idle')}>
            Cancel
          </button>
        </div>
      )}

      {mode === 'delete' && (
        <form
          className="game-row-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api.deleteGame(game.id, input);
              await onChanged();
            });
          }}
        >
          <p>
            This permanently deletes the registration and <strong>all collected sessions</strong>{' '}
            for universe {game.universeId}. Type <strong>{game.name}</strong> to confirm.
          </p>
          <input
            aria-label="Type the game name to confirm"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button className="button small danger" disabled={busy || input !== game.name}>
            Delete permanently
          </button>
          <button type="button" className="button small" onClick={() => setMode('idle')}>
            Cancel
          </button>
        </form>
      )}

      {error && (
        <p className="form-message error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
