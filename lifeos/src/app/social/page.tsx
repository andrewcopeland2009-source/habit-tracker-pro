import { getCtx } from "@/server/context";
import { readRange, type SP } from "@/lib/range";
import { previousRange } from "@/lib/dates";
import { dailyRows, weeklyRows } from "@/analytics/series";
import { mean, sum } from "@/lib/stats";
import { fmtNum, fmtHours, fmtPct } from "@/lib/format";
import { PageHeader, Panel, Metric, EmptyState, Definition } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { TimeChart, HBarList, ScatterPlot } from "@/components/charts";
import { correlate } from "@/analytics/correlations";

export default async function SocialPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { ctx } = await getCtx();
  const { key, range } = readRange(sp, ctx.today, ctx.days[0]?.date, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const inR = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end && d.social);
  const inP = ctx.days.filter((d) => d.date >= prev.start && d.date <= prev.end && d.social);
  const weeksN = Math.max(1, (inR.length || 1) / 7);
  const rows = dailyRows(ctx, range, { social: (d) => d.social?.socialMin, conv: (d) => d.social?.conversations, comfort: (d) => d.social?.commComfort }, ["social"]);
  const weeks = weeklyRows(ctx, range, { social: { get: (d) => d.social?.socialMin, agg: "sum" }, meaningful: { get: (d) => (d.wellbeing?.meaningfulInteraction == null ? null : d.wellbeing.meaningfulInteraction ? 1 : 0), agg: "count" }, newExp: { get: (d) => (d.social?.newExperience ? 1 : null), agg: "count" } });
  const acts = new Map<string, number>();
  for (const d of inR) for (const a of d.social?.activities ?? []) acts.set(a, (acts.get(a) ?? 0) + 1);
  const mi = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end && d.wellbeing?.meaningfulInteraction != null);
  const target = ctx.settings.targets.socialMinPerWeek;
  const cr = correlate(ctx, "social.socialMin", "mind.mood");
  const pts = inR.filter((d) => d.social?.socialMin != null && d.wellbeing?.mood != null).map((d) => ({ x: d.social!.socialMin! / 60, y: d.wellbeing!.mood!, date: d.date }));
  return (
    <div className="space-y-4">
      <PageHeader code="09" title="Social & Communication" subtitle="Time with people, conversations, new experiences and communication comfort." actions={<RangeBar value={key} from={range.start} to={range.end} />} />
      {inR.length === 0 ? <EmptyState body="No social data in this range. Record time with people in step 5 of the nightly check-in." /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
            <Metric label="Social time / week" value={fmtHours((sum(inR.map((d) => d.social?.socialMin)) ?? 0) / weeksN)} sub={`target ${target ? fmtHours(target) : "not set"}`} />
            <Metric label="Conversations / day" value={fmtNum(mean(inR.map((d) => d.social?.conversations)))} sub={`prev ${fmtNum(mean(inP.map((d) => d.social?.conversations)))}`} />
            <Metric label="Meaningful interaction" value={fmtPct(mi.length ? mi.filter((d) => d.wellbeing!.meaningfulInteraction).length / mi.length : null)} sub={`of ${mi.length} recorded days`} />
            <Metric label="New experiences" value={String(inR.filter((d) => d.social?.newExperience).length)} sub="days in range" />
            <Metric label="Communication comfort" value={fmtNum(mean(inR.map((d) => d.social?.commComfort)))} sub="/10 self-rated" />
          </div>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Social time" code="SOC-01" className="xl:col-span-2"><TimeChart data={rows} unit="m" series={[{ key: "social", label: "Minutes", color: "#E08FB4", type: "bar" }, { key: "social_avg", label: "Rolling avg", color: "#D9FF43", dashed: true }]} /></Panel>
            <Panel title="Activities" code="SOC-02">{acts.size ? <HBarList items={[...acts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ label: k, value: v }))} fmt={{ suf: "d" }} color="#E08FB4" /> : <p className="text-sm text-ink-3">No activities tagged.</p>}</Panel>
          </div>
          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Weekly social summary" code="SOC-03"><TimeChart xKey="week" data={weeks.map((w) => ({ ...w, social: w.social == null ? null : (w.social as number) / 60 }))} unit="h" target={target ? target / 60 : null} series={[{ key: "social", label: "Social hours", color: "#E08FB4", type: "bar" }, { key: "meaningful", label: "Meaningful days", color: "#47D993", yAxis: "right" }]} /></Panel>
            <Panel title="Social time vs mood" code="SOC-04">
              {pts.length >= 3 ? <ScatterPlot points={pts} xLabel="Social" xUnit="h" yLabel="Mood" /> : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="More days with both values are needed." />}
              {cr && <Definition>{cr.sufficient ? `Spearman ρ = ${cr.spearman?.toFixed(2)}, n = ${cr.n}. Association only.` : `n = ${cr.n}; at least ${ctx.settings.analytics.minCorrelationObs} paired days are required before a correlation is reported.`}</Definition>}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
