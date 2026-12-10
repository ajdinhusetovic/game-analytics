/**
 * Shared dashboard state: the signed-in user, their games, the selected game and filters,
 * and whether the fictional example workspace is shown instead of real data.
 */
import { createContext, useContext } from 'react';
import type { Environment, Game, Range, User } from '../shared/contracts';

export type Workspace = {
  /** Null in the signed-out demo. */
  user: User | null;
  games: Game[];
  game: Game | null;
  selectGame: (gameId: string) => void;
  /** Reloads the game list, optionally selecting a game afterwards. */
  reloadGames: (selectId?: string) => Promise<void>;
  /** Ingestion keys issued in this browser tab, by game ID. Keys are never readable again. */
  issuedKeys: Record<string, string>;
  rememberKey: (gameId: string, key: string) => void;
  preview: boolean;
  setPreview: (preview: boolean) => void;
  environment: Environment;
  range: Range;
  signOut: () => Promise<void>;
};

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error('useWorkspace must be used inside WorkspaceContext');
  return workspace;
}
