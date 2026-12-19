import { describe, it, expect } from "vitest";
import { memConn } from "./helpers";
import { seedDemo } from "@/db/seed-demo";
import { buildCtx } from "@/server/context";
import { sliceCtx } from "@/analytics/context";
import { runDiagnostics } from "@/analytics/diagnostics";
import { systemStates } from "@/analytics/status";
import { correlate, scanCorrelations } from "@/analytics/correlations";
import { buildReport } from "@/analytics/reports";
import { buildCoreData } from "@/analytics/core";
import { addDays } from "@/lib/dates";
import { syncDiagnostics, loadDiagnostics } from "@/server/diagnostics-sync";

const c = memConn();
seedDemo(c);
const ctx = buildCtx(c);

describe("analytics on demo data", () => {
  it("produces a status with a basis for every system, without an overall score", () => {
    const st = systemStates(ctx);
    expect(st).toHaveLength(12);
    for (const s of st) expect(s.basis.length).toBeGreaterThan(20);
  });
  it("correlations require the minimum number of paired observations", () => {
    const r = correlate(ctx, "sleep.duration", "sleep.morningEnergy")!;
    expect(r.n).toBeGreaterThanOrEqual(20);
    expect(r.spearman).not.toBeNull();
    const small = correlate(sliceCtx(ctx, addDays(ctx.days[0].date, 10)), "sleep.duration", "sleep.morningEnergy")!;
    expect(small.sufficient).toBe(false);
    expect(small.spearman).toBeNull();
    expect(scanCorrelations(ctx).length).toBeGreaterThan(5);
  });
  it("historical reconstruction never includes future records", () => {
    const mid = ctx.days[40].date;
    const past = sliceCtx(ctx, mid);
    expect(past.days.every((d) => d.date <= mid)).toBe(true);
    expect(past.txs.every((t) => t.date <= mid)).toBe(true);
    expect(past.habitRecords.every((t) => t.date <= mid)).toBe(true);
    const core = buildCoreData(past);
    expect(core.systems.every((s) => !s.lastUpdated || s.lastUpdated <= mid)).toBe(true);
  });
  it("diagnostics are de-duplicated by fingerprint across runs", () => {
    syncDiagnostics(c, ctx);
    const n1 = loadDiagnostics(c).length;
    syncDiagnostics(c, ctx);
    expect(loadDiagnostics(c).length).toBe(n1);
    const fps = runDiagnostics(ctx).map((d) => d.fingerprint);
    expect(new Set(fps).size).toBe(fps.length);
  });
  it("reports build for week and month", () => {
    const w = buildReport(ctx, "weekly", addDays(ctx.today, -7));
    expect(w.sections.length).toBeGreaterThan(5);
    const m = buildReport(ctx, "monthly", addDays(ctx.today, -35));
    expect(m.sections.find((s) => s.title === "Habit consistency")).toBeTruthy();
  });
});
