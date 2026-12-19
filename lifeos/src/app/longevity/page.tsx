import { getCtx } from "@/server/context";
import { EVIDENCE, type EvidenceLevel } from "@/lib/evidence";
import { lastDays } from "@/analytics/window";
import { mean } from "@/lib/stats";
import type { DayRecord } from "@/lib/types";
import { clockStdDev, parseClock } from "@/lib/time";
import { cessationProgress } from "@/lib/habits";
import { fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { PageHeader, Panel, Tag, Definition, DataKind } from "@/components/ui";
import { ExternalLink } from "lucide-react";

const LEVEL: Record<EvidenceLevel, { label: string; tone: "pos" | "info" | "warn"; note: string }> = {
  established: { label: "Established", tone: "pos", note: "Consistent conclusion in official guidance" },
  observational: { label: "Strong association", tone: "info", note: "Repeated large observational findings; causality less certain" },
  emerging: { label: "Emerging", tone: "warn", note: "Newer or less replicated" },
};

export default async function LongevityPage() {
  const { ctx } = await getCtx();
  const avgOf = (xs: DayRecord[], f: (d: DayRecord) => number | null | undefined) => mean(xs.map(f));
  const L = lastDays(ctx.days, ctx.today, 30);
  const teen = ctx.profile.ageRange === "13-17";
  const beds = L.map((d) => parseClock(d.sleep?.sleepOnset ?? d.sleep?.bedtime)).filter((x): x is number => x != null);
  const actRec = L.filter((d) => d.activity?.active != null);
  const cess = ctx.habits.filter((h) => h.cessation);
  const meals = L.filter((d) => d.activity?.regularMeals);
  const yours: Record<string, string> = {
    activity: actRec.length ? `${actRec.filter((d) => d.activity!.active).length} active of ${actRec.length} recorded days · ${fmtNum((avgOf(actRec, (d) => (d.activity!.active ? d.activity!.durationMin : 0)) ?? 0) * 7, 0)} min/week avg` : "not recorded",
    sedentary: `${fmtHours(avgOf(L, (d) => d.productivity?.screenMin))} recreational screen time / day`,
    sleep: `${fmtHours(avgOf(L, (d) => d.sleep?.durationMin))} average · guidance ${teen ? "8–10 h" : "≥7 h"}${ctx.profile.ageRange ? "" : " (set age range for the matching guidance)"}`,
    regularity: beds.length >= 5 ? `bedtime varies by ±${Math.round(clockStdDev(beds)!)} min` : "insufficient observations",
    tobacco: cess.length ? cess.map((h) => { const p = cessationProgress(h, ctx.habitRecords, ctx.today); return `${h.name}: ${p.successfulDays} successful days`; }).join(" · ") : "no cessation habit tracked",
    social: `${fmtHours(avgOf(L, (d) => d.social?.socialMin))} / day · ${L.filter((d) => d.wellbeing?.meaningfulInteraction).length} meaningful-interaction days`,
    fitness: "not measured",
    diet: meals.length ? `regular meals on ${fmtPct(meals.filter((d) => d.activity!.regularMeals === "yes").length / meals.length)} of recorded days` : "not recorded",
    stress: `${fmtNum(avgOf(L, (d) => d.wellbeing?.stress))}/10 average self-rated stress`,
  };
  return (
    <div className="space-y-4">
      <PageHeader code="11" title="Longevity Factors" subtitle="An evidence map of modifiable factors linked to long-term health, next to your own last-30-day data. No life-expectancy, biological-age or years-gained estimates — the evidence does not support individual predictions like that." />
      <div className="grid md:grid-cols-3 gap-2">
        {(Object.keys(LEVEL) as EvidenceLevel[]).map((k) => <div key={k} className="panel px-3 py-2 flex items-center gap-2"><Tag tone={LEVEL[k].tone}>{LEVEL[k].label}</Tag><span className="text-xs text-ink-3">{LEVEL[k].note}</span></div>)}
      </div>
      <div className="grid lg:grid-cols-2 2xl:grid-cols-3 gap-4">
        {EVIDENCE.map((f) => (
          <Panel key={f.key} title={f.label} code={f.system.toUpperCase()} actions={<Tag tone={LEVEL[f.level].tone}>{LEVEL[f.level].label}</Tag>}>
            <p className="text-sm text-ink-2">{f.summary}</p>
            <div className="mt-3 border border-line p-2">
              <div className="flex items-center justify-between"><span className="micro">Your data · last 30 days</span><DataKind kind="recorded" /></div>
              <div className="font-mono text-sm mt-1">{yours[f.key]}</div>
              <div className="text-[11px] text-ink-3 mt-1">{f.measure}</div>
            </div>
            <ul className="mt-3 space-y-1">
              {f.sources.map((s) => <li key={s.url} className="text-xs"><a href={s.url} target="_blank" rel="noreferrer" className="text-info hover:underline inline-flex items-start gap-1"><ExternalLink size={11} className="mt-0.5 shrink-0" />{s.org} — {s.title} ({s.year})</a></li>)}
            </ul>
          </Panel>
        ))}
      </div>
      <Definition>Summaries were written by the developer from the cited sources and have not been re-verified online in this build; open the source to confirm. They describe population-level evidence and are not medical advice. For questions about your own health, talk with a parent or guardian and a doctor.</Definition>
    </div>
  );
}
