import Link from "next/link";
import { redirect } from "next/navigation";
import { MoonStar } from "lucide-react";
import { getCtx } from "@/server/context";
import { syncDiagnostics, loadDiagnostics } from "@/server/diagnostics-sync";
import { loadEvents } from "@/server/repo";
import { buildCoreData } from "@/analytics/core";
import { summaryMetrics } from "@/analytics/summary";
import { systemStates } from "@/analytics/status";
import { SEVERITY_RANK, type Severity } from "@/analytics/diagnostics";
import { CoreView } from "@/components/core/CoreView";
import { Panel, StatusBadge, EmptyState, Tag } from "@/components/ui";
import { Sparkline } from "@/components/charts";
import { DiagnosticCard } from "@/components/modules/DiagnosticCard";
import { SYSTEM_BY_KEY } from "@/lib/systems";
import { fmtDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { addDays } from "@/lib/dates";
import { str, type SP } from "@/lib/range";

export default async function CommandCenter({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  if (!ctx.profile.onboarded && c.mode === "personal") redirect("/onboarding");
  syncDiagnostics(c, ctx);
  const diags = loadDiagnostics(c);
  const core = buildCoreData(ctx);
  const metrics = summaryMetrics(ctx, ctx.settings.appearance.dashboardMetrics);
  const states = systemStates(ctx);
  const recs = diags
    .filter((d) => d.active && (d.state === "open" || d.state === "acknowledged") && d.severity !== "info")
    .sort((a, b) => SEVERITY_RANK[b.severity as Severity] - SEVERITY_RANK[a.severity as Severity] || (b.confidence === "high" ? 1 : 0) - (a.confidence === "high" ? 1 : 0))
    .slice(0, 3);

  // Recent activity: logged events, newly identified patterns, notable transactions
  const events = loadEvents(c).slice(-40).map((e) => ({ date: e.date, cat: e.category, title: e.title, detail: e.detail, link: e.link }));
  const newPatterns = diags.filter((d) => d.firstSeen.slice(0, 10) >= addDays(ctx.today, -14)).map((d) => ({ date: d.firstSeen.slice(0, 10), cat: "pattern", title: `Identified: ${d.title}`, detail: d.code, link: "/diagnostics" }));
  const bigTx = ctx.txs.filter((t) => t.date >= addDays(ctx.today, -14) && t.source !== "checkin").sort((a, b) => b.amountCents - a.amountCents).slice(0, 3)
    .map((t) => ({ date: t.date, cat: "finance", title: `${t.type === "income" ? "Income" : t.type === "savings" ? "Saved" : t.type === "refund" ? "Refund" : "Spent"} ${formatMoney(t.amountCents, ctx.profile.currency)}`, detail: `${t.category}${t.description ? " · " + t.description : ""}`, link: "/finance" }));
  const activity = [...events, ...newPatterns, ...bigTx].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  const lastEntry = ctx.days.at(-1)?.date ?? null;
  const pulse = (str(sp.pulse) ?? "").split(",").filter(Boolean);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="micro text-accent">01 · COMMAND CENTER</div>
          <h1 className="font-mono text-2xl md:text-3xl tracking-[.14em] mt-1">LIFE<span className="text-accent">//</span>OS</h1>
          <div className="micro mt-1">PERSONAL INTELLIGENCE SYSTEM{ctx.profile.name ? ` · OPERATOR ${ctx.profile.name.toUpperCase()}` : ""}</div>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
          <div><div className="micro">DATE</div><div className="num">{fmtDate(ctx.today, "long")}</div></div>
          <div><div className="micro">LAST RECORDED ENTRY</div><div className="num">{lastEntry ? fmtDate(lastEntry, "long") : "NONE"}</div></div>
          <div><div className="micro">DATABASE</div><div className="text-pos">● ONLINE · {c.mode.toUpperCase()}</div></div>
          <Link href="/checkin" className="flex items-center gap-2 bg-accent text-bg px-3 py-2 font-semibold tracking-[.14em] uppercase text-[10px] hover:bg-accent/90"><MoonStar size={13} /> {ctx.days.some((d) => d.date === ctx.today) ? "Edit tonight's check-in" : "Nightly check-in"}</Link>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_300px]">
        {/* Left telemetry */}
        <div className="grid grid-cols-2 xl:grid-cols-1 gap-2 content-start order-2 xl:order-1">
          {metrics.map((m) => (
            <Link key={m.key} href={m.href} className="panel panel-ticks hover-glow p-3 block">
              <div className="micro">{m.label}</div>
              <div className="flex items-end justify-between gap-2 mt-1.5">
                <div className={`font-mono text-lg num ${m.tone === "warn" ? "text-warn" : m.tone === "pos" ? "text-pos" : ""}`}>{m.value}</div>
                {m.spark && <Sparkline values={m.spark} width={72} height={22} />}
              </div>
              <div className="text-[11px] text-ink-3 mt-1 leading-snug">{m.sub}</div>
            </Link>
          ))}
          <Link href="/settings?tab=appearance" className="col-span-2 xl:col-span-1 micro hover:text-ink px-1">CUSTOMIZE METRICS →</Link>
        </div>

        {/* Core */}
        <div className="order-1 xl:order-2 min-w-0">
          {ctx.days.length === 0 && ctx.txs.length === 0 ? (
            <div className="relative">
              <CoreView data={core} variant="embedded" pulseSystems={pulse} />
              <div className="absolute inset-x-0 bottom-4 flex justify-center pointer-events-none">
                <div className="panel px-4 py-3 text-center pointer-events-auto">
                  <div className="font-mono text-[11px] tracking-[.18em] text-ink-2">AWAITING TELEMETRY</div>
                  <div className="text-xs text-ink-3 mt-1">Record your first nightly check-in to begin building your historical profile.</div>
                  <Link href="/checkin" className="inline-block mt-2 text-accent font-mono text-[10px] tracking-[.14em] uppercase">Begin check-in →</Link>
                </div>
              </div>
            </div>
          ) : (
            <CoreView data={core} variant="embedded" pulseSystems={pulse} />
          )}
        </div>

        {/* Right: system statuses */}
        <Panel title="System status" code="SYS" className="order-3" bodyClass="p-0">
          <ul>
            {states.map((s) => {
              const meta = SYSTEM_BY_KEY[s.key];
              return (
                <li key={s.key} className="border-b border-line/60 last:border-0">
                  <Link href={meta.route} className="flex items-start gap-3 px-3 py-2 hover:bg-bg-3 group" title={s.basis}>
                    <span className="w-1 self-stretch" style={{ background: meta.color, opacity: 0.6 }} />
                    <span className="flex-1 min-w-0">
                      <span className="flex justify-between gap-2"><span className="text-[13px]">{meta.label}</span><span className="font-mono text-[11px] num text-ink-2">{s.headline}</span></span>
                      <StatusBadge status={s.status} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="text-[10.5px] text-ink-3 px-3 py-2 border-t border-line">Statuses are transparent rules (hover for each calculation). There is no overall life score.</p>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Priority recommendations" code="REC" actions={<Link href="/diagnostics" className="micro hover:text-ink">ALL DIAGNOSTICS →</Link>}>
          {recs.length ? (
            <div className="space-y-2">{recs.map((d) => <DiagnosticCard key={d.id} d={d} compact recommendation />)}</div>
          ) : (
            <EmptyState compact title={ctx.days.length < 7 ? "INSUFFICIENT OBSERVATIONS" : "NO PRIORITY ADJUSTMENTS"} body={ctx.days.length < 7 ? "Recommendations appear once enough days are recorded to compare periods." : "Nothing in your recent records calls for an adjustment. Dismissed items can be revisited under System Diagnostics."} />
          )}
        </Panel>
        <Panel title="Recent activity" code="LOG" actions={<Link href="/timeline" className="micro hover:text-ink">TIMELINE →</Link>}>
          {activity.length ? (
            <ol className="relative border-l border-line ml-1 space-y-3">
              {activity.map((a, i) => (
                <li key={i} className="pl-4 relative">
                  <span className="absolute -left-[4.5px] top-1.5 w-2 h-2 rotate-45 border border-line-2 bg-bg" />
                  <div className="flex items-center gap-2 micro"><span className="num">{fmtDate(a.date)}</span><Tag>{a.cat}</Tag></div>
                  {a.link ? <Link href={a.link} className="text-sm hover:text-accent">{a.title}</Link> : <div className="text-sm">{a.title}</div>}
                  {a.detail && <div className="text-xs text-ink-3 truncate">{a.detail}</div>}
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState compact body="Completed goals, check-ins, milestones, target changes and detected patterns will appear here." />
          )}
        </Panel>
      </div>
    </div>
  );
}
