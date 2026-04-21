import pg from "pg";
import type { Config } from "../config.js";

const { Pool, types } = pg;

// Ensure `date` values (OID 1082) arrive on the wire as plain `YYYY-MM-DD`
// strings rather than as JS Date objects drifted into the local TZ. This
// matches data-model.md §Derived API Contract Mapping and research.md §13.
types.setTypeParser(1082, (value: string) => value);

let pool: pg.Pool | null = null;

export function getPool(config: Config): pg.Pool {
  if (pool === null) {
    pool = new Pool({ connectionString: config.DATABASE_URL });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool !== null) {
    const p = pool;
    pool = null;
    await p.end();
  }
}
