import { getCtx } from "@/server/context";
import { str, type SP } from "@/lib/range";
import { goalStatus } from "@/analytics/goals";
import { fmtPct, fmtNum, fmtDate } from "@/lib/format";
import { PageHeader, Panel, Metric, EmptyState, Definition, Tag, ProgressBar, DataKind } from "@/components/ui";
import { Sparkline } from "@/components/charts";
import { GoalEditor, GoalActions, ProgressLog, Milestones, DependencyMap, GoalTimeline, type GoalView } from "@/components/modules/GoalsClient";
import { diffDays } from "@/lib/dates";

export default async function GoalsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { ctx } = await getCtx();
  const filter = str(sp.status) ?? "open";
  const goals = ctx.goals as unknown as GoalView[];
  const st = Object.fromEntries(ctx.goals.map((g) => [g.id, goalStatus(g, ctx)]));
  const shown = goals.filter((g) => (filter === "open" ? !["completed", "archived"].includes(g.status) : filter === "all" ? true : g.status === filter));
  const opts = { goals: goals.map((g) => ({ id: g.id, name: g.name })), habits: ctx.habits.map((h) => ({ id: h.id, name: h.name })), today: ctx.today };
  const active = goals.filter((g) => g.status === "active");
  const prioOrder = { high: 0, medium: 1, low: 2 } as Record<string, number>;
  return (
    <div className="space-y-4">
      <PageHeader code="15" title="Goal Management" subtitle="Targets, milestones, dependencies and evidence-based forecasts. Revising a goal never erases its history." actions={<GoalEditor {...opts} autoOpen={str(sp.new) === "1"} />} />
      {goals.length === 0 ? <EmptyState body="No goals yet. Create one with a measurable target to get progress tracking and forecasts." action={<GoalEditor {...opts} />} /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Metric label="Active goals" value={String(active.length)} sub={`${goals.filter((g) => g.status === "completed").length} completed`} />
            <Metric label="Avg progress" value={fmtPct(active.length ? active.reduce((a, g) => a + (st[g.id].progress ?? 0), 0) / active.length : null)} sub="active goals" />
            <Metric label="At risk" value={String(active.filter((g) => st[g.id].atRisk).length)} tone={active.some((g) => st[g.id].atRisk) ? "warn" : undefined} sub="projected past deadline" />
            <Metric label="Next actions" value={String(goals.flatMap((g) => g.milestones).filter((m) => m.isNextAction && !m.completedAt).length)} sub="flagged milestones" />
          </div>
          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Dependency map" code="GOL-MAP"><DependencyMap goals={goals.filter((g) => g.status !== "archived")} progress={Object.fromEntries(goals.map((g) => [g.id, st[g.id].progress]))} /></Panel>
            <Panel title="Timeline" code="GOL-TL" actions={<DataKind kind="projection" />}><GoalTimeline goals={goals} today={ctx.today} forecasts={Object.fromEntries(goals.map((g) => [g.id, st[g.id].forecastDate]))} /></Panel>
          </div>
          <nav className="flex flex-wrap gap-1" aria-label="Filter goals">
            {["open", "active", "planned", "paused", "completed", "archived", "all"].map((f) => <a key={f} href={`/goals?status=${f}`} className={`font-mono text-[10px] uppercase tracking-wider px-2.5 py-1 border ${filter === f ? "border-accent text-accent" : "border-line text-ink-3 hover:text-ink"}`}>{f}</a>)}
          </nav>
          <div className="grid xl:grid-cols-2 gap-4">
            {[...shown].sort((a, b) => (prioOrder[a.priority] ?? 1) - (prioOrder[b.priority] ?? 1)).map((g) => {
              const s = st[g.id];
              const daysLeft = g.deadline ? diffDays(g.deadline, ctx.today) : null;
              return (
                <Panel key={g.id} id={`goal-${g.id}`} title={g.name} code={g.category.toUpperCase()} actions={<div className="flex items-center gap-1"><GoalEditor g={g} {...opts} /><GoalActions g={g} /></div>}>
                  <div className="flex flex-wrap gap-1 mb-2">
                    <Tag tone={g.status === "completed" ? "pos" : g.status === "active" ? "accent" : "muted"}>{g.status}</Tag>
                    <Tag tone={g.priority === "high" ? "warn" : "muted"}>{g.priority} priority</Tag>
                    {s.atRisk && <Tag tone="warn">at risk</Tag>}
                    {g.parentId && <Tag tone="info">part of {goals.find((x) => x.id === g.parentId)?.name}</Tag>}
                  </div>
                  {g.description && <p className="text-sm text-ink-2 mb-2">{g.description}</p>}
                  <div className="flex items-end justify-between gap-3 mb-1">
                    <div><div className="font-mono num text-xl">{s.current == null ? "—" : fmtNum(s.current, 1)}{g.unit && <span className="text-sm text-ink-3"> {g.unit}</span>}</div><div className="micro">of {g.target ?? "—"} · baseline {g.baseline ?? 0}</div></div>
                    {s.history.length > 1 && <Sparkline values={s.history.map((h) => h.value)} width={120} />}
                    <div className="text-right"><div className="font-mono num text-xl">{fmtPct(s.progress)}</div><div className="micro">{g.deadline ? `${daysLeft! >= 0 ? `${daysLeft} days left` : `${-daysLeft!} days past`} · ${fmtDate(g.deadline)}` : "no deadline"}</div></div>
                  </div>
                  <ProgressBar value={s.progress} color={g.status === "completed" ? "#47D993" : undefined} label={`${g.name} progress`} />
                  <div className="mt-2 text-xs border border-line p-2">
                    <span className="micro">FORECAST</span> {s.forecastDate ? <span className="font-mono">{fmtDate(s.forecastDate, "long")}</span> : <span className="text-ink-3">insufficient information</span>}
                    <p className="text-ink-3 mt-0.5">{s.forecastNote}</p>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4 mt-3">
                    <div><div className="label mb-1">Milestones</div><Milestones g={g} today={ctx.today} /></div>
                    <div><div className="label mb-1">Progress</div><ProgressLog g={g} today={ctx.today} /></div>
                  </div>
                  {g.notes && <Definition>{g.notes}</Definition>}
                </Panel>
              );
            })}
          </div>
          {shown.length === 0 && <EmptyState compact title="NO GOALS" body="No goals with this status." />}
        </>
      )}
    </div>
  );
}
