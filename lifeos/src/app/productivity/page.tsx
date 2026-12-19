import { getCtx } from "@/server/context";
import { readRange, type SP } from "@/lib/range";
import { previousRange, weekday } from "@/lib/dates";
import { dailyRows, weeklyRows } from "@/analytics/series";
import { mean, valid, sum } from "@/lib/stats";
import { fmtNum, fmtPct, fmtHours } from "@/lib/format";
import { PageHeader, Panel, Metric, EmptyState, Definition, DataKind } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { TimeChart, StackedBars, HBarList, CalendarHeatmap } from "@/components/charts";
import { Donut } from "@/components/charts/Donut";
import type { DayRecord } from "@/lib/types";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function ProductivityPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { ctx } = await getCtx();
  const { key, range } = readRange(sp, ctx.today, ctx.days[0]?.date, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const t = ctx.settings.targets;
  const inR = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end);
  const inP = ctx.days.filter((d) => d.date >= prev.start && d.date <= prev.end);
  const P = (d: DayRecord) => d.productivity;
  const avg = (xs: DayRecord[], f: (d: DayRecord) => number | null | undefined) => mean(xs.map(f));

  // 24h allocation: averages over days where the section was recorded; remainder is "unrecorded", not "wasted".
  const alloc = [
    { label: "Sleep", value: (avg(inR, (d) => d.sleep?.durationMin) ?? 0) / 60, color: "#6F9FFF" },
    { label: "Job", value: avg(inR, (d) => P(d)?.jobHours) ?? 0, color: "#9299A3" },
    { label: "Business", value: avg(inR, (d) => P(d)?.businessHours) ?? 0, color: "#E8B85A" },
    { label: "Learning", value: avg(inR, (d) => P(d)?.learningHours) ?? 0, color: "#B89CFF" },
    { label: "Household", value: avg(inR, (d) => P(d)?.householdHours) ?? 0, color: "#6FD6C6" },
    { label: "Exercise", value: (avg(inR, (d) => (d.activity?.active ? d.activity.durationMin : d.activity ? 0 : null)) ?? 0) / 60, color: "#47D993" },
    { label: "Social", value: (avg(inR, (d) => d.social?.socialMin) ?? 0) / 60, color: "#E08FB4" },
    { label: "Relaxation", value: (avg(inR, (d) => d.wellbeing?.relaxMin) ?? 0) / 60, color: "#D9FF43" },
  ].filter((x) => x.value > 0.05);
  const used = alloc.reduce((a, x) => a + x.value, 0);
  const segs = [...alloc, ...(used < 24 ? [{ label: "Unrecorded / other", value: 24 - used, color: "#59616D", dashed: true }] : [])];

  const rows = dailyRows(ctx, range, {
    focus: (d) => (P(d)?.focusMin != null ? P(d)!.focusMin! / 60 : null), screen: (d) => (P(d)?.screenMin != null ? P(d)!.screenMin! / 60 : null),
    job: (d) => P(d)?.jobHours, business: (d) => P(d)?.businessHours, learning: (d) => P(d)?.learningHours, household: (d) => P(d)?.householdHours,
    done: (d) => P(d)?.tasksCompleted, planned: (d) => P(d)?.tasksPlanned,
  }, ["focus"]);
  const weeks = weeklyRows(ctx, range, {
    job: { get: (d) => P(d)?.jobHours, agg: "sum" }, business: { get: (d) => P(d)?.businessHours, agg: "sum" }, learning: { get: (d) => P(d)?.learningHours, agg: "sum" }, household: { get: (d) => P(d)?.householdHours, agg: "sum" },
  });
  const planned = inR.filter((d) => P(d)?.tasksPlanned);
  const completion = planned.length ? sum(planned.map((d) => P(d)!.tasksCompleted))! / sum(planned.map((d) => P(d)!.tasksPlanned))! : null;
  const distr = new Map<string, number>();
  for (const d of inR) for (const x of P(d)?.distractions ?? []) distr.set(x, (distr.get(x) ?? 0) + 1);
  const dow = DOW.map((name, i) => { const ds = inR.filter((d) => weekday(d.date) === i); return { d: name, focus: mean(ds.map((d) => (P(d)?.focusMin != null ? P(d)!.focusMin! / 60 : null))), n: ds.filter((d) => P(d)?.focusMin != null).length }; });
  const prio = inR.filter((d) => P(d)?.prioritiesDone);
  const learnWeek = (sum(inR.map((d) => P(d)?.learningHours)) ?? 0) / Math.max(1, inR.length / 7);
  const heat = Object.fromEntries(inR.map((d) => [d.date, P(d)?.focusMin ?? null]));

  return (
    <div className="space-y-4">
      <PageHeader code="07" title="Productivity & Time" subtitle="Where recorded hours go. Unrecorded time is unrecorded — never assumed wasted." actions={<RangeBar value={key} from={range.start} to={range.end} />} />
      {inR.filter((d) => d.productivity).length === 0 ? <EmptyState body="No productivity data in this range. Record work, learning and focus in step 3 of the nightly check-in." /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
            <Metric label="Focus / day" value={fmtHours(avg(inR, (d) => P(d)?.focusMin))} sub={`target ${t.focusMinPerDay ? fmtHours(t.focusMinPerDay) : "not set"} · prev ${fmtHours(avg(inP, (d) => P(d)?.focusMin))}`} />
            <Metric label="Screen time / day" value={fmtHours(avg(inR, (d) => P(d)?.screenMin))} sub={`limit ${t.screenMinPerDay ? fmtHours(t.screenMinPerDay) : "not set"}`} />
            <Metric label="Task completion" value={fmtPct(completion)} sub={`${planned.length} days with a plan`} />
            <Metric label="Priorities done" value={fmtPct(prio.length ? prio.filter((d) => P(d)!.prioritiesDone === "yes").length / prio.length : null)} sub={`${prio.length} days recorded`} />
            <Metric label="Learning / week" value={`${fmtNum(learnWeek, 1)} h`} sub={`target ${t.learningHoursPerWeek ?? "not set"}`} />
            <Metric label="Business / day" value={`${fmtNum(avg(inR, (d) => P(d)?.businessHours), 1)} h`} sub="on recorded days" />
          </div>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="24-hour allocation" code="PRD-01" actions={<DataKind kind="estimate" />}>
              <Donut segments={segs} total={24} center="24h" />
              <Definition>Each category is averaged over days on which it was recorded, so the circle is an approximation of a typical day. The grey remainder is time that wasn't recorded (travel, meals, rest, anything else) — it is not counted as wasted.</Definition>
            </Panel>
            <Panel title="Focus & screen time" code="PRD-02" className="xl:col-span-2">
              <TimeChart data={rows} unit="h" target={t.focusMinPerDay ? t.focusMinPerDay / 60 : null} targetLabel="FOCUS TARGET" series={[{ key: "focus", label: "Focus (h)", color: "#D9FF43" }, { key: "focus_avg", label: "Rolling avg", color: "#D9FF43", dashed: true }, { key: "screen", label: "Discretionary screen (h)", color: "#E8B85A" }]} />
            </Panel>
          </div>
          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Weekly time distribution" code="PRD-03">
              <StackedBars xKey="week" data={weeks} unit="h" series={[{ key: "job", label: "Job", color: "#9299A3" }, { key: "business", label: "Business", color: "#E8B85A" }, { key: "learning", label: "Learning", color: "#B89CFF" }, { key: "household", label: "Household", color: "#6FD6C6" }]} />
            </Panel>
            <Panel title="Planned vs completed tasks" code="PRD-04">
              <TimeChart data={rows} series={[{ key: "planned", label: "Planned", color: "#59616D", type: "bar" }, { key: "done", label: "Completed", color: "#47D993", type: "bar" }]} />
            </Panel>
          </div>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Focus by day of week" code="PRD-05">
              <HBarList items={dow.map((x) => ({ label: x.d, value: x.focus ?? 0, sub: `n=${x.n}` }))} fmt={{ d: 1, suf: " h" }} color="#D9FF43" />
              <Definition>Mean focus hours per weekday in this range; n = days with a focus value.</Definition>
            </Panel>
            <Panel title="Reported distractions" code="PRD-06">
              {distr.size ? <HBarList items={[...distr.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ label: k, value: v }))} fmt={{ suf: " d" }} color="#E06C75" /> : <p className="text-sm text-ink-3">No distractions recorded in this range.</p>}
            </Panel>
            <Panel title="Focus calendar" code="PRD-07">
              <CalendarHeatmap values={heat} start={range.start} end={range.end} label="Focus" fmt={{ t: "hours" }} min={0} max={Math.max(240, ...valid(Object.values(heat)))} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
