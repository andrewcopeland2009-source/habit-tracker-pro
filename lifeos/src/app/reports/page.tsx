import Link from "next/link";
import { getCtx } from "@/server/context";
import { str, type SP } from "@/lib/range";
import { buildReport, reportPeriod } from "@/analytics/reports";
import { addDays, addMonths, isISODate } from "@/lib/dates";
import * as s from "@/db/schema";
import { desc } from "drizzle-orm";
import { fmtDate, safeJson } from "@/lib/format";
import { PageHeader, Panel } from "@/components/ui";
import { ReportView } from "@/components/modules/ReportView";
import { SaveSnapshot, DeleteSnapshot } from "@/components/modules/ReportsClient";
import type { Report } from "@/analytics/reports";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const kind = str(sp.kind) === "monthly" ? "monthly" : "weekly";
  const a = str(sp.anchor);
  const anchor = a && isISODate(a) && a <= ctx.today ? a : ctx.today;
  const snapId = Number(str(sp.snap)) || null;
  const snaps = c.db.select().from(s.reportSnapshots).orderBy(desc(s.reportSnapshots.createdAt)).all();
  const snap = snapId ? snaps.find((x) => x.id === snapId) : null;
  const r: Report = snap ? safeJson<Report>(snap.payload, buildReport(ctx, kind, anchor)) : buildReport(ctx, kind, anchor);
  const { period } = reportPeriod(kind, anchor);
  const prevAnchor = kind === "weekly" ? addDays(period.start, -1) : addMonths(period.start, -1);
  const nextAnchor = kind === "weekly" ? addDays(period.end, 1) : addMonths(period.start, 1);
  const link = (o: Record<string, string>) => `/reports?${new URLSearchParams({ kind, anchor, ...o })}`;
  return (
    <div className="space-y-4">
      <PageHeader code="R" title="Reports" subtitle="Weekly and monthly summaries generated from your records. Printable and saveable as snapshots." actions={
        <div className="flex flex-wrap gap-2 items-center">
          {(["weekly", "monthly"] as const).map((k) => <Link key={k} href={link({ kind: k })} className={`font-mono text-[10px] uppercase tracking-wider px-2.5 py-1.5 border ${kind === k ? "border-accent text-accent" : "border-line text-ink-3"}`}>{k}</Link>)}
          <Link href={link({ anchor: prevAnchor })} className="font-mono text-[10px] uppercase px-2.5 py-1.5 border border-line hover:bg-bg-3">← Previous</Link>
          {nextAnchor <= ctx.today && <Link href={link({ anchor: nextAnchor })} className="font-mono text-[10px] uppercase px-2.5 py-1.5 border border-line hover:bg-bg-3">Next →</Link>}
          <SaveSnapshot kind={kind} anchor={anchor} />
          <Link target="_blank" href={snap ? `/reports/print?snap=${snap.id}` : `/reports/print?kind=${kind}&anchor=${anchor}`} className="font-mono text-[10px] uppercase tracking-[.12em] px-2.5 py-1.5 bg-accent text-bg font-semibold">Printable view</Link>
        </div>} />
      {snap && <div className="panel p-3 text-sm text-info">Viewing a saved snapshot from {fmtDate(snap.createdAt.slice(0, 10), "long")}. Snapshots preserve the report as it was generated; <Link className="underline" href={link({})}>view the live version</Link> to include later edits.</div>}
      <div className="grid xl:grid-cols-[1fr_300px] gap-4">
        <ReportView r={r} />
        <Panel title="Saved snapshots" code="SNAP">
          {snaps.length === 0 ? <p className="text-sm text-ink-3">None saved.</p> : (
            <ul className="space-y-1 text-sm">{snaps.map((x) => <li key={x.id} className="flex items-center gap-2"><Link href={`/reports?snap=${x.id}`} className={`flex-1 hover:text-accent ${snapId === x.id ? "text-accent" : ""}`}>{x.kind} · {fmtDate(x.periodStart)} – {fmtDate(x.periodEnd)}</Link><DeleteSnapshot id={x.id} /></li>)}</ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
