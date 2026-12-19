import { getCtx } from "@/server/context";
import { readRange, str, type SP } from "@/lib/range";
import { previousRange, eachDay } from "@/lib/dates";
import { habitConsistency, habitStreaks, cessationProgress, isScheduled, STATUS_SCORE } from "@/lib/habits";
import { loadHabits } from "@/server/repo";
import { fmtPct, fmtNum, fmtDate } from "@/lib/format";
import { mean } from "@/lib/stats";
import { PageHeader, Panel, Metric, EmptyState, Definition, Tag, ProgressBar } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { CalendarHeatmap, TimeChart } from "@/components/charts";
import { HabitEditor, HabitAdmin, QuickRecord } from "@/components/modules/HabitsClient";

export default async function HabitsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const all = loadHabits(c, true);
  const active = all.filter((h) => !h.archived), archived = all.filter((h) => h.archived);
  const { key, range } = readRange(sp, ctx.today, ctx.habitRecords[0]?.date, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const recs = ctx.habitRecords;
  const stats = active.map((h) => ({ h, c: habitConsistency(h, recs, range), p: habitConsistency(h, recs, prev), s: habitStreaks(h, recs, ctx.today), cess: h.cessation ? cessationProgress(h, recs, ctx.today) : null }));
  const overall = mean(stats.map((x) => x.c.rate));
  const overallPrev = mean(stats.map((x) => x.p.rate));
  const todayRec = new Map(recs.filter((r) => r.date === ctx.today).map((r) => [r.habitId, r]));
  const dueToday = active.filter((h) => isScheduled(h, ctx.today));
  const days = eachDay(range.start, range.end);
  const daily = days.map((d) => { const r = recs.filter((x) => x.date === d && active.some((h) => h.id === x.habitId)).map((x) => STATUS_SCORE[x.status]).filter((x): x is number => x != null); return { d, rate: r.length ? (r.reduce((a, b) => a + b, 0) / r.length) * 100 : null }; });

  return (
    <div className="space-y-4">
      <PageHeader code="10" title="Habit System" subtitle="Consistency against your own schedules. Missed days are information, not failure — and unrecorded days are never counted as missed." actions={<><RangeBar value={key} from={range.start} to={range.end} /><HabitEditor autoOpen={str(sp.new) === "1"} /></>} />
      {active.length === 0 ? <EmptyState body="No active habits. Create one to start tracking consistency." action={<HabitEditor label="Create habit" />} /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Metric label="Overall consistency" value={fmtPct(overall)} sub={`prev ${fmtPct(overallPrev)}`} />
            <Metric label="Active habits" value={String(active.length)} sub={`${archived.length} archived`} />
            <Metric label="Due today" value={`${dueToday.filter((h) => todayRec.has(h.id)).length} / ${dueToday.length}`} sub="recorded today" />
            <Metric label="Best current streak" value={String(Math.max(0, ...stats.map((x) => x.s.current)))} sub="scheduled days in a row" />
          </div>
          <Panel title={`Today · ${fmtDate(ctx.today, "long")}`} code="HAB-01">
            <ul className="divide-y divide-line/60">
              {active.map((h) => { const r = todayRec.get(h.id); const due = isScheduled(h, ctx.today); return (
                <li key={h.id} className="py-2 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[160px]"><div className="text-sm">{h.name} {h.cessation && <Tag tone="info">reducing</Tag>}</div><div className="micro">{due ? "scheduled today" : "not scheduled today"}{h.reminderTime && ` · reminder ${h.reminderTime}`}</div></div>
                  <QuickRecord h={h} date={ctx.today} current={r?.status ?? null} value={r?.value ?? null} />
                </li>); })}
            </ul>
            <Definition>Tap a status to record it; tap it again to clear. Use the nightly check-in to record past dates.</Definition>
          </Panel>
          <Panel title="Daily completion" code="HAB-02"><TimeChart data={daily} unit="%" yDomain={[0, 100]} series={[{ key: "rate", label: "Completion of recorded habits", color: "#47D993", type: "area" }]} /></Panel>
          <div className="grid xl:grid-cols-2 gap-4">
            {stats.map(({ h, c: cs, p, s, cess }) => {
              const heat = Object.fromEntries(recs.filter((r) => r.habitId === h.id && r.date >= range.start && r.date <= range.end).map((r) => [r.date, STATUS_SCORE[r.status]]));
              return (
                <Panel key={h.id} id={`habit-${h.id}`} title={h.name} code={h.category.toUpperCase().slice(0, 8)} actions={<HabitAdmin h={h} />}>
                  <div className="grid grid-cols-4 gap-2 mb-3 text-center">
                    <div><div className="micro">Consistency</div><div className="font-mono num text-lg">{fmtPct(cs.rate)}</div><div className="micro">prev {fmtPct(p.rate)}</div></div>
                    <div><div className="micro">Coverage</div><div className="font-mono num text-lg">{fmtPct(cs.coverage)}</div><div className="micro">{cs.recorded} recorded</div></div>
                    <div><div className="micro">Streak</div><div className="font-mono num text-lg">{s.current}</div><div className="micro">best {s.best}</div></div>
                    <div><div className="micro">Total done</div><div className="font-mono num text-lg">{s.totalCompleted}</div><div className="micro">all time</div></div>
                  </div>
                  <ProgressBar value={cs.rate} color="#47D993" label={`${h.name} consistency`} />
                  <div className="mt-3"><CalendarHeatmap values={heat} start={range.start} end={range.end} label={h.name} color={h.cessation ? "#6F9FFF" : "#47D993"} min={0} max={1} fmt={{ map: { "1": h.cessation ? "avoided" : "done", "0.5": "partial", "0": h.cessation ? "setback" : "not done" } }} /></div>
                  {cess && (
                    <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs border-t border-line pt-3">
                      <div><div className="micro">Successful days</div><div className="font-mono num text-base">{cess.successfulDays}</div></div>
                      <div><div className="micro">Setbacks</div><div className="font-mono num text-base">{cess.setbacks}</div></div>
                      <div><div className="micro">Cravings early → recent</div><div className="font-mono num text-base">{fmtNum(cess.cravingsEarlyAvg)} → {fmtNum(cess.cravingsRecentAvg)}</div></div>
                      <div><div className="micro">Common triggers</div><div className="text-ink-2">{cess.topTriggers.map(([t]) => t).join(", ") || "—"}</div></div>
                      <p className="col-span-full text-ink-3">Every successful day counts and stays counted. A setback is a data point about triggers, not a reset.</p>
                    </div>
                  )}
                  <Definition>Consistency = (done + ½ partial) ÷ recorded scheduled days{h.schedule.frequency === "times_per_week" ? `, scored per week against ${h.schedule.timesPerWeek}×/week` : ""}. Coverage = share of scheduled days with any record. Schedule: {h.schedule.frequency.replace(/_/g, " ")} since {h.schedule.effectiveFrom}.</Definition>
                </Panel>
              );
            })}
          </div>
        </>
      )}
      {archived.length > 0 && (
        <Panel title="Archived habits" code="HAB-ARC">
          <ul className="divide-y divide-line/60">{archived.map((h) => <li key={h.id} className="py-2 flex items-center justify-between text-sm"><span className="text-ink-2">{h.name}</span><HabitAdmin h={h} /></li>)}</ul>
          <Definition>Archived habits keep their full history and are excluded from current consistency.</Definition>
        </Panel>
      )}
    </div>
  );
}
