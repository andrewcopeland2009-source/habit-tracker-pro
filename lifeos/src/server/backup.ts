/**
 * Backups, restore, encrypted archives and JSON export/import.
 * Encryption: AES-256-GCM with a key derived by scrypt (Node's built-in crypto). Without the password the
 * archive cannot be decrypted; there is no recovery mechanism.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import type { Conn } from "@/db/client";
import * as schema from "@/db/schema";

const REQUIRED_TABLES = ["profile", "settings", "daily_entries", "transactions", "habits", "goals", "__drizzle_migrations"];

export async function createBackup(c: Conn, dir: string, label = "manual"): Promise<string> {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(dir, `lifeos-${c.mode}-${label}-${stamp}.db`);
  await c.sqlite.backup(file);
  return file;
}

export function validateBackupFile(file: string): { ok: true; entries: number } | { ok: false; error: string } {
  let db: Database.Database | null = null;
  try {
    const head = Buffer.alloc(16);
    const fd = fs.openSync(file, "r");
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    if (head.toString("latin1") !== "SQLite format 3\u0000") return { ok: false, error: "Not a SQLite database file." };
    db = new Database(file, { readonly: true, fileMustExist: true });
    const ic = db.pragma("integrity_check", { simple: true });
    if (ic !== "ok") return { ok: false, error: `Integrity check failed: ${ic}` };
    const tables = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name));
    const missing = REQUIRED_TABLES.filter((t) => !tables.has(t));
    if (missing.length) return { ok: false, error: `Not a LIFE//OS database (missing: ${missing.join(", ")}).` };
    const n = (db.prepare("SELECT COUNT(*) c FROM daily_entries").get() as { c: number }).c;
    return { ok: true, entries: n };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Unreadable file." };
  } finally {
    db?.close();
  }
}

/**
 * Replace the live database with a validated backup. A safety backup of the current database is taken first.
 * `reopen` must close the cached connection before the swap and reopen afterwards.
 */
export async function restoreFromFile(current: Conn, file: string, dbFile: string, backupDir: string, close: () => void) {
  const v = validateBackupFile(file);
  if (!v.ok) throw new Error(v.error);
  const safety = await createBackup(current, backupDir, "pre-restore");
  close();
  const tmp = dbFile + ".restoring";
  fs.copyFileSync(file, tmp);
  for (const ext of ["-wal", "-shm"]) if (fs.existsSync(dbFile + ext)) fs.rmSync(dbFile + ext);
  fs.renameSync(tmp, dbFile);
  return { safety, entries: v.entries };
}

const MAGIC = Buffer.from("LIFEOSENC1");
export function encryptBuffer(plain: Buffer, password: string): Buffer {
  if (password.length < 8) throw new Error("Use a password of at least 8 characters.");
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), ct]);
}
export function decryptBuffer(blob: Buffer, password: string): Buffer {
  if (blob.length < MAGIC.length + 44 || !blob.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Not a LIFE//OS encrypted backup.");
  let o = MAGIC.length;
  const salt = blob.subarray(o, (o += 16));
  const iv = blob.subarray(o, (o += 12));
  const tag = blob.subarray(o, (o += 16));
  const key = crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const d = crypto.createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  try {
    return Buffer.concat([d.update(blob.subarray(o)), d.final()]);
  } catch {
    throw new Error("Wrong password or corrupted file.");
  }
}

/* ── JSON export / import ─────────────────────────────────────────────── */

// Parent tables first (insert order); reverse for deletion.
export const TABLE_ORDER = [
  ["profile", schema.profile], ["settings", schema.settings], ["daily_entries", schema.dailyEntries], ["checkin_drafts", schema.checkinDrafts],
  ["sleep_records", schema.sleepRecords], ["activity_records", schema.activityRecords], ["productivity_records", schema.productivityRecords],
  ["wellbeing_records", schema.wellbeingRecords], ["social_records", schema.socialRecords], ["journal_entries", schema.journalEntries],
  ["exercise_library", schema.exerciseLibrary], ["exercise_sessions", schema.exerciseSessions], ["exercise_sets", schema.exerciseSets],
  ["financial_accounts", schema.financialAccounts], ["account_balances", schema.accountBalances], ["businesses", schema.businesses],
  ["transactions", schema.transactions], ["budgets", schema.budgets], ["recurring_items", schema.recurringItems],
  ["business_daily_stats", schema.businessDailyStats], ["business_milestones", schema.businessMilestones],
  ["habits", schema.habits], ["habit_schedules", schema.habitSchedules], ["habit_records", schema.habitRecords],
  ["goals", schema.goals], ["goal_milestones", schema.goalMilestones], ["goal_progress", schema.goalProgress],
  ["custom_metrics", schema.customMetrics], ["metric_observations", schema.metricObservations],
  ["benchmark_sources", schema.benchmarkSources], ["benchmarks", schema.benchmarks], ["diagnostics", schema.diagnostics],
  ["experiments", schema.experiments], ["scenarios", schema.scenarios], ["historical_events", schema.historicalEvents], ["report_snapshots", schema.reportSnapshots],
] as const;

const SECRET_KEYS = new Set(["lock", "ai_key"]);

export function exportJson(c: Conn) {
  const tables: Record<string, unknown[]> = {};
  for (const [name, t] of TABLE_ORDER) {
    let rows = c.db.select().from(t as any).all() as Record<string, unknown>[];
    if (name === "settings") rows = rows.filter((r) => !SECRET_KEYS.has(String(r.key)));
    tables[name] = rows;
  }
  return { format: "lifeos-export", version: 1, exportedAt: new Date().toISOString(), mode: c.mode, tables };
}

export function importJson(c: Conn, data: unknown) {
  const d = data as { format?: string; version?: number; tables?: Record<string, unknown[]> };
  if (!d || d.format !== "lifeos-export" || d.version !== 1 || typeof d.tables !== "object") throw new Error("Unsupported file: expected a LIFE//OS JSON export (version 1).");
  for (const [name] of TABLE_ORDER) if (d.tables[name] !== undefined && !Array.isArray(d.tables[name])) throw new Error(`Table ${name} is malformed.`);
  let count = 0;
  c.sqlite.transaction(() => {
    c.sqlite.pragma("defer_foreign_keys = ON");
    for (const [name, t] of [...TABLE_ORDER].reverse()) {
      if (name === "settings") c.db.run(sql`DELETE FROM settings WHERE key NOT IN ('lock','ai_key')`);
      else c.db.delete(t as any).run();
    }
    for (const [name, t] of TABLE_ORDER) {
      for (const row of (d.tables![name] ?? []) as Record<string, unknown>[]) {
        if (name === "settings" && SECRET_KEYS.has(String(row.key))) continue;
        c.db.insert(t as any).values(row as any).run();
        count++;
      }
    }
  })();
  return count;
}

function csvCell(v: unknown) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: Record<string, unknown>[], columns?: string[]) {
  const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : []);
  return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
}

/** Minimal RFC 4180 parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}
