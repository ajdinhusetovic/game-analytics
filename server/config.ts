/**
 * Runtime configuration, read once at startup from environment variables.
 *
 * Game-specific settings (universe IDs, ingestion keys) live in the database and are
 * managed from the dashboard. The environment only holds infrastructure settings.
 */
export type LegacyIngestion = { ingestKey: string; universeId: string };

export type Config = {
  production: boolean;
  host: string;
  port: number;
  databaseUrl: string;
  /** One-time code required to create the first (owner) account. */
  setupCode: string | null;
  /** Trust X-Forwarded-For from a reverse proxy such as Render or Caddy. */
  trustProxy: boolean;
  /**
   * Pre-account deployments authenticated one universe with INGEST_KEY. Keeping it valid
   * lets already-installed scripts continue uploading until they are replaced.
   */
  legacyIngestion: LegacyIngestion | null;
};

const MIN_SECRET_LENGTH = 32;

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const problems: string[] = [];

  const databaseUrl = env.DATABASE_URL?.trim() ?? '';
  if (!databaseUrl) problems.push('DATABASE_URL is missing');

  const setupCode = env.SETUP_CODE?.trim() || null;
  if (production && setupCode && setupCode.length < MIN_SECRET_LENGTH) {
    problems.push(`SETUP_CODE must contain at least ${MIN_SECRET_LENGTH} characters`);
  }

  const legacyKey = env.INGEST_KEY?.trim();
  const legacyUniverse = env.ROBLOX_UNIVERSE_ID?.trim();
  const legacyIngestion =
    legacyKey && legacyUniverse ? { ingestKey: legacyKey, universeId: legacyUniverse } : null;
  if (production && legacyKey && legacyKey.length < MIN_SECRET_LENGTH) {
    problems.push(`INGEST_KEY must contain at least ${MIN_SECRET_LENGTH} characters`);
  }

  // Never include values in the message: it is logged.
  if (problems.length) {
    throw new Error(`Server configuration invalid: ${problems.join('; ')}.`);
  }

  return {
    production,
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 3001),
    databaseUrl,
    setupCode,
    trustProxy: env.TRUST_PROXY === 'true',
    legacyIngestion,
  };
}
