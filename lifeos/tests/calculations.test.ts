import { describe, it, expect } from "vitest";
import { sleepDuration, clockStdDev, bedtimeAxis, parseClock } from "@/lib/time";
import { toCents, formatMoney } from "@/lib/money";
import { flowTotals, netWorthAt, monthsToTarget, projectBalance, spendingByCategory } from "@/lib/finance";
import { summarizeBusiness } from "@/lib/business";
import { resolveRange, previousRange, addDays, addMonths, eachDay, isISODate, startOfWeek, todayIn } from "@/lib/dates";
import { habitConsistency, habitStreaks } from "@/lib/habits";
import { mean, pearson, spearman, pctChange, safeDiv, rolling, aggregate } from "@/lib/stats";
import type { Habit, HabitRecord, Tx } from "@/lib/types";

const tx = (p: Partial<Tx>): Tx => ({ id: 0, date: "2026-01-10", amountCents: 0, type: "expense", category: "x", description: null, scope: "personal", businessId: null, accountId: null, notes: null, source: "manual", entryId: null, ...p });

describe("sleep duration", () => {
  it("handles crossing midnight", () => {
    expect(sleepDuration("23:30", null, "07:00")).toBe(450);
    expect(sleepDuration("22:00", "23:45", "06:15")).toBe(390); // uses onset when given
  });
  it("handles same-day sleep (after midnight)", () => {
    expect(sleepDuration("01:10", null, "08:40")).toBe(450);
  });
  it("returns null when information is missing or implausible", () => {
    expect(sleepDuration(null, null, "07:00")).toBeNull();
    expect(sleepDuration("07:00", null, "07:00")).toBeNull();
    expect(sleepDuration("25:00", null, "07:00")).toBeNull();
  });
  it("bedtime variability is circular across midnight", () => {
    const sd = clockStdDev([parseClock("23:50")!, parseClock("00:10")!]);
    expect(sd!).toBeLessThan(20);
    expect(bedtimeAxis(parseClock("23:30")!)).toBe(-30);
  });
});

describe("money", () => {
  it("parses to integer cents without float error", () => {
    expect(toCents("0.1")! + toCents("0.2")!).toBe(30);
    expect(toCents("1,234.56")).toBe(123456);
    expect(toCents("19.995")).toBe(2000);
    expect(toCents("")).toBeNull();
    expect(toCents("abc")).toBeNull();
  });
  it("formats null as an em dash, not zero", () => {
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney(12345, "USD")).toBe("$123.45");
  });
});

describe("financial totals", () => {
  const txs = [
    tx({ type: "income", amountCents: 100000, category: "employment" }),
    tx({ type: "expense", amountCents: 30000, category: "food" }),
    tx({ type: "refund", amountCents: 5000, category: "food" }),
    tx({ type: "transfer", amountCents: 20000 }),
    tx({ type: "savings", amountCents: 25000 }),
  ];
  it("excludes transfers from income and treats refunds as negative spending", () => {
    const f = flowTotals(txs);
    expect(f.incomeCents).toBe(100000);
    expect(f.netExpenseCents).toBe(25000);
    expect(f.cashFlowCents).toBe(75000);
    expect(f.savingsRate).toBeCloseTo(0.25);
    expect(spendingByCategory(txs)[0]).toEqual({ category: "food", cents: 25000 });
  });
  it("savings rate is null when there is no income (no divide by zero)", () => {
    expect(flowTotals([tx({ type: "savings", amountCents: 100 })]).savingsRate).toBeNull();
  });
  it("net worth uses the latest balance on or before the date", () => {
    const accts = [{ id: 1, kind: "asset" as const }, { id: 2, kind: "liability" as const }];
    const bals = [
      { accountId: 1, date: "2026-01-01", balanceCents: 1000 },
      { accountId: 1, date: "2026-02-01", balanceCents: 5000 },
      { accountId: 2, date: "2026-01-15", balanceCents: 300 },
    ];
    expect(netWorthAt(accts, bals, "2026-01-20").netWorthCents).toBe(700);
    expect(netWorthAt(accts, bals, "2026-02-02").netWorthCents).toBe(4700);
    expect(netWorthAt(accts, bals, "2025-12-31").accountsWithData).toBe(0);
  });
});

describe("savings projections", () => {
  it("months to target", () => {
    expect(monthsToTarget(0, 300000, 40000)).toBe(8);
    expect(monthsToTarget(300000, 300000, 0)).toBe(0);
    expect(monthsToTarget(0, 1000, 0)).toBeNull();
  });
  it("projects deterministic balances including planned purchases", () => {
    const p = projectBalance({ startingCents: 10000, monthlyIncomeCents: 50000, monthlySpendingCents: 30000, monthlyBusinessProfitCents: 0, plannedPurchases: [{ month: 2, cents: 15000, label: "x" }] }, 3);
    expect(p.map((x) => x.balanceCents)).toEqual([10000, 30000, 35000, 55000]);
  });
});

describe("business profitability", () => {
  const txs = [
    tx({ scope: "business", businessId: 1, type: "income", amountCents: 100000, category: "revenue" }),
    tx({ scope: "business", businessId: 1, type: "expense", amountCents: 30000, category: "cogs" }),
    tx({ scope: "business", businessId: 1, type: "expense", amountCents: 20000, category: "advertising" }),
    tx({ scope: "business", businessId: 1, type: "expense", amountCents: 5000, category: "refunds" }),
    tx({ scope: "business", businessId: 1, type: "expense", amountCents: 10000, category: "subscriptions" }),
  ];
  const stats = [{ date: "2026-01-10", orders: 10, visitors: 400, newCustomers: 8, attributedAdRevenueCents: 50000, hours: 10 }];
  const s = summarizeBusiness(txs, stats);
  it("distinguishes gross profit, contribution margin and operating profit", () => {
    expect(s.netRevenueCents).toBe(95000);
    expect(s.grossProfitCents).toBe(65000);
    expect(s.contributionMarginCents).toBe(45000);
    expect(s.operatingProfitCents).toBe(35000);
  });
  it("derives ratios", () => {
    expect(s.conversionRate).toBeCloseTo(0.025);
    expect(s.aovCents).toBe(10000);
    expect(s.cacCents).toBe(2500);
    expect(s.roas).toBeCloseTo(2.5);
    expect(s.hourlyProfitCents).toBe(3500);
  });
  it("returns null rather than Infinity for empty denominators", () => {
    const e = summarizeBusiness([], []);
    expect(e.conversionRate).toBeNull();
    expect(e.aovCents).toBeNull();
    expect(e.roas).toBeNull();
    expect(e.hourlyProfitCents).toBeNull();
  });
});

describe("date ranges", () => {
  it("resolves presets inclusively", () => {
    expect(resolveRange("7d", "2026-03-10")).toEqual({ start: "2026-03-04", end: "2026-03-10" });
    expect(resolveRange("all", "2026-03-10", "2025-01-01").start).toBe("2025-01-01");
    expect(resolveRange("custom", "2026-03-10", null, { start: "2026-02-10", end: "2026-02-01" })).toEqual({ start: "2026-02-01", end: "2026-02-10" });
    expect(previousRange({ start: "2026-03-04", end: "2026-03-10" })).toEqual({ start: "2026-02-25", end: "2026-03-03" });
  });
  it("calendar arithmetic is DST-safe and month-end aware", () => {
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(eachDay("2024-02-28", "2024-03-01")).toHaveLength(3);
    expect(isISODate("2026-02-30")).toBe(false);
    expect(startOfWeek("2026-12-20")).toBe("2026-12-14");
  });
  it("today respects time zone", () => {
    const t = new Date("2026-06-01T03:00:00Z");
    expect(todayIn("America/Los_Angeles", t)).toBe("2026-05-31");
    expect(todayIn("Asia/Tokyo", t)).toBe("2026-06-01");
  });
});

describe("habit consistency", () => {
  const h: Habit = { id: 1, name: "Read", description: null, category: "learning", measurement: "boolean", unit: null, target: null, options: [], cessation: false, reminderTime: null, archived: false, sortOrder: 0, createdAt: "", schedule: { frequency: "daily", weekdays: [], timesPerWeek: null, effectiveFrom: "2026-01-01" } };
  const recs: HabitRecord[] = [
    { habitId: 1, date: "2026-01-01", status: "done", value: null, cravings: null, trigger: null, note: null },
    { habitId: 1, date: "2026-01-02", status: "partial", value: null, cravings: null, trigger: null, note: null },
    { habitId: 1, date: "2026-01-03", status: "missed", value: null, cravings: null, trigger: null, note: null },
    { habitId: 1, date: "2026-01-04", status: "na", value: null, cravings: null, trigger: null, note: null },
  ];
  it("excludes N/A and unrecorded days from the rate, but reports coverage", () => {
    const c = habitConsistency(h, recs, { start: "2026-01-01", end: "2026-01-10" });
    expect(c.rate).toBeCloseTo(0.5);
    expect(c.scheduled).toBe(10);
    expect(c.recorded).toBe(4);
  });
  it("weekday schedules only count scheduled days", () => {
    const w = { ...h, schedule: { ...h.schedule, frequency: "weekdays" as const, weekdays: [1, 3] } };
    expect(habitConsistency(w, [], { start: "2026-01-01", end: "2026-01-14" }).scheduled).toBe(4);
  });
  it("streaks skip N/A and do not erase totals", () => {
    const s = habitStreaks(h, [...recs, { habitId: 1, date: "2026-01-05", status: "done", value: null, cravings: null, trigger: null, note: null }], "2026-01-06");
    expect(s.current).toBe(1);
    expect(s.best).toBe(1);
    expect(s.totalCompleted).toBe(2);
  });
});

describe("missing data handling", () => {
  it("ignores nulls instead of treating them as zero", () => {
    expect(mean([4, null, 6, undefined])).toBe(5);
    expect(mean([null, null])).toBeNull();
    expect(aggregate([1, null, 3], "sum")).toBe(4);
    expect(rolling([1, null, null, 4], 3, 2)).toEqual([null, null, null, null]);
  });
  it("percentage change and division guard against zero", () => {
    expect(pctChange(10, 0)).toBeNull();
    expect(safeDiv(1, 0)).toBeNull();
    expect(pctChange(12, 10)).toBeCloseTo(0.2);
  });
  it("correlations need variance", () => {
    expect(pearson([[1, 1], [1, 2], [1, 3]])).toBeNull();
    expect(spearman([[1, 2], [2, 4], [3, 9], [4, 16]])).toBeCloseTo(1);
  });
});
