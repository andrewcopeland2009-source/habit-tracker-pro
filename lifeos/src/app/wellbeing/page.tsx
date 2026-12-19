import { getCtx } from "@/server/context";
import { readRange, type SP } from "@/lib/range";
import { previousRange } from "@/lib/dates";
import { dailyRows } from "@/analytics/series";
import { correlate } from "@/analytics/correlations";
import { mean } from "@/lib/stats";
import { fmtNum, fmtHours } from "@/lib/format";
import { PageHeader, Panel, Metric, EmptyState, Definition } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { TimeChart, HBarList, CalendarHeatmap } from "@/components/charts";
import { JournalList } from "@/components/modules/JournalList";
import { HeartHandshake } from "lucide-react";

export default async function WellbeingPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { ctx } = await getCtx();
  const { key, range } = readRange(sp, ctx.today, ctx.days[0]?.date, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const W = (d: (typeof ctx.days)[number]) => d.wellbeing;
  const inR = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end);
  const inP = ctx.days.filter((d) => d.date >= prev.start && d.date <= prev.end);
  const avg = (xs: typeof inR, f: (d: (typeof inR)[number]) => number | null | undefined) => mean(xs.map(f));
  const rows = dailyRows(ctx, range, { mood: (d) => W(d)?.mood, stress: (d) => W(d)?.stress, motivation: (d) => W(d)?.motivation, satisfaction: (d) => W(d)?.satisfaction }, ["mood", "stress"]);
  const count = (f: (d: (typeof inR)[number]) => string[] | undefined) => { const m = new Map<string, number>(); for (const d of inR) for (const x of f(d) ?? []) m.set(x, (m.get(x) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8); };
  const stressors = count((d) => W(d)?.stressors), coping = count((d) => W(d)?.copingStrategies);
  const recent = ctx.days.slice(-7);
  const hardDays = recent.filter((d) => (W(d)?.mood ?? 10) <= 3 && (W(d)?.stress ?? 0) >= 8).length;
  const journal = ctx.days.filter((d) => d.journal && Object.values(d.journal).some(Boolean)).map((d) => ({ date: d.date, j: d.journal!, mood: d.wellbeing?.mood ?? null })).reverse();
  const cs = correlate(ctx, "sleep.duration", "mind.mood");
  const heat = Object.fromEntries(inR.map((d) => [d.date, W(d)?.mood ?? null]));

  return (
    <div className="space-y-4">
      <PageHeader code="08" title="Mental Wellbeing" subtitle="Self-reported mood, stress and reflection. Personal observations — not diagnoses or clinical assessments." actions={<RangeBar value={key} from={range.start} to={range.end} />} />
      <div className={`panel p-4 flex gap-3 items-start ${hardDays >= 3 ? "border-warn/50" : ""}`}>
        <HeartHandshake size={18} className={hardDays >= 3 ? "text-warn shrink-0 mt-0.5" : "text-ink-3 shrink-0 mt-0.5"} />
        <div className="text-sm text-ink-2 space-y-1">
          {hardDays >= 3 ? <p className="text-ink">You've recorded several difficult days recently ({hardDays} of the last 7 with low mood and high stress). That sounds hard.</p> : <p>Everyone has hard stretches.</p>}
          <p>If things feel heavy, talking with someone you trust — a parent or guardian, teacher, school counsellor, friend, doctor or other qualified professional — can really help. If you ever feel unsafe or in crisis, contact local emergency services or a crisis line right away (in the US, call or text <b className="text-ink">988</b>).</p>
        </div>
      </div>
      {inR.filter((d) => d.wellbeing).length === 0 ? <EmptyState body="No wellbeing data in this range. Rate mood and stress in step 5 of the nightly check-in." /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
            <Metric label="Mood" value={fmtNum(avg(inR, (d) => W(d)?.mood))} sub={`prev ${fmtNum(avg(inP, (d) => W(d)?.mood))} · /10`} />
            <Metric label="Stress" value={fmtNum(avg(inR, (d) => W(d)?.stress))} sub={`prev ${fmtNum(avg(inP, (d) => W(d)?.stress))} · /10`} />
            <Metric label="Motivation" value={fmtNum(avg(inR, (d) => W(d)?.motivation))} sub="/10" />
            <Metric label="Satisfaction" value={fmtNum(avg(inR, (d) => W(d)?.satisfaction))} sub="/10" />
            <Metric label="Connection" value={fmtNum(avg(inR, (d) => W(d)?.connection))} sub="/10" />
            <Metric label="Relaxation / day" value={fmtHours(avg(inR, (d) => W(d)?.relaxMin))} sub="recorded days" />
          </div>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Mood & stress" code="MND-01" className="xl:col-span-2">
              <TimeChart data={rows} yDomain={[0, 10]} series={[{ key: "mood", label: "Mood", color: "#47D993" }, { key: "mood_avg", label: "Mood avg", color: "#47D993", dashed: true }, { key: "stress", label: "Stress", color: "#E8B85A" }, { key: "stress_avg", label: "Stress avg", color: "#E8B85A", dashed: true }]} />
              {cs?.sufficient && <Definition>Sleep duration and same-day mood: Spearman ρ = {cs.spearman?.toFixed(2)} across {cs.n} days. Association only — not evidence of cause.</Definition>}
            </Panel>
            <Panel title="Mood calendar" code="MND-02"><CalendarHeatmap values={heat} start={range.start} end={range.end} label="Mood" fmt={{ suf: "/10" }} color="#47D993" min={1} max={10} /></Panel>
          </div>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Recorded stressors" code="MND-03">{stressors.length ? <HBarList items={stressors.map(([k, v]) => ({ label: k, value: v }))} fmt={{ suf: "d" }} color="#E8B85A" /> : <p className="text-sm text-ink-3">None recorded in this range.</p>}</Panel>
            <Panel title="Coping strategies used" code="MND-04">{coping.length ? <HBarList items={coping.map(([k, v]) => ({ label: k, value: v }))} fmt={{ suf: "d" }} color="#47D993" /> : <p className="text-sm text-ink-3">None recorded in this range.</p>}</Panel>
            <Panel title="Motivation & satisfaction" code="MND-05"><TimeChart data={rows} height={200} yDomain={[0, 10]} series={[{ key: "motivation", label: "Motivation", color: "#B89CFF" }, { key: "satisfaction", label: "Satisfaction", color: "#6F9FFF" }]} /></Panel>
          </div>
        </>
      )}
      <Panel title="Journal" code="MND-JRN" id="journal"><JournalList entries={journal} /></Panel>
    </div>
  );
}
