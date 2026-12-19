import Link from "next/link";
import { getCtx } from "@/server/context";
import { str, type SP } from "@/lib/range";
import * as s from "@/db/schema";
import { monthlySeries, netWorthAt } from "@/lib/finance";
import { monthKey } from "@/lib/dates";
import { mean, sum } from "@/lib/stats";
import { lastDays } from "@/analytics/window";
import { clockMean, parseClock, formatClock } from "@/lib/time";
import { allVariables } from "@/analytics/variables";
import { analyzeExperiment } from "@/analytics/experiments";
import { safeJson, fmtNum, fmtDate } from "@/lib/format";
import { loadEvents } from "@/server/repo";
import type { LabParams } from "@/lib/simulation";
import { PageHeader, Panel, EmptyState, Tag, Definition } from "@/components/ui";
import { TimeChart } from "@/components/charts";
import { Lab, type SavedScenario } from "@/components/modules/LabClient";
import { ExperimentEditor, DeleteExperiment } from "@/components/modules/ExperimentsClient";

export default async function LabPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = str(sp.tab) === "experiments" ? "experiments" : "scenarios";
  const { c, ctx } = await getCtx();
  const cur = ctx.profile.currency;
  const complete = (scope: "personal" | "business") => monthlySeries(ctx.txs.filter((t) => t.scope === scope)).filter((x) => x.month < monthKey(ctx.today)).slice(-3);
  const pm = complete("personal"), bm = complete("business");
  const bizTx = ctx.txs.filter((t) => t.scope === "business" && monthKey(t.date) < monthKey(ctx.today) && bm.some((x) => x.month === monthKey(t.date)));
  const bmN = Math.max(1, bm.length);
  const L = lastDays(ctx.days, ctx.today, 30);
  const avg = (f: (d: (typeof L)[number]) => number | null | undefined) => mean(L.map(f));
  const bed = clockMean(L.map((d) => parseClock(d.sleep?.bedtime)).filter((x): x is number => x != null));
  const wake = clockMean(L.map((d) => parseClock(d.sleep?.wakeTime)).filter((x): x is number => x != null));
  const r = (x: number | null | undefined, step = 1) => Math.round((x ?? 0) / step) * step;
  const baseline: LabParams = {
    monthlyIncomeCents: r(mean(pm.map((x) => x.incomeCents)), 100),
    monthlySpendingCents: r(mean(pm.map((x) => x.netExpenseCents)), 100),
    discretionaryCents: 0,
    monthlySavingsCents: r(mean(pm.map((x) => x.savingsCents)), 100),
    startingSavingsCents: netWorthAt(ctx.accounts.filter((a) => a.kind === "asset" && !a.archived), ctx.balances, ctx.today).assetsCents,
    savingsGoalCents: ctx.settings.targets.savingsGoalCents ?? 0,
    businessRevenueCents: r((sum(bizTx.filter((t) => t.type === "income").map((t) => t.amountCents)) ?? 0) / bmN, 100),
    businessExpensesCents: r((sum(bizTx.filter((t) => t.type === "expense" && t.category !== "advertising").map((t) => t.amountCents)) ?? 0) / bmN, 100),
    adSpendCents: r((sum(bizTx.filter((t) => t.type === "expense" && t.category === "advertising").map((t) => t.amountCents)) ?? 0) / bmN, 100),
    weeklyBusinessHours: r((avg((d) => d.productivity?.businessHours) ?? 0) * 7, 0.5),
    weeklyLearningHours: r((avg((d) => d.productivity?.learningHours) ?? 0) * 7, 0.5),
    dailyScreenMin: r(avg((d) => d.productivity?.screenMin), 5),
    bedtime: bed != null ? formatClock(Math.round(bed / 15) * 15 % 1440) : ctx.settings.targets.bedtime ?? "22:30",
    wakeTime: wake != null ? formatClock(Math.round(wake / 15) * 15 % 1440) : ctx.settings.targets.wakeTime ?? "06:30",
    purchaseCents: 0, purchaseMonth: 6,
  };
  const basis: Record<string, string> = {
    monthlyIncomeCents: `avg of ${pm.length} complete month(s)`, monthlySpendingCents: `avg net spending, ${pm.length} month(s)`, monthlySavingsCents: "avg contributions",
    businessRevenueCents: `avg of ${bm.length} month(s)`, businessExpensesCents: "excl. advertising", weeklyBusinessHours: "30-day avg × 7", weeklyLearningHours: "30-day avg × 7",
    dailyScreenMin: "30-day avg", bedtime: bed != null ? "30-day circular mean" : "target (no data)", wakeTime: wake != null ? "30-day circular mean" : "target (no data)", savingsGoalCents: "Settings → Targets",
  };
  const saved: SavedScenario[] = c.db.select().from(s.scenarios).all().map((x) => ({ id: x.id, name: x.name, params: safeJson(x.params, baseline), baseline: safeJson(x.baseline, baseline), createdAt: x.createdAt }));
  const exps = c.db.select().from(s.experiments).all().map((e) => ({ ...e, variables: safeJson<string[]>(e.variables, []) }));
  const vars = allVariables(ctx).map((v) => ({ key: v.key, label: v.label }));
  const events = loadEvents(c);

  return (
    <div className="space-y-4">
      <PageHeader code="13" title="Optimization Lab" subtitle="Tune hypothetical parameters against your real baseline. Simulations never modify records; adoption is always explicit." />
      <nav className="flex gap-1" aria-label="Lab sections">
        {[["scenarios", "Scenario tuning"], ["experiments", "Personal experiments"]].map(([k, l]) => <Link key={k} href={`/lab?tab=${k}`} className={`font-mono text-[11px] uppercase tracking-wider px-3 py-1.5 border ${tab === k ? "border-accent text-accent bg-accent/5" : "border-line text-ink-3 hover:text-ink"}`}>{l}</Link>)}
      </nav>
      {tab === "scenarios" ? <Lab baseline={baseline} basis={basis} saved={saved} currency={cur} /> : (
        <div className="space-y-4">
          <div className="flex justify-between items-center"><p className="text-sm text-ink-2">Compare a baseline period with an experiment period. Results are descriptive: small samples, no blinding, and many confounders.</p><ExperimentEditor variables={vars} today={ctx.today} autoOpen={str(sp.new) === "1"} /></div>
          {exps.length === 0 ? <EmptyState body="No experiments yet." /> : exps.map((e) => {
            const a = analyzeExperiment(ctx, e, events, exps);
            return (
              <Panel key={e.id} title={e.name} code={e.status.toUpperCase()} actions={<div className="flex gap-1"><ExperimentEditor e={e} variables={vars} today={ctx.today} /><DeleteExperiment id={e.id} /></div>}>
                <p className="text-sm text-ink-2"><b className="text-ink">Hypothesis:</b> {e.hypothesis}</p>
                <p className="text-sm text-ink-2"><b className="text-ink">Change:</b> {e.targetBehavior}</p>
                <p className="micro mt-1">BASELINE {fmtDate(a.baseline.start)} – {fmtDate(a.baseline.end)} · EXPERIMENT {fmtDate(a.experiment.start)} – {fmtDate(a.experiment.end)}</p>
                <div className="grid lg:grid-cols-2 gap-4 mt-3">
                  {a.rows.map((row: any) => (
                    <div key={row.key} className="border border-line p-3">
                      <div className="flex justify-between text-sm"><span>{row.label}</span><Tag tone="muted">{row.unit}</Tag></div>
                      <div className="grid grid-cols-3 gap-2 my-2 text-center">
                        <div><div className="micro">Baseline</div><div className="font-mono num">{fmtNum(row.baselineMean, 2)}</div><div className="micro">n={row.baselineN}</div></div>
                        <div><div className="micro">Experiment</div><div className="font-mono num">{fmtNum(row.experimentMean, 2)}</div><div className="micro">n={row.experimentN}</div></div>
                        <div><div className="micro">Difference</div><div className="font-mono num">{row.diff == null ? "—" : `${row.diff >= 0 ? "+" : ""}${row.diff.toFixed(2)}`}</div><div className="micro">{row.effect == null ? "" : `${row.effect.toFixed(2)} SD`}</div></div>
                      </div>
                      <TimeChart xKey="date" height={140} data={row.series.map((p: any) => ({ date: p.date, base: p.phase === "baseline" ? p.value : null, exp: p.phase === "experiment" ? p.value : null }))} yDomain={["auto", "auto"]} series={[{ key: "base", label: "Baseline", color: "#59616D" }, { key: "exp", label: "Experiment", color: "#D9FF43" }]} />
                      {(row.baselineN < 7 || row.experimentN < 7) && <p className="text-[11px] text-warn mt-1">Fewer than 7 observations in a period — treat the difference as very uncertain.</p>}
                    </div>
                  ))}
                </div>
                <div className="mt-3 text-xs">
                  <div className="label mb-1">Possible confounders</div>
                  <ul className="list-disc pl-5 text-ink-2 space-y-0.5">{a.confounders.map((x: string) => <li key={x}>{x}</li>)}<li>{a.generic}</li></ul>
                </div>
                {(e.results || e.limitations) && <Definition>{e.results && <><b>Your conclusions:</b> {e.results} </>}{e.limitations && <><b>Limitations:</b> {e.limitations}</>}</Definition>}
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
