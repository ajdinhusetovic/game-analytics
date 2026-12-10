import { useEffect, useState } from 'react';
import type { Environment, Overview, Range } from '../../shared/contracts';
import { api } from '../api';

const REFRESH_MS = 15_000;

/**
 * Loads a game's overview and refreshes it every 15 seconds while the tab is visible.
 * Hidden tabs do not poll, which keeps database egress low.
 */
export function useOverview(
  gameId: string | null,
  environment: Environment,
  range: Range,
  enabled: boolean,
  /** Changing this reloads immediately, e.g. when the user opens another page. */
  refreshKey?: string,
) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setData(null);
    setError('');
    if (!gameId || !enabled) return;

    let controller: AbortController | null = null;
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      setLoading(true);
      try {
        const overview = await api.overview(gameId, { environment, range }, controller.signal);
        if (!cancelled) {
          setData(overview);
          setError('');
        }
      } catch (caught) {
        if (!cancelled && (caught as Error).name !== 'AbortError')
          setError((caught as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    const timer = setInterval(load, REFRESH_MS);
    const onVisible = () => !document.hidden && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [gameId, environment, range, enabled, refreshKey]);

  return { data, error, loading };
}
