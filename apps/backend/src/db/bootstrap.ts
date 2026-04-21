import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// In dev (tsx) this resolves to apps/backend/src/db/init.sql. When compiled
// to dist/, the build step copies init.sql alongside bootstrap.js so the
// same relative path resolves there too.
const INIT_SQL_PATH = resolve(__dirname, "init.sql");

export async function bootstrapDb(pool: pg.Pool): Promise<void> {
  const sql = await readFile(INIT_SQL_PATH, "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
