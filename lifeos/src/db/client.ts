import "server-only";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { cookies } from "next/headers";
import * as schema from "./schema";
import { dbPath, migrationsDir } from "./paths";
import type { Mode } from "@/lib/types";
import { seedDemo } from "./seed-demo";
import { ensureReferenceBenchmarks } from "./reference";

export type DB = BetterSQLite3Database<typeof schema>;
export interface Conn {
  db: DB;
  sqlite: Database.Database;
  mode: Mode;
}

type Cache = Partial<Record<Mode, Conn>>;
const g = globalThis as unknown as { __lifeos?: Cache };
g.__lifeos ??= {};

export function openConn(mode: Mode): Conn {
  const cached = g.__lifeos![mode];
  if (cached && cached.sqlite.open) return cached;
  const sqlite = new Database(dbPath(mode));
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: migrationsDir() });
  const conn: Conn = { db, sqlite, mode };
  g.__lifeos![mode] = conn;
  ensureReferenceBenchmarks(conn);
  if (mode === "demo") {
    // The demo database is generated on first open and never shares a file with personal records.
    const has = sqlite.prepare("SELECT COUNT(*) c FROM daily_entries").get() as { c: number };
    if (has.c === 0) {
      seedDemo(conn);
    }
  }
  return conn;
}

export function closeConn(mode: Mode) {
  const c = g.__lifeos![mode];
  if (c?.sqlite.open) c.sqlite.close();
  delete g.__lifeos![mode];
}

export async function currentMode(): Promise<Mode> {
  try {
    const c = await cookies();
    return c.get("lifeos_mode")?.value === "demo" ? "demo" : "personal";
  } catch {
    return "personal";
  }
}

export async function conn(): Promise<Conn> {
  return openConn(await currentMode());
}
