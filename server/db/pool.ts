import pg from 'pg';

export type Database = pg.Pool;

export function createPool(connectionString: string, options: pg.PoolConfig = {}): Database {
  return new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 15_000,
    ...options,
  });
}

/** Runs `work` inside a transaction and always releases the connection. */
export async function transaction<T>(
  db: Database,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
