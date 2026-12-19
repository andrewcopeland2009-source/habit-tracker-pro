import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { memConn } from "./helpers";
import { saveCheckin, deleteCheckin } from "@/server/checkin-write";
import { loadDays, loadTransactions } from "@/server/repo";
import { createBackup, validateBackupFile, restoreFromFile, encryptBuffer, decryptBuffer, exportJson, importJson, parseCsv, toCsv } from "@/server/backup";
import { flowTotals } from "@/lib/finance";
import { simulate, diffSim, type LabParams } from "@/lib/simulation";
import { seedDemo } from "@/db/seed-demo";

describe("check-in persistence", () => {
  it("prevents duplicate daily entries — re-saving updates the same day", () => {
    const c = memConn();
    saveCheckin(c, { date: "2026-05-01", sleep: { bedtime: "23:00", wakeTime: "07:00", quality: 7 } });
    const r = saveCheckin(c, { date: "2026-05-01", sleep: { bedtime: "23:30", wakeTime: "07:00", quality: 6 } });
    expect(r.created).toBe(false);
    expect(c.db.select().from(s.dailyEntries).all()).toHaveLength(1);
    const d = loadDays(c)[0];
    expect(d.sleep?.durationMin).toBe(450);
    expect(d.sleep?.quality).toBe(6);
  });

  it("stores skipped answers as null, never zero", () => {
    const c = memConn();
    saveCheckin(c, { date: "2026-05-02", productivity: { focusMin: null, screenMin: 0 } });
    const p = loadDays(c)[0].productivity!;
    expect(p.focusMin).toBeNull();
    expect(p.screenMin).toBe(0);
  });

  it("recalculates statistics when a historical entry is edited", () => {
    const c = memConn();
    saveCheckin(c, { date: "2026-05-01", finance: { employmentIncome: 100, personalExpenses: 40 } });
    saveCheckin(c, { date: "2026-05-02", finance: { employmentIncome: 100, personalExpenses: 10 } });
    expect(flowTotals(loadTransactions(c)).cashFlowCents).toBe(15000);
    // edit the past day: check-in totals for that date are replaced, not duplicated
    saveCheckin(c, { date: "2026-05-01", finance: { employmentIncome: 100, personalExpenses: 90 } });
    expect(loadTransactions(c)).toHaveLength(4);
    expect(flowTotals(loadTransactions(c)).cashFlowCents).toBe(10000);
  });

  it("is atomic: an invalid custom metric rolls back the whole check-in", () => {
    const c = memConn();
    c.db.insert(s.customMetrics).values({ key: "water", name: "Water", category: "health", min: 0, max: 10 }).run();
    expect(() => saveCheckin(c, { date: "2026-05-03", sleep: { quality: 5 }, metrics: { water: 50 } })).toThrow();
    expect(c.db.select().from(s.dailyEntries).all()).toHaveLength(0);
  });

  it("deleting a check-in cascades to its records and check-in transactions", () => {
    const c = memConn();
    saveCheckin(c, { date: "2026-05-04", sleep: { quality: 5 }, finance: { personalExpenses: 12 } });
    deleteCheckin(c, "2026-05-04");
    expect(c.db.select().from(s.sleepRecords).all()).toHaveLength(0);
    expect(c.db.select().from(s.transactions).all()).toHaveLength(0);
  });
});

describe("scenario isolation", () => {
  it("simulations never touch real records", () => {
    const c = memConn();
    saveCheckin(c, { date: "2026-05-01", finance: { employmentIncome: 100 } });
    const before = JSON.stringify(exportJson(c).tables);
    const p: LabParams = { monthlyIncomeCents: 200000, monthlySpendingCents: 120000, discretionaryCents: 40000, monthlySavingsCents: 30000, startingSavingsCents: 50000, savingsGoalCents: 300000, businessRevenueCents: 50000, businessExpensesCents: 20000, adSpendCents: 10000, weeklyBusinessHours: 10, weeklyLearningHours: 3, dailyScreenMin: 150, bedtime: "23:30", wakeTime: "07:00", purchaseCents: 0, purchaseMonth: 3 };
    const base = simulate(p);
    const next = simulate({ ...p, monthlySavingsCents: p.monthlySavingsCents + 20000, dailyScreenMin: 105 });
    const d = diffSim(base, next);
    expect(d.savings12Delta).toBe(240000);
    expect(d.screenHoursFreedPerWeek).toBeCloseTo(5.25);
    expect(base.goalMonth).toBe(9);
    c.db.insert(s.scenarios).values({ name: "Save more", params: JSON.stringify(p), baseline: "{}" }).run();
    const after = exportJson(c).tables as Record<string, unknown[]>;
    expect(JSON.stringify({ ...after, scenarios: (JSON.parse(before) as any).scenarios })).toBe(before);
  });
});

describe("backup and restore", () => {
  it("backs up, validates, restores and rejects corrupted files", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lifeos-test-"));
    const dbFile = path.join(dir, "live.db");
    let c = memConn(dbFile);
    saveCheckin(c, { date: "2026-05-01", sleep: { quality: 8 } });
    const bak = await createBackup(c, dir);
    expect(validateBackupFile(bak)).toEqual({ ok: true, entries: 1 });
    saveCheckin(c, { date: "2026-05-02", sleep: { quality: 2 } });
    await restoreFromFile(c, bak, dbFile, dir, () => c.sqlite.close());
    c = memConn(dbFile);
    expect(loadDays(c).map((d) => d.date)).toEqual(["2026-05-01"]);
    const bad = path.join(dir, "bad.db");
    fs.writeFileSync(bad, "not a database");
    expect(validateBackupFile(bad).ok).toBe(false);
    c.sqlite.close();
  });

  it("encrypted archives round-trip and fail on a wrong password", () => {
    const blob = encryptBuffer(Buffer.from("secret data"), "correct horse");
    expect(decryptBuffer(blob, "correct horse").toString()).toBe("secret data");
    expect(() => decryptBuffer(blob, "wrong password")).toThrow(/Wrong password/);
  });

  it("JSON export imports into an empty database losslessly", () => {
    const a = memConn();
    seedDemo(a);
    const dump = exportJson(a);
    const b = memConn();
    importJson(b, dump);
    expect(JSON.stringify(exportJson(b).tables)).toBe(JSON.stringify(dump.tables));
    expect(() => importJson(b, { format: "nope" })).toThrow();
  });

  it("CSV round trip handles quotes and commas", () => {
    const csv = toCsv([{ a: 'x, "y"', b: 2 }]);
    expect(parseCsv(csv)).toEqual([["a", "b"], ['x, "y"', "2"]]);
  });
});

describe("demo data", () => {
  it("generates roughly 90 days in its own database", () => {
    const c = memConn();
    seedDemo(c);
    const n = c.db.select().from(s.dailyEntries).all().length;
    expect(n).toBeGreaterThan(70);
    expect(n).toBeLessThanOrEqual(90);
    expect(c.db.select().from(s.profile).where(eq(s.profile.id, 1)).get()?.name).toBe("Demo Operator");
  });
});
