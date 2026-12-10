import { Badge, Icon } from '../components/ui';
import type { PageId } from '../navigation';
import { useWorkspace } from '../workspace';

/** The selected game, a switcher between games, and the real-data/example toggle. */
export function GameStrip({ page }: { page: PageId }) {
  const { user, games, game, selectGame, preview, setPreview } = useWorkspace();

  if (page === 'project') {
    return (
      <div className="game-strip">
        <div className="game-avatar">
          <Icon name="releases" size={21} />
        </div>
        <div>
          <strong>Signal · personal analytics</strong>
          <span>Implementation status and engineering roadmap</span>
        </div>
        <Badge tone="blue">PERSONAL PROJECT</Badge>
      </div>
    );
  }

  return (
    <div className="game-strip">
      <div className="game-avatar">
        <Icon name="releases" size={21} />
      </div>
      <div>
        {preview ? (
          <>
            <strong>Example Roblox game</strong>
            <span>Roblox experience · fictional data</span>
          </>
        ) : games.length ? (
          <>
            <select
              className="game-select"
              aria-label="Selected game"
              value={game?.id}
              onChange={(e) => selectGame(e.target.value)}
            >
              {games.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <span>Roblox experience · universe {game?.universeId}</span>
          </>
        ) : (
          <>
            <strong>No games yet</strong>
            <span>
              <a href="#games">Register your first game →</a>
            </span>
          </>
        )}
      </div>
      <div className="source-switch" role="group" aria-label="Data source">
        <button className={!preview ? 'selected' : ''} onClick={() => setPreview(false)}>
          <span className="status-dot" />
          {user ? 'My games' : 'Sign in'}
        </button>
        <button className={preview ? 'selected' : ''} onClick={() => setPreview(true)}>
          Example workspace
        </button>
      </div>
    </div>
  );
}
