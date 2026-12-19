import { getCtx } from "@/server/context";
import * as s from "@/db/schema";
import { allVariables } from "@/analytics/variables";
import { lastDays } from "@/analytics/window";
import { mean, valid } from "@/lib/stats";
import { fmtNum, safeJson } from "@/lib/format";
import { PageHeader, Panel, Tag, Definition, EmptyState, KV } from "@/components/ui";
import { DistributionCurve } from "@/components/charts";
import { BenchmarkToggle, ImportBenchmark, DeleteBenchmark } from "@/components/modules/BenchmarksClient";

/** Linear interpolation between published percentile points; outside the range reports "below Pxx"/"above Pxx". */
function placement(dist: { p: number; value: number }[], v: number) {
  if (v < dist[0].value) return `below P${dist[0].p}`;
  if (v > dist[dist.length - 1].value) return `above P${dist[dist.length - 1].p}`;
  for (let i = 1; i < dist.length; i++) {
    const a = dist[i - 1], b = dist[i];
    if (v <= b.value) return `≈ P${Math.round(b.value === a.value ? a.p : a.p + ((v - a.value) / (b.value - a.value)) * (b.p - a.p))}`;
  }
  return "—";
}

const UNAVAILABLE = ["Focused work time", "Recreational screen time", "Mood self-rating", "Stress self-rating", "Savings rate", "Habit consistency", "Business conversion rate"];

export default async function BenchmarksPage() {
  const { c, ctx } = await getCtx();
  const show = ctx.settings.analytics.showPopulationBenchmarks;
  const sources = c.db.select().from(s.benchmarkSources).all();
  const rows = c.db.select().from(s.benchmarks).all();
  const vars = allVariables(ctx);
  const L = lastDays(ctx.days, ctx.today, 30), B = lastDays(ctx.days, ctx.today, 90);
  const age = ctx.profile.ageRange;
  const personal = (key: string, days = L): { v: number | null; n: number } => {
    if (key === "act.weeklyMinutes" || key === "act.dailyMinutes") {
      const rec = days.filter((d) => d.activity?.active != null);
      const m = mean(rec.map((d) => (d.activity!.active ? d.activity!.durationMin : 0)));
      return { v: m == null ? null : key === "act.weeklyMinutes" ? m * 7 : m, n: rec.length };
    }
    const vd = vars.find((x) => x.key === key);
    if (!vd) return { v: null, n: 0 };
    const xs = valid(days.map(vd.get));
    const v = mean(xs);
    return { v: v == null ? null : key === "sleep.duration" ? v : v, n: xs.length };
  };
  return (
    <div className="space-y-4">
      <PageHeader code="12" title="Benchmark Intelligence" subtitle="Your baseline and targets first. External comparisons only from cited sources — and percentiles only where a real distribution exists." actions={<><BenchmarkToggle on={show} /><ImportBenchmark variables={vars.map((v) => ({ key: v.key, label: v.label }))} /></>} />
      <div className="grid md:grid-cols-4 gap-2 text-xs">
        {[["Personal baseline", "Your own 90-day average — the most relevant comparison."], ["Personal target", "What you set in Settings → Targets."], ["Official recommendation", "Guidance from a public-health or professional body. Not a distribution — no percentile."], ["Population / custom dataset", "Imported with full source metadata; percentiles only with ≥5 published percentile points."]].map(([t, d]) => <div key={t} className="panel p-3"><div className="label mb-1">{t}</div><p className="text-ink-3">{d}</p></div>)}
      </div>
      {!show ? <EmptyState title="EXTERNAL BENCHMARKS HIDDEN" body="External comparisons are turned off. Your personal baselines and targets remain available throughout LIFE//OS." /> : (
        <div className="grid xl:grid-cols-2 gap-4">
          {rows.map((b) => {
            const src = sources.find((x) => x.id === b.sourceId);
            const ages = safeJson<string[]>(b.ageRanges, []);
            const mismatch = age && ages.length > 0 && !ages.includes(age);
            const p = personal(b.metricKey), base = personal(b.metricKey, B);
            const dist = safeJson<{ p: number; value: number }[] | null>(b.distribution, null);
            const tgt = b.metricKey === "sleep.duration" ? ctx.settings.targets.sleepHours : null;
            return (
              <Panel key={b.id} title={b.label} code={b.kind.toUpperCase()} actions={<div className="flex items-center gap-1">{src && <Tag tone={src.verification === "verified" ? "pos" : src.verification === "user_imported" ? "info" : "muted"}>{src.verification.replace("_", " ")}</Tag>}{b.kind === "custom" && <DeleteBenchmark id={b.id} />}</div>}>
                {mismatch && <p className="text-xs text-warn border border-warn/40 bg-warn/5 px-2 py-1 mb-2">This benchmark is for {b.demographic}; your profile age range is {age}. It may not apply to you.</p>}
                <p className="text-sm text-ink-2">{b.definition}</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 my-3">
                  <div className="border border-line p-2"><div className="micro">You · 30d</div><div className="font-mono num">{p.v == null ? "—" : `${fmtNum(p.v)} ${b.unit}`}</div><div className="micro">n={p.n}</div></div>
                  <div className="border border-line p-2"><div className="micro">Baseline · 90d</div><div className="font-mono num">{base.v == null ? "—" : `${fmtNum(base.v)}`}</div></div>
                  <div className="border border-line p-2"><div className="micro">Your target</div><div className="font-mono num">{tgt ?? "—"}</div></div>
                  <div className="border border-line p-2"><div className="micro">{b.kind === "recommendation" ? "Recommendation" : "Median"}</div><div className="font-mono num">{b.kind === "recommendation" ? `${b.rangeMin ?? ""}${b.rangeMax ? `–${b.rangeMax}` : "+"}` : b.median ?? "—"} {b.unit}</div></div>
                </div>
                {dist && dist.length >= 5 ? (
                  <><DistributionCurve points={dist} marker={p.v} unit={b.unit} /><p className="text-xs mt-1">Placement: <b className="font-mono">{p.v == null ? "—" : placement(dist, p.v)}</b> (interpolated between published percentiles; your value is a 30-day mean).</p></>
                ) : b.kind !== "recommendation" ? <p className="micro text-warn">PERCENTILE UNAVAILABLE — NO DISTRIBUTION PROVIDED</p> : <p className="micro">RECOMMENDATION · NOT A POPULATION DISTRIBUTION · NO PERCENTILE</p>}
                <details className="mt-3 text-xs">
                  <summary className="cursor-pointer micro hover:text-ink">Source & limitations</summary>
                  <div className="mt-2 space-y-0.5">
                    <KV k="Organization" v={src?.organization ?? "—"} mono={false} />
                    <KV k="Title" v={src?.title ?? "—"} mono={false} />
                    <KV k="Published" v={src?.publicationDate ?? "—"} />
                    <KV k="Dataset year" v={src?.datasetYear ?? "—"} />
                    <KV k="Demographic" v={b.demographic ?? "—"} mono={false} />
                    <KV k="Region" v={b.region ?? "—"} mono={false} />
                    <KV k="Sample" v={b.sampleInfo ?? "—"} mono={false} />
                    {src && <a className="text-info break-all block mt-1" href={src.url} target="_blank" rel="noreferrer">{src.url}</a>}
                    <p className="text-ink-3 mt-1">Limitations: {b.limitations}</p>
                    {src?.notes && <p className="text-ink-3">{src.notes}</p>}
                  </div>
                </details>
              </Panel>
            );
          })}
        </div>
      )}
      <Panel title="Metrics without verified external benchmarks" code="N/A">
        <ul className="grid md:grid-cols-2 xl:grid-cols-3 gap-2">
          {UNAVAILABLE.map((u) => <li key={u} className="border border-dashed border-line p-2"><div className="text-sm">{u}</div><div className="micro text-warn mt-1">BENCHMARK UNAVAILABLE — INSUFFICIENT VERIFIED DATA</div></li>)}
        </ul>
        <Definition>LIFE//OS does not invent population figures. You can import a dataset you've verified, or rely on your personal baseline and targets.</Definition>
      </Panel>
    </div>
  );
}
