import { getCtx } from "@/server/context";
import { readRange, type SP } from "@/lib/range";
import { previousRange, eachDay } from "@/lib/dates";
import { dailyRows, weeklyRows } from "@/analytics/series";
import { correlate } from "@/analytics/correlations";
import { mean, valid, linreg, histogram } from "@/lib/stats";
import { clockStdDev, clockMean, parseClock, formatClock, bedtimeAxis } from "@/lib/time";
import { fmtHours, fmtNum, fmtPct, fmtSigned } from "@/lib/format";
import { PageHeader, Panel, Metric, EmptyState, Definition, DataKind } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { TimeChart, ScatterPlot, CalendarHeatmap, Histogram } from "@/components/charts";
import { SleepSchedule } from "@/components/charts/SleepSchedule";
import * as s from "@/db/schema";
import { safeJson } from "@/lib/format";

export default async function HealthPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const { key, range } = readRange(sp, ctx.today, ctx.days[0]?.date, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const t = ctx.settings.targets;
  const inR = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end);
  const inP = ctx.days.filter((d) => d.date >= prev.start && d.date <= prev.end);
  const rows = dailyRows(ctx, range, {
    sleep: (d) => (d.sleep?.durationMin != null ? +(d.sleep.durationMin / 60).toFixed(2) : null),
    quality: (d) => d.sleep?.quality, energy: (d) => d.sleep?.morningEnergy, recovery: (d) => d.sleep?.recovery,
  }, ["sleep", "energy"]);
  const m = (xs: typeof inR, f: (d: (typeof inR)[number]) => number | null | undefined) => mean(xs.map(f));
  const sleepA = m(inR, (d) => d.sleep?.durationMin), sleepP = m(inP, (d) => d.sleep?.durationMin);
  const beds = inR.map((d) => parseClock(d.sleep?.bedtime)).filter((x): x is number => x != null);
  const wakes = inR.map((d) => parseClock(d.sleep?.wakeTime)).filter((x): x is number => x != null);
  const bedSd = clockStdDev(beds), wakeSd = clockStdDev(wakes);
  const activeRec = inR.filter((d) => d.activity?.active != null);
  const meals = inR.filter((d) => d.activity?.regularMeals);
  const corr = correlate(ctx, "sleep.duration", "sleep.morningEnergy");
  const scatter = inR.filter((d) => d.sleep?.durationMin != null && d.sleep?.morningEnergy != null).map((d) => ({ x: +(d.sleep!.durationMin! / 60).toFixed(2), y: d.sleep!.morningEnergy!, date: d.date }));
  const heat = Object.fromEntries(inR.map((d) => [d.date, d.sleep?.durationMin != null ? d.sleep.durationMin / 60 : null]));
  const weeks = weeklyRows(ctx, range, {
    sleep: { get: (d) => (d.sleep?.durationMin != null ? d.sleep.durationMin / 60 : null), agg: "mean" },
    recovery: { get: (d) => d.sleep?.recovery, agg: "mean" }, energy: { get: (d) => d.sleep?.morningEnergy, agg: "mean" },
    active: { get: (d) => (d.activity?.active == null ? null : d.activity.active ? 1 : 0), agg: "count" },
    rest: { get: (d) => (d.activity?.active === false ? 1 : null), agg: "count" },
  });
  const bedHist = histogram(beds.map((b) => bedtimeAxis(b) / 60), 12);
  const refs = c.db.select().from(s.benchmarks).all().filter((b) => b.metricKey === "sleep.duration");
  const srcs = c.db.select().from(s.benchmarkSources).all();
  const ageRef = refs.find((r) => ctx.profile.ageRange && safeJson<string[]>(r.ageRanges, []).includes(ctx.profile.ageRange));
  const schedule = eachDay(range.start, range.end).map((d) => { const day = ctx.days.find((x) => x.date === d); return { d, bed: day?.sleep?.sleepOnset ?? day?.sleep?.bedtime ?? null, wake: day?.sleep?.wakeTime ?? null }; });

  return (
    <div className="space-y-4">
      <PageHeader code="03" title="Health & Recovery" subtitle="Sleep, energy, recovery, activity, rest and meal regularity — from your own records." actions={<RangeBar value={key} from={range.start} to={range.end} />} />
      {inR.length === 0 ? (
        <EmptyState body="No check-ins in this range. Record sleep and recovery in the nightly check-in to populate this module." />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
            <Metric label="Avg sleep" value={fmtHours(sleepA)} sub={`prev ${fmtHours(sleepP)} · ${sleepA != null && sleepP != null ? fmtSigned((sleepA - sleepP) / 60 * 60, 0, " min") : "—"}`} />
            <Metric label="Bedtime variability" value={bedSd == null ? "—" : `±${Math.round(bedSd)}m`} sub={`mean ${formatClock(clockMean(beds))}`} />
            <Metric label="Wake variability" value={wakeSd == null ? "—" : `±${Math.round(wakeSd)}m`} sub={`mean ${formatClock(clockMean(wakes))}`} />
            <Metric label="Sleep quality" value={fmtNum(m(inR, (d) => d.sleep?.quality))} sub="mean /10" />
            <Metric label="Morning energy" value={fmtNum(m(inR, (d) => d.sleep?.morningEnergy))} sub={`prev ${fmtNum(m(inP, (d) => d.sleep?.morningEnergy))}`} />
            <Metric label="Active / rest days" value={`${activeRec.filter((d) => d.activity?.active).length} / ${activeRec.filter((d) => d.activity?.active === false).length}`} sub="rest days are part of the plan" />
            <Metric label="Regular meals" value={fmtPct(meals.length ? meals.filter((d) => d.activity?.regularMeals === "yes").length / meals.length : null)} sub={`${meals.length} days recorded`} />
          </div>

          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Sleep duration" code="HLT-01" className="xl:col-span-2" actions={<DataKind kind="recorded" />}>
              <TimeChart data={rows} unit="h" target={t.sleepHours} targetLabel={t.sleepHours ? `TARGET ${t.sleepHours}H` : undefined} yDomain={[0, 12]}
                series={[{ key: "sleep", label: "Sleep (h)", color: "#6F9FFF" }, { key: "sleep_avg", label: `${ctx.settings.analytics.rollingWindow}-day rolling avg`, color: "#D9FF43", dashed: true }]}
                summary={`Average ${fmtHours(sleepA)} over ${valid(rows.map((r) => r.sleep as number)).length} nights.`} />
              <Definition>Duration = wake time − sleep onset (or bedtime if onset wasn't recorded), crossing midnight. Gaps are unrecorded nights, not zero sleep.</Definition>
            </Panel>
            <Panel title="Age-appropriate reference" code="REF">
              {ageRef ? (
                <div className="space-y-2 text-sm">
                  <div className="font-mono text-2xl num">{ageRef.rangeMin}{ageRef.rangeMax ? `–${ageRef.rangeMax}` : "+"} h</div>
                  <p className="text-ink-2">{ageRef.definition}</p>
                  <p className="text-xs text-ink-3">{ageRef.demographic} · {srcs.find((x) => x.id === ageRef.sourceId)?.organization}</p>
                  <a className="text-xs text-info break-all" href={srcs.find((x) => x.id === ageRef.sourceId)?.url} target="_blank" rel="noreferrer">{srcs.find((x) => x.id === ageRef.sourceId)?.title}</a>
                  <p className="text-[11px] text-ink-3">{ageRef.limitations} General guidance — not a personalized medical conclusion.</p>
                  <DataKind kind="reference" />
                </div>
              ) : (
                <p className="text-sm text-ink-3">Set an age range in Settings → Preferences to show the matching published recommendation. {refs.length} sleep references are available in Benchmark Intelligence.</p>
              )}
            </Panel>
          </div>

          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Bedtime consistency · sleep schedule" code="HLT-02"><SleepSchedule rows={schedule} targetBed={t.bedtime} targetWake={t.wakeTime} /></Panel>
            <Panel title="Sleep calendar" code="HLT-03"><CalendarHeatmap values={heat} start={range.start} end={range.end} label="Sleep hours" fmt={{ t: "hours", scale: 60 }} color="#6F9FFF" min={4} max={10} /></Panel>
          </div>

          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Energy vs sleep" code="HLT-04" className="xl:col-span-2">
              {scatter.length >= 3 ? <ScatterPlot points={scatter} xLabel="Sleep" xUnit="h" yLabel="Morning energy" trend={linreg(scatter.map((p) => [p.x, p.y]))} /> : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="Record sleep times and morning energy on more days." />}
              {corr && (
                <Definition>
                  {corr.sufficient
                    ? `All-time Spearman ρ = ${corr.spearman?.toFixed(2)} (95% CI ${corr.ci ? `${corr.ci[0].toFixed(2)} to ${corr.ci[1].toFixed(2)}` : "n/a"}) over ${corr.n} nights with both values. An association only — it doesn't show that sleep causes energy changes. The dashed line is a least-squares fit within this range.`
                    : `Only ${corr.n} nights have both values; at least ${ctx.settings.analytics.minCorrelationObs} are required before a correlation is reported.`}
                </Definition>
              )}
            </Panel>
            <Panel title="Bedtime distribution" code="HLT-05">
              {beds.length >= 5 ? <Histogram bins={bedHist} fmtX={{ t: "clock", scale: 60 }} /> : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="At least 5 recorded bedtimes are needed." />}
            </Panel>
          </div>

          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Energy & recovery trend" code="HLT-06">
              <TimeChart data={rows} unit="" yDomain={[0, 10]} series={[{ key: "energy", label: "Morning energy", color: "#47D993" }, { key: "energy_avg", label: "Rolling avg", color: "#D9FF43", dashed: true }, { key: "recovery", label: "Recovery", color: "#6FD6C6" }]} />
            </Panel>
            <Panel title="Weekly recovery summary" code="HLT-07" bodyClass="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="micro text-left border-b border-line">{["Week of", "Days", "Sleep", "Recovery", "Energy", "Active", "Rest"].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}</tr></thead>
                  <tbody className="font-mono num">
                    {weeks.slice().reverse().map((w) => (
                      <tr key={String(w.week)} className="border-b border-line/50">
                        <td className="px-3 py-1.5">{String(w.week)}</td><td className="px-3">{String(w.recorded)}</td>
                        <td className="px-3">{w.sleep == null ? "—" : fmtHours((w.sleep as number) * 60)}</td><td className="px-3">{fmtNum(w.recovery as number)}</td>
                        <td className="px-3">{fmtNum(w.energy as number)}</td><td className="px-3">{String(w.active)}</td><td className="px-3">{String(w.rest)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
