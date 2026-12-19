import { getCtx } from "@/server/context";
import { readRange, str, type SP } from "@/lib/range";
import { previousRange, startOfWeek, addDays } from "@/lib/dates";
import { loadExercise } from "@/server/repo";
import { dailyRows } from "@/analytics/series";
import { mean, sum, max } from "@/lib/stats";
import { fmtNum, fmtHours, fmtDate } from "@/lib/format";
import { PageHeader, Panel, Metric, EmptyState, Definition } from "@/components/ui";
import { RangeBar, ParamSelect } from "@/components/ui/RangeBar";
import { TimeChart, HBarList, CalendarHeatmap } from "@/components/charts";
import { SessionEditor, SessionList, Library, type Session } from "@/components/modules/PerformanceClient";

export default async function PerformancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const ex = loadExercise(c);
  const sessions: Session[] = ex.sessions.map((s) => ({ ...s, sets: ex.sets.filter((x) => x.sessionId === s.id).sort((a, b) => a.setIndex - b.setIndex) })).reverse();
  const { key, range } = readRange(sp, ctx.today, ctx.days[0]?.date ?? ex.sessions[0]?.date, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const inR = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end && d.activity);
  const inP = ctx.days.filter((d) => d.date >= prev.start && d.date <= prev.end && d.activity);
  const weeks = Math.max(1, ((Date.parse(range.end) - Date.parse(range.start)) / 86400000 + 1) / 7);
  const activeDays = inR.filter((d) => d.activity!.active).length;
  const rows = dailyRows(ctx, range, { min: (d) => (d.activity?.active === false ? 0 : d.activity?.durationMin), enjoy: (d) => d.activity?.enjoyment, energy: (d) => d.activity?.energy, discomfort: (d) => d.activity?.discomfort, recovery: (d) => d.sleep?.recovery });
  const types = new Map<string, number>();
  for (const d of inR) if (d.activity!.active && d.activity!.activityType) types.set(d.activity!.activityType, (types.get(d.activity!.activityType) ?? 0) + 1);
  const weekly: { week: string; active: number; minutes: number | null }[] = [];
  for (let w = startOfWeek(range.start); w <= range.end; w = addDays(w, 7)) { const ds = inR.filter((d) => d.date >= w && d.date <= addDays(w, 6)); weekly.push({ week: w, active: ds.filter((d) => d.activity!.active).length, minutes: sum(ds.map((d) => (d.activity!.active ? d.activity!.durationMin : 0))) }); }
  // Training load (minutes × RPE) vs next-morning recovery — shown side by side, no causal claim.
  const loadRows = ex.sessions.filter((s) => s.date >= range.start && s.date <= range.end).map((s) => ({ d: s.date, load: s.durationMin != null && s.exertion != null ? s.durationMin * s.exertion : null, recovery: ctx.days.find((d) => d.date === addDays(s.date, 1))?.sleep?.recovery ?? null }));
  const selEx = Number(str(sp.ex)) || ex.library.find((l) => ex.sets.some((s) => s.exerciseId === l.id))?.id;
  const exTrend = ex.sessions.map((s) => { const sets = ex.sets.filter((x) => x.sessionId === s.id && x.exerciseId === selEx); return sets.length ? { d: s.date, best: max(sets.map((x) => x.resistance)), volume: sum(sets.map((x) => (x.reps ?? 0) * (x.resistance ?? 0))) || null, reps: sum(sets.map((x) => x.reps)) } : null; }).filter(Boolean) as { d: string; best: number | null; volume: number | null; reps: number | null }[];
  const heat = Object.fromEntries(inR.map((d) => [d.date, d.activity!.active ? (d.activity!.durationMin ?? 1) : 0]));
  const t = ctx.settings.targets;
  const guidance = ctx.profile.ageRange && ctx.profile.ageRange === "13-17" ? "HHS guidance for ages 6–17: 60 minutes or more of moderate-to-vigorous activity daily." : "HHS guidance for adults: 150–300 minutes of moderate activity per week, plus muscle-strengthening on 2+ days.";

  return (
    <div className="space-y-4">
      <PageHeader code="04" title="Physical Performance" subtitle="Training, activity and recovery. Rest days are part of training — no appearance ratings, ever." actions={<><RangeBar value={key} from={range.start} to={range.end} /><SessionEditor lib={ex.library} today={ctx.today} autoOpen={str(sp.new) === "1"} /></>} />
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        <Metric label="Active days / week" value={fmtNum(activeDays / weeks)} sub={`target ${t.activeDaysPerWeek ?? "not set"}`} />
        <Metric label="Active minutes / week" value={fmtNum((sum(inR.map((d) => (d.activity!.active ? d.activity!.durationMin : 0))) ?? 0) / weeks, 0)} sub={`prev ${fmtNum((sum(inP.map((d) => (d.activity!.active ? d.activity!.durationMin : 0))) ?? 0) / weeks, 0)}`} />
        <Metric label="Rest days" value={String(inR.filter((d) => d.activity!.active === false).length)} sub="recorded in range" />
        <Metric label="Enjoyment" value={fmtNum(mean(inR.map((d) => d.activity!.enjoyment)))} sub="/10 on active days" />
        <Metric label="Sessions logged" value={String(ex.sessions.filter((s) => s.date >= range.start && s.date <= range.end).length)} sub={`${ex.sessions.length} all time`} />
        <Metric label="Discomfort ≥6" value={String(inR.filter((d) => (d.activity!.discomfort ?? 0) >= 6).length)} tone={inR.filter((d) => (d.activity!.discomfort ?? 0) >= 6).length >= 3 ? "warn" : undefined} sub="days — see note below" />
      </div>
      {inR.length === 0 && sessions.length === 0 ? <EmptyState body="No activity recorded yet. Use step 2 of the nightly check-in, or log a detailed session here." /> : (
        <>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Activity minutes" code="FIT-01" className="xl:col-span-2"><TimeChart data={rows} unit="m" series={[{ key: "min", label: "Active minutes", color: "#47D993", type: "bar" }]} /><Definition>Rest days show as 0; unrecorded days are left blank. {guidance} General guidance, not a personal prescription.</Definition></Panel>
            <Panel title="Activity frequency" code="FIT-02"><CalendarHeatmap values={heat} start={range.start} end={range.end} label="Active minutes" color="#47D993" min={0} max={90} fmt={{ suf: " min", map: { "0": "rest day" } }} /></Panel>
          </div>
          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Weekly consistency" code="FIT-03"><TimeChart xKey="week" data={weekly} series={[{ key: "active", label: "Active days", color: "#47D993", type: "bar" }]} target={t.activeDaysPerWeek} targetLabel="TARGET" yDomain={[0, 7]} /></Panel>
            <Panel title="Activity types" code="FIT-04">{types.size ? <HBarList items={[...types.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }))} fmt={{ suf: "d" }} color="#47D993" /> : <p className="text-sm text-ink-3">No activity types recorded.</p>}</Panel>
            <Panel title="Energy, enjoyment & discomfort" code="FIT-05"><TimeChart data={rows} yDomain={[0, 10]} height={200} series={[{ key: "energy", label: "Energy", color: "#D9FF43" }, { key: "enjoy", label: "Enjoyment", color: "#47D993" }, { key: "discomfort", label: "Discomfort", color: "#E06C75" }]} /></Panel>
          </div>
          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Training load vs next-day recovery" code="FIT-06">
              {loadRows.length >= 2 ? <TimeChart data={loadRows} series={[{ key: "load", label: "Load (min × RPE)", color: "#E8B85A", type: "bar" }, { key: "recovery", label: "Next-day recovery", color: "#6FD6C6", yAxis: "right" }]} rightUnit="" /> : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="Log sessions with duration and exertion to compare load with recovery." />}
              <Definition>Load = session minutes × perceived exertion (RPE). Shown alongside the next morning's self-rated recovery for your own pattern-spotting; this is not a causal model.</Definition>
            </Panel>
            <Panel title="Exercise progression" code="FIT-07" actions={
              <ParamSelect param="ex" label="Exercise" value={String(selEx ?? "")} options={ex.library.map((l) => ({ value: String(l.id), label: l.name }))} />
            }>
              {exTrend.length >= 2 ? <TimeChart data={exTrend} series={[{ key: "best", label: "Top resistance", color: "#D9FF43" }, { key: "reps", label: "Total reps", color: "#6F9FFF", yAxis: "right" }]} yDomain={["auto", "auto"]} /> : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="Log this exercise in at least two sessions." />}
            </Panel>
          </div>
        </>
      )}
      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Sessions" code="FIT-LOG" className="xl:col-span-2">{sessions.length ? <SessionList sessions={sessions} lib={ex.library} today={ctx.today} /> : <EmptyState compact body="No detailed sessions logged." />}</Panel>
        <Panel title="Exercise library" code="FIT-LIB"><Library lib={ex.library} units={ctx.settings.preferences.units} /></Panel>
      </div>
      <p className="text-xs text-ink-3">If you notice pain or discomfort that keeps coming back, ease off and talk with a parent/guardian, coach, physiotherapist or doctor. Last session: {sessions[0] ? fmtDate(sessions[0].date, "long") : "—"} · avg recorded active time {fmtHours(mean(inR.filter((d) => d.activity!.active).map((d) => d.activity!.durationMin)))}.</p>
    </div>
  );
}
