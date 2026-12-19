import Link from "next/link";
import { getCtx } from "@/server/context";
import { str, type SP } from "@/lib/range";
import { syncDiagnostics, loadDiagnostics } from "@/server/diagnostics-sync";
import { scanCorrelations, correlate } from "@/analytics/correlations";
import { allVariables } from "@/analytics/variables";
import { SEVERITY_RANK } from "@/analytics/diagnostics";
import { linreg } from "@/lib/stats";
import { fmtDate } from "@/lib/format";
import { SYSTEMS } from "@/lib/systems";
import { PageHeader, Panel, Metric, EmptyState, Definition, Tag } from "@/components/ui";
import { ParamSelect } from "@/components/ui/RangeBar";
import { ActionButton } from "@/components/ui/actions";
import { ScatterPlot } from "@/components/charts";
import { DiagnosticCard } from "@/components/modules/DiagnosticCard";
import { rerunDiagnosticsAction } from "@/app/actions/misc";

export default async function DiagnosticsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  if (ctx.settings.analytics.diagnosticsEnabled) syncDiagnostics(c, ctx);
  const all = loadDiagnostics(c).filter((d) => d.active || d.state === "resolved");
  const view = str(sp.view) ?? "open";
  const sev = str(sp.sev) ?? "";
  const sys = str(sp.sys) ?? "";
  const shown = all.filter((d) => (view === "open" ? ["open", "acknowledged"].includes(d.state) && d.active : d.state === view) && (!sev || d.severity === sev) && (!sys || d.system === sys))
    .sort((a, b) => (SEVERITY_RANK[b.severity as keyof typeof SEVERITY_RANK] ?? 0) - (SEVERITY_RANK[a.severity as keyof typeof SEVERITY_RANK] ?? 0) || b.lastSeen.localeCompare(a.lastSeen));
  const count = (st: string) => all.filter((d) => (st === "open" ? ["open", "acknowledged"].includes(d.state) && d.active : d.state === st)).length;
  const corr = scanCorrelations(ctx);
  const vars = allVariables(ctx);
  const px = str(sp.px) ?? "sleep.duration", py = str(sp.py) ?? "sleep.morningEnergy";
  const ex = correlate(ctx, px, py);
  const q = (o: Record<string, string>) => { const u = new URLSearchParams({ view, sev, sys, px, py, ...o }); for (const [k, v] of [...u.entries()]) if (!v) u.delete(k); return `/diagnostics?${u}`; };

  return (
    <div className="space-y-4">
      <PageHeader code="14" title="System Diagnostics" subtitle="Offline, rule-based observations from your own records. Each one shows its data, confidence and reasoning." actions={<><ActionButton run={rerunDiagnosticsAction}>Re-run engine</ActionButton><Link href="/settings?tab=analytics" className="font-mono text-[10px] uppercase tracking-[.12em] px-2.5 py-1.5 border border-line hover:bg-bg-3">Thresholds</Link></>} />
      {!ctx.settings.analytics.diagnosticsEnabled && <div className="panel p-3 text-sm text-warn">The diagnostics engine is disabled in Settings → Analytics. Safety notices for repeated difficult days or recurring pain remain active.</div>}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {["open", "snoozed", "dismissed", "resolved"].map((s) => <Link key={s} href={q({ view: s })}><Metric label={s === "open" ? "Open" : s} value={String(count(s))} tone={view === s ? "info" : undefined} sub={view === s ? "showing" : "view"} /></Link>)}
        <Metric label="Patterns tested" value={String(corr.length)} sub={`${corr.filter((x) => x.notable).length} notable`} href="#patterns" />
      </div>
      <div className="flex flex-wrap gap-1 items-center">
        <span className="micro mr-1">SEVERITY</span>
        {["", "important", "attention", "opportunity", "info"].map((s) => <Link key={s} href={q({ sev: s })} className={`font-mono text-[10px] uppercase px-2 py-1 border ${sev === s ? "border-accent text-accent" : "border-line text-ink-3 hover:text-ink"}`}>{s || "all"}</Link>)}
        <span className="micro ml-3 mr-1">SYSTEM</span>
        <Link href={q({ sys: "" })} className={`font-mono text-[10px] uppercase px-2 py-1 border ${!sys ? "border-accent text-accent" : "border-line text-ink-3"}`}>all</Link>
        {SYSTEMS.filter((s) => all.some((d) => d.system === s.key)).map((s) => <Link key={s.key} href={q({ sys: s.key })} className={`font-mono text-[10px] uppercase px-2 py-1 border ${sys === s.key ? "border-accent text-accent" : "border-line text-ink-3 hover:text-ink"}`}>{s.label}</Link>)}
      </div>
      {shown.length === 0 ? <EmptyState title={all.length ? "NO MATCHING DIAGNOSTICS" : "INSUFFICIENT OBSERVATIONS"} body={all.length ? "Nothing in this view." : "Diagnostics appear once enough check-ins have been recorded for a rule to evaluate."} /> : (
        <div className="grid xl:grid-cols-2 gap-3">{shown.map((d) => <DiagnosticCard key={d.id} d={d} />)}</div>
      )}
      <Definition>Diagnostics are deduplicated by a fingerprint: a recurring condition updates one card (with an occurrence count) instead of creating duplicates. Snoozed items return after their snooze date; resolved items reopen automatically if the condition recurs. Safety notices cannot be disabled by thresholds.</Definition>

      <Panel title="Pattern & correlation engine" code="PAT" id="patterns">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="micro text-left border-b border-line">{["Variable A", "Variable B", "n", "Spearman ρ", "Pearson r", "95% CI (ρ)", "Strength", "Date range", "Excluded days", ""].map((h) => <th key={h} className="px-2 py-2 font-normal whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {corr.map((r) => (
                <tr key={`${r.x}-${r.y}`} className={`border-b border-line/50 ${r.notable ? "bg-accent/[.03]" : ""}`}>
                  <td className="px-2 py-1.5">{r.xLabel}</td><td className="px-2">{r.yLabel}</td>
                  <td className="px-2 font-mono num">{r.n}</td>
                  <td className="px-2 font-mono num">{r.spearman?.toFixed(2) ?? "—"}</td>
                  <td className="px-2 font-mono num">{r.pearson?.toFixed(2) ?? "—"}</td>
                  <td className="px-2 font-mono num text-xs">{r.ci ? `${r.ci[0].toFixed(2)} – ${r.ci[1].toFixed(2)}` : "—"}</td>
                  <td className="px-2">{r.sufficient ? <Tag tone={r.notable ? "accent" : "muted"}>{r.strength}</Tag> : <Tag tone="muted">insufficient</Tag>}</td>
                  <td className="px-2 text-xs text-ink-3 whitespace-nowrap">{r.start ? `${fmtDate(r.start)} – ${fmtDate(r.end)}` : "—"}</td>
                  <td className="px-2 font-mono num text-ink-3">{r.missingDropped}</td>
                  <td className="px-2"><Link className="text-info text-xs" href={q({ px: r.x, py: r.y }) + "#explorer"}>Explore</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Definition>Only days where both values were recorded are paired; nothing is imputed. A result is reported once at least {ctx.settings.analytics.minCorrelationObs} pairs exist (Settings → Analytics). “Notable” = |ρ| ≥ 0.3 with a confidence interval that excludes zero. Spearman is primary because most ratings are ordinal. Multiple pairs are tested, so some apparent patterns will be chance. Correlation does not show that one variable causes the other.</Definition>
      </Panel>

      <Panel title="Correlation explorer" code="PAT-X" id="explorer">
        <div className="flex flex-wrap gap-3 mb-3">
          <ParamSelect param="px" label="X" value={px} options={vars.map((v) => ({ value: v.key, label: v.label }))} />
          <ParamSelect param="py" label="Y" value={py} options={vars.map((v) => ({ value: v.key, label: v.label }))} />
        </div>
        {ex && ex.points.length >= 3 ? (
          <div className="grid lg:grid-cols-[1fr_260px] gap-4">
            <ScatterPlot points={ex.points} xLabel={ex.xLabel} yLabel={ex.yLabel} xUnit={ex.xUnit} yUnit={ex.yUnit} height={300} trend={ex.sufficient ? linreg(ex.points.map((p) => [p.x, p.y])) : null} />
            <div className="text-sm space-y-1.5">
              <div className="flex justify-between"><span className="text-ink-3">Paired observations</span><span className="font-mono">{ex.n}</span></div>
              <div className="flex justify-between"><span className="text-ink-3">Spearman ρ</span><span className="font-mono">{ex.spearman?.toFixed(3) ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-ink-3">Pearson r</span><span className="font-mono">{ex.pearson?.toFixed(3) ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-ink-3">95% CI</span><span className="font-mono">{ex.ci ? `${ex.ci[0].toFixed(2)} – ${ex.ci[1].toFixed(2)}` : "—"}</span></div>
              <div className="flex justify-between"><span className="text-ink-3">Days excluded (missing)</span><span className="font-mono">{ex.missingDropped}</span></div>
              <p className="text-xs text-ink-3 pt-2">{ex.sufficient ? (ex.notable ? "A notable association in your data. It may reflect a third factor, reverse direction, or chance." : "No notable association at this sample size.") : `Only ${ex.n} pairs — at least ${ctx.settings.analytics.minCorrelationObs} are needed before coefficients are reported. Points are shown for inspection only.`}</p>
            </div>
          </div>
        ) : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="Fewer than 3 days have both variables recorded." />}
      </Panel>
    </div>
  );
}
