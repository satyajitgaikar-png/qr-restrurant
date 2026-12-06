import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

const isPostgres = Boolean(
  process.env.DATABASE_URL &&
    (process.env.DATABASE_URL.startsWith("postgres://") ||
      process.env.DATABASE_URL.startsWith("postgresql://"))
);

function convertPlaceholdersToPg(sql: string): string {
  let idx = 0;
  let inSingleQuote = false;
  let result = "";
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== "\\") {
      inSingleQuote = !inSingleQuote;
      result += ch;
    } else if (ch === "?" && !inSingleQuote) {
      idx += 1;
      result += `$${idx}`;
    } else {
      result += ch;
    }
  }
  return result;
}

type GlobalDbState = {
  sqlite?: DatabaseSync;
  pgPool?: Pool;
  initPromise?: Promise<void>;
};

const globalState = globalThis as unknown as { __glassplateDb?: GlobalDbState };
if (!globalState.__glassplateDb) {
  globalState.__glassplateDb = {};
}

function getSqlite(): DatabaseSync {
  if (!globalState.__glassplateDb!.sqlite) {
    const dbPath =
      process.env.SQLITE_PATH ||
      path.join(process.cwd(), "data", "glassplate.db");
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec("PRAGMA journal_mode = WAL;");
    globalState.__glassplateDb!.sqlite = db;
  }
  return globalState.__glassplateDb!.sqlite;
}

function getPgPool(): Pool {
  if (!globalState.__glassplateDb!.pgPool) {
    globalState.__glassplateDb!.pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "disable" ? false : { rejectUnauthorized: false },
    });
  }
  return globalState.__glassplateDb!.pgPool;
}

function normalizeSqlParams(params: unknown[]): (string | number | null | Uint8Array)[] {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p as string | number | null | Uint8Array;
  });
}

async function rawQuery<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (isPostgres) {
    const pool = getPgPool();
    const res = await pool.query(convertPlaceholdersToPg(sql), params);
    return res.rows as T[];
  }
  const db = getSqlite();
  const stmt = db.prepare(sql);
  const rows = stmt.all(...normalizeSqlParams(params)) as Record<string, unknown>[];
  return rows.map((row) => ({ ...row })) as T[];
}

async function rawGet<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await rawQuery<T>(sql, params);
  return rows[0];
}

async function rawRun(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
  if (isPostgres) {
    const pool = getPgPool();
    const res = await pool.query(convertPlaceholdersToPg(sql), params);
    return { changes: res.rowCount ?? 0 };
  }
  const db = getSqlite();
  const stmt = db.prepare(sql);
  const info = stmt.run(...normalizeSqlParams(params));
  return { changes: Number(info.changes ?? 0) };
}

export async function ensureDbReady(): Promise<void> {
  if (!globalState.__glassplateDb!.initPromise) {
    globalState.__glassplateDb!.initPromise = (async () => {
      if (isPostgres) {
        const schemaPath = path.join(process.cwd(), "supabase", "schema.sql");
        if (fs.existsSync(schemaPath)) {
          const ddl = fs.readFileSync(schemaPath, "utf8");
          await getPgPool().query(ddl);
        }
        await getPgPool().query(
          `ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT ''`
        );
      } else {
        const schemaPath = path.join(process.cwd(), "db", "schema.sqlite.sql");
        const ddl = fs.readFileSync(schemaPath, "utf8");
        getSqlite().exec(ddl);
        const cols = getSqlite().prepare(`PRAGMA table_info(users)`).all() as { name: string }[];
        if (!cols.some((c) => c.name === "phone")) {
          getSqlite().exec(`ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''`);
        }
      }
      const { seedDatabaseIfEmpty } = await import("./seed.ts");
      await seedDatabaseIfEmpty();
    })();
  }
  await globalState.__glassplateDb!.initPromise;
}

export const db: DbExecutor & {
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  isPostgres: boolean;
} = {
  isPostgres,
  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    await ensureDbReady();
    return rawQuery<T>(sql, params);
  },
  async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    await ensureDbReady();
    return rawGet<T>(sql, params);
  },
  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    await ensureDbReady();
    return rawRun(sql, params);
  },
  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    await ensureDbReady();
    if (isPostgres) {
      const client = await getPgPool().connect();
      try {
        await client.query("BEGIN");
        const tx: DbExecutor = {
          async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
            const res = await client.query(convertPlaceholdersToPg(sql), params);
            return res.rows as R[];
          },
          async get<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R | undefined> {
            const res = await client.query(convertPlaceholdersToPg(sql), params);
            return res.rows[0] as R | undefined;
          },
          async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
            const res = await client.query(convertPlaceholdersToPg(sql), params);
            return { changes: res.rowCount ?? 0 };
          },
        };
        const out = await fn(tx);
        await client.query("COMMIT");
        return out;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }

    const sqlite = getSqlite();
    sqlite.exec("BEGIN IMMEDIATE");
    try {
      const tx: DbExecutor = {
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
          return rawQuery<R>(sql, params);
        },
        async get<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R | undefined> {
          return rawGet<R>(sql, params);
        },
        async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
          return rawRun(sql, params);
        },
      };
      const out = await fn(tx);
      sqlite.exec("COMMIT");
      return out;
    } catch (err) {
      sqlite.exec("ROLLBACK");
      throw err;
    }
  },
};

export const rawDb = {
  query: rawQuery,
  get: rawGet,
  run: rawRun,
};
