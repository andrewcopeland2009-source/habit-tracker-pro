import type { Ctx } from "./context";
import type { DayRecord } from "@/lib/types";
import { eachDay, type DateRange, startOfWeek, addDays } from "@/lib/dates";
import { rolling, mean, valid } from "@/lib/stats";

/** One row per calendar day in range; unrecorded days hold null so charts show gaps rather than zeros. */
export function dailyRows<K extends string>(ctx: Ctx, range: DateRange, getters: Record<K, (d: DayRecord) => number | null | undefined>, rollingKeys: NoInfer<K>[] = [], window = ctx.settings.analytics.rollingWindow) {
  const by = new Map(ctx.days.map((d) => [d.date, d]));
  const dates = eachDay(range.start, range.end);
  // Rolling averages use data before the range start so the first points aren't artificially sparse.
  const pre = eachDay(addDays(range.start, -(window - 1)), range.end);
  const rows = dates.map((d) => {
    const day = by.get(d);
    const r: Record<string, number | null | string> = { d };
    for (const k of Object.keys(getters) as K[]) r[k] = day ? getters[k](day) ?? null : null;
    return r;
  });
  for (const k of rollingKeys) {
    const vals = pre.map((d) => { const day = by.get(d); return day ? getters[k](day) ?? null : null; });
    const roll = rolling(vals, window, Math.max(2, Math.ceil(window / 3)));
    rows.forEach((r, i) => { r[`${k}_avg`] = roll[i + window - 1]; });
  }
  return rows;
}

export function weeklyRows(ctx: Ctx, range: DateRange, getters: Record<string, { get: (d: DayRecord) => number | null | undefined; agg: "mean" | "sum" | "count" }>) {
  const out: Record<string, number | null | string>[] = [];
  for (let w = startOfWeek(range.start); w <= range.end; w = addDays(w, 7)) {
    const days = ctx.days.filter((d) => d.date >= w && d.date <= addDays(w, 6) && d.date >= range.start && d.date <= range.end);
    const row: Record<string, number | null | string> = { week: w, recorded: days.length };
    for (const [k, g] of Object.entries(getters)) {
      const xs = days.map(g.get);
      row[k] = g.agg === "mean" ? mean(xs) : g.agg === "sum" ? (valid(xs).length ? valid(xs).reduce((a, b) => a + b, 0) : null) : valid(xs).filter((x) => x > 0).length;
    }
    out.push(row);
  }
  return out;
}
