import { getCtx } from "@/server/context";
import { str, type SP } from "@/lib/range";
import { buildReport } from "@/analytics/reports";
import { isISODate } from "@/lib/dates";
import * as s from "@/db/schema";
import { eq } from "drizzle-orm";
import { safeJson } from "@/lib/format";
import { ReportView } from "@/components/modules/ReportView";
import { PrintButton } from "@/components/modules/ReportsClient";
import type { Report } from "@/analytics/reports";

export default async function PrintReport({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const kind = str(sp.kind) === "monthly" ? "monthly" : "weekly";
  const a = str(sp.anchor);
  const anchor = a && isISODate(a) ? a : ctx.today;
  const snapId = Number(str(sp.snap)) || null;
  const snap = snapId ? c.db.select().from(s.reportSnapshots).where(eq(s.reportSnapshots.id, snapId)).get() : null;
  const r: Report = snap ? safeJson<Report>(snap.payload, buildReport(ctx, kind, anchor)) : buildReport(ctx, kind, anchor);
  return (
    <div className="min-h-screen bg-white text-black print-page">
      <div className="max-w-3xl mx-auto p-8">
        <div className="no-print mb-6 flex gap-2 items-center"><PrintButton /><span className="text-sm text-black/60">Use your browser's print dialog and choose “Save as PDF” to export.</span></div>
        <ReportView r={r} print />
      </div>
    </div>
  );
}
