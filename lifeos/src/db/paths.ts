import path from "node:path";
import fs from "node:fs";

/** Where all local data lives. Override with the LIFEOS_DATA_DIR environment variable. */
export function dataDir(): string {
  const dir = process.env.LIFEOS_DATA_DIR ? path.resolve(process.env.LIFEOS_DATA_DIR) : path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function dbPath(mode: "personal" | "demo"): string {
  return path.join(dataDir(), mode === "demo" ? "lifeos-demo.db" : "lifeos.db");
}

export function backupDir(): string {
  const d = path.join(dataDir(), "backups");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export function migrationsDir(): string {
  return path.join(process.cwd(), "drizzle");
}
