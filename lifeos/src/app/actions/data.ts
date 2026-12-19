"use server";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { openConn, closeConn } from "@/db/client";
import { backupDir, dbPath, dataDir } from "@/db/paths";
import { guarded, unlock, lockNow, setPassword, isUnlocked } from "@/server/auth";
import { createBackup, restoreFromFile, validateBackupFile, importJson, decryptBuffer } from "@/server/backup";
import { mergeSettings, settingsSchema } from "@/lib/settings";
import { safeJson } from "@/lib/format";
import { addEvent, getToday } from "@/server/repo";
import { run } from "./util";

export async function setModeAction(fd: FormData) {
  if (!(await isUnlocked())) return;
  const mode = fd.get("mode") === "demo" ? "demo" : "personal";
  (await cookies()).set("lifeos_mode", mode, { path: "/", sameSite: "strict", httpOnly: true });
  if (mode === "demo") openConn("demo"); // generates the demo profile on first use
  redirect("/");
}

export async function unlockAction(_: { error: string | null }, fd: FormData) {
  const ok = await unlock(String(fd.get("password") ?? ""));
  if (!ok) return { error: "Incorrect password." };
  redirect("/");
}
export async function lockAction() { await lockNow(); redirect("/"); }

export async function setPasswordAction(pw: string | null) {
  return run(async () => {
    await guarded();
    setPassword(pw);
    if (pw) await unlock(pw);
  }, pw ? "Access protection enabled." : "Access protection removed.");
}

/** Deep-merges a partial settings object, validates and persists. */
export async function saveSettingsAction(patch: unknown) {
  return run(async () => {
    const c = await guarded();
    const row = c.db.select().from(s.settings).where(eq(s.settings.key, "app")).get();
    const cur = mergeSettings(safeJson(row?.value, {}));
    const merge = (a: any, b: any): any => (b && typeof b === "object" && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map((k) => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b);
    const next = settingsSchema.parse(merge(cur, patch));
    const value = JSON.stringify(next);
    c.db.insert(s.settings).values({ key: "app", value }).onConflictDoUpdate({ target: s.settings.key, set: { value, updatedAt: new Date().toISOString() } }).run();
    const before = JSON.stringify(cur.targets), after = JSON.stringify(next.targets);
    if (before !== after) addEvent(c, getToday(c), "target", "Targets changed", Object.entries(next.targets).filter(([k, v]) => (cur.targets as any)[k] !== v).map(([k, v]) => `${k}: ${(cur.targets as any)[k] ?? "—"} → ${v ?? "—"}`).join("; "), "/settings?tab=targets");
  }, "Settings saved.");
}

const profileSchema = z.object({
  name: z.string().trim().max(60).nullable(), ageRange: z.enum(["13-17", "18-24", "25-34", "35-49", "50-64", "65+"]).nullable(),
  timeZone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown time zone"),
  currency: z.string().regex(/^[A-Z]{3}$/), priorities: z.array(z.string().max(80)).max(10).optional(),
});
export async function saveProfileAction(p: unknown) {
  return run(async () => {
    const c = await guarded();
    const v = profileSchema.parse(p);
    const row = { name: v.name || null, ageRange: v.ageRange, timeZone: v.timeZone, currency: v.currency, priorities: v.priorities ? JSON.stringify(v.priorities) : undefined, updatedAt: new Date().toISOString() };
    c.db.insert(s.profile).values({ id: 1, ...row }).onConflictDoUpdate({ target: s.profile.id, set: row }).run();
  }, "Profile saved.");
}

export async function completeOnboardingAction(payload: unknown) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({
      profile: profileSchema,
      modules: z.array(z.string()),
      checkinTime: z.string().regex(/^\d{2}:\d{2}$/),
      targets: z.object({ monthlySavings: z.number().min(0).nullable(), savingsGoal: z.number().min(0).nullable(), sleepHours: z.number().min(4).max(14).nullable() }),
      business: z.string().max(80).nullable(),
      habits: z.array(z.string().min(1).max(80)).max(20),
    }).parse(payload);
    c.sqlite.transaction(() => {
      const prof = { name: v.profile.name || null, ageRange: v.profile.ageRange, timeZone: v.profile.timeZone, currency: v.profile.currency, priorities: JSON.stringify(v.profile.priorities ?? []), onboarded: true };
      c.db.insert(s.profile).values({ id: 1, ...prof }).onConflictDoUpdate({ target: s.profile.id, set: prof }).run();
      const row = c.db.select().from(s.settings).where(eq(s.settings.key, "app")).get();
      const cur = mergeSettings(safeJson(row?.value, {}));
      const next = settingsSchema.parse({
        ...cur,
        preferences: { ...cur.preferences, enabledModules: v.modules, checkinTime: v.checkinTime },
        targets: { ...cur.targets, monthlySavingsCents: v.targets.monthlySavings == null ? null : Math.round(v.targets.monthlySavings * 100), savingsGoalCents: v.targets.savingsGoal == null ? null : Math.round(v.targets.savingsGoal * 100), sleepHours: v.targets.sleepHours },
      });
      const value = JSON.stringify(next);
      c.db.insert(s.settings).values({ key: "app", value }).onConflictDoUpdate({ target: s.settings.key, set: { value } }).run();
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: v.profile.timeZone }).format(new Date());
      if (v.business) c.db.insert(s.businesses).values({ name: v.business, status: "active", startDate: today }).run();
      v.habits.forEach((name, i) => {
        const id = c.db.insert(s.habits).values({ name, category: "habits", sortOrder: i, cessation: /nicotine|vap|smok|quit/i.test(name) }).returning({ id: s.habits.id }).get().id;
        c.db.insert(s.habitSchedules).values({ habitId: id, frequency: "daily", effectiveFrom: today }).run();
      });
      c.db.insert(s.historicalEvents).values({ date: today, category: "milestone", title: "LIFE//OS initialized", detail: "Initial personal system configuration completed.", auto: true }).run();
    })();
  });
}

/* Backups */
export async function createBackupAction() {
  return run(async () => { const c = await guarded(); return path.basename(await createBackup(c, backupDir())); }, "Backup created.");
}

export async function listBackupsAction() {
  await guarded();
  const dir = backupDir();
  return fs.readdirSync(dir).filter((f) => f.endsWith(".db")).map((f) => ({ name: f, size: fs.statSync(path.join(dir, f)).size, mtime: fs.statSync(path.join(dir, f)).mtime.toISOString() })).sort((a, b) => b.mtime.localeCompare(a.mtime));
}

export async function restoreBackupAction(name: string) {
  return run(async () => {
    const c = await guarded();
    const file = path.join(backupDir(), path.basename(name));
    if (!fs.existsSync(file)) throw new Error("Backup not found.");
    const r = await restoreFromFile(c, file, dbPath(c.mode), backupDir(), () => closeConn(c.mode));
    openConn(c.mode);
    return r;
  }, "Backup restored. A safety copy of the previous database was saved first.");
}

/** Upload: a .db backup, an encrypted .lifeos archive (password required) or a JSON export. */
export async function uploadRestoreAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const file = fd.get("file");
    const password = String(fd.get("password") ?? "");
    if (!(file instanceof File)) throw new Error("Choose a file.");
    if (file.size > 500_000_000) throw new Error("File too large.");
    let buf: Buffer = Buffer.from(await file.arrayBuffer());
    if (buf.subarray(0, 10).toString() === "LIFEOSENC1") {
      if (!password) throw new Error("This backup is encrypted — enter its password.");
      buf = decryptBuffer(buf, password);
    }
    if (buf.subarray(0, 1).toString() === "{") {
      const data = JSON.parse(buf.toString("utf8"));
      await createBackup(c, backupDir(), "pre-import");
      return { imported: importJson(c, data) };
    }
    const tmp = path.join(dataDir(), `upload-${Date.now()}.db`);
    fs.writeFileSync(tmp, buf);
    try {
      const v = validateBackupFile(tmp);
      if (!v.ok) throw new Error(`Backup rejected: ${v.error}`);
      const r = await restoreFromFile(c, tmp, dbPath(c.mode), backupDir(), () => closeConn(c.mode));
      openConn(c.mode);
      return r;
    } finally {
      if (fs.existsSync(tmp)) fs.rmSync(tmp);
    }
  }, "Restore complete. A safety copy of the previous database was saved first.");
}

export async function deletePersonalRecordsAction(confirmText: string) {
  return run(async () => {
    const c = await guarded();
    if (confirmText !== "DELETE") throw new Error('Type DELETE to confirm.');
    await createBackup(c, backupDir(), "pre-delete");
    c.sqlite.transaction(() => {
      for (const t of ["daily_entries", "checkin_drafts", "habit_records", "transactions", "account_balances", "business_daily_stats", "goal_progress", "metric_observations", "exercise_sessions", "historical_events", "diagnostics", "report_snapshots", "experiments", "scenarios"]) c.db.run(sql.raw(`DELETE FROM ${t}`));
    })();
  }, "Records deleted. Configuration (habits, goals, accounts, settings) was kept; a pre-delete backup was saved.");
}

export async function factoryResetAction(confirmText: string) {
  const c = await guarded();
  if (confirmText !== "RESET") return { ok: false as const, error: "Type RESET to confirm." };
  await createBackup(c, backupDir(), "pre-reset");
  closeConn(c.mode);
  for (const ext of ["", "-wal", "-shm"]) { const f = dbPath(c.mode) + ext; if (fs.existsSync(f)) fs.rmSync(f); }
  openConn(c.mode);
  redirect(c.mode === "demo" ? "/" : "/onboarding");
}

export async function regenerateDemoAction() {
  await guarded();
  closeConn("demo");
  for (const ext of ["", "-wal", "-shm"]) { const f = dbPath("demo") + ext; if (fs.existsSync(f)) fs.rmSync(f); }
  openConn("demo");
  return { ok: true as const };
}

export async function saveAiKeyAction(key: string | null) {
  return run(async () => {
    const c = await guarded();
    if (!key) { c.db.delete(s.settings).where(eq(s.settings.key, "ai_key")).run(); return; }
    const value = JSON.stringify(key.trim());
    c.db.insert(s.settings).values({ key: "ai_key", value }).onConflictDoUpdate({ target: s.settings.key, set: { value } }).run();
  }, key ? "API key stored locally (server-side only, never sent to the browser)." : "API key removed.");
}
