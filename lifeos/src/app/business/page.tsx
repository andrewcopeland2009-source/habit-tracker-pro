import { getCtx } from "@/server/context";
import { readRange, str, type SP } from "@/lib/range";
import { previousRange, startOfMonth } from "@/lib/dates";
import { summarizeBusiness, BUSINESS_EXPENSE_CATEGORIES } from "@/lib/business";
import { monthlySeries } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { fmtPct, fmtNum } from "@/lib/format";
import { pctChange } from "@/lib/stats";
import { loadBusinesses } from "@/server/repo";
import { loadDiagnostics } from "@/server/diagnostics-sync";
import { PageHeader, Panel, Metric, EmptyState, Definition, DataKind, Tag, KV } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { TimeChart, HBarList, Waterfall } from "@/components/charts";
import { BusinessPicker, BusinessAdmin, BizMilestones } from "@/components/modules/business/BusinessClient";
import { DiagnosticCard } from "@/components/modules/DiagnosticCard";
import Link from "next/link";

export default async function BusinessPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const cur = ctx.profile.currency;
  const m = (v: number | null | undefined, o?: { compact?: boolean; sign?: boolean }) => formatMoney(v, cur, o);
  const full = loadBusinesses(c);
  const sel = Number(str(sp.b)) || null;
  const b = full.businesses.find((x) => x.id === sel) ?? (full.businesses.length === 1 ? full.businesses[0] : null);
  const bid = b?.id ?? null;
  const btx = ctx.txs.filter((t) => t.scope === "business" && (bid == null || t.businessId === bid));
  const stats = full.stats.filter((s) => bid == null || s.businessId === bid);
  const earliest = btx[0]?.date;
  const { key, range } = readRange(sp, ctx.today, earliest, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const S = summarizeBusiness(ctx.txs, stats, range, bid), P = summarizeBusiness(ctx.txs, stats, prev, bid);
  const months = monthlySeries(btx).slice(-12);
  const monthlyProfit = months.map((mm) => {
    const r = { start: `${mm.month}-01`, end: `${mm.month}-31` };
    const x = summarizeBusiness(ctx.txs, stats, r, bid);
    return { month: mm.month, revenue: x.netRevenueCents / 100, gross: x.grossProfitCents / 100, contribution: x.contributionMarginCents / 100, operating: x.operatingProfitCents / 100 };
  });
  const daily = stats.filter((s) => s.date >= range.start && s.date <= range.end);
  const conv = daily.map((s) => ({ d: s.date, conv: s.visitors ? (s.orders ?? 0) / s.visitors * 100 : null, orders: s.orders, visitors: s.visitors, hours: s.hours }));
  const mtd = summarizeBusiness(ctx.txs, stats, { start: startOfMonth(ctx.today), end: ctx.today }, bid);
  const budget = b?.operatingBudgetCents ?? null;
  const diags = loadDiagnostics(c).filter((d) => d.code.startsWith("BUS") && d.state !== "dismissed" && d.state !== "resolved" && d.active);
  const ms = ctx.bizMilestones.filter((x) => x.businessId === bid);
  const delta = (a: number, p: number) => { const ch = pctChange(a, p); return ch == null ? "no prior data" : `${ch >= 0 ? "+" : ""}${Math.round(ch * 100)}% vs prev`; };
  const has = S.hasRevenueData || S.operatingExpensesCents !== 0;

  return (
    <div className="space-y-4">
      <PageHeader code="06" title="Business Operations" subtitle={b ? `${b.name}${b.businessType ? ` · ${b.businessType}` : ""} · ${b.status}` : "All businesses combined"} actions={<RangeBar value={key} from={range.start} to={range.end} />} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BusinessPicker items={full.businesses.map((x) => ({ id: x.id, name: x.name }))} value={bid} />
        <BusinessAdmin b={b} today={ctx.today} autoNew={str(sp.new) === "1"} />
      </div>
      {full.businesses.length === 0 ? (
        <EmptyState body="No businesses yet. Add one to track revenue, costs, profitability and operating metrics." />
      ) : (
        <>
          {!b && <p className="text-xs text-ink-3">Select a business to log daily metrics, edit its profile or manage milestones.</p>}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
            <Metric label="Revenue" value={m(S.revenueCents)} sub={delta(S.revenueCents, P.revenueCents)} />
            <Metric label="Net revenue" value={m(S.netRevenueCents)} sub={`refunds ${m(S.refundsCents)}`} />
            <Metric label="Gross profit" value={has ? m(S.grossProfitCents, { sign: true }) : "—"} sub={`margin ${fmtPct(S.grossMargin)}`} />
            <Metric label="Contribution" value={has ? m(S.contributionMarginCents, { sign: true }) : "—"} sub="after variable costs" />
            <Metric label="Operating profit" value={has ? m(S.operatingProfitCents, { sign: true }) : "—"} tone={has ? (S.operatingProfitCents >= 0 ? "pos" : "warn") : undefined} sub={delta(S.operatingProfitCents, P.operatingProfitCents)} />
            <Metric label="Orders" value={fmtNum(S.orders, 0)} sub={`AOV ${S.aovCents == null ? "—" : m(S.aovCents)}`} />
            <Metric label="Conversion" value={fmtPct(S.conversionRate, 1)} sub={`${fmtNum(S.visitors, 0)} visitors`} />
            <Metric label="Hourly op. profit" value={S.hourlyProfitCents == null ? "—" : m(S.hourlyProfitCents)} sub={`${fmtNum(S.hours, 1)} h invested`} />
          </div>

          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Revenue & profit · monthly" code="BUS-01" className="xl:col-span-2" actions={<DataKind kind="recorded" />}>
              {monthlyProfit.length ? <TimeChart xKey="month" data={monthlyProfit} yDomain={["auto", "auto"]} fmt={{ t: "money", cur, compact: true, scale: 100 }}
                series={[{ key: "revenue", label: "Net revenue", color: "#6F9FFF", type: "bar" }, { key: "gross", label: "Gross profit", color: "#47D993" }, { key: "contribution", label: "Contribution", color: "#E8B85A" }, { key: "operating", label: "Operating profit", color: "#D9FF43" }]} />
                : <EmptyState compact body="No business transactions yet. Add revenue and costs as business-scope transactions." />}
            </Panel>
            <Panel title="Profit bridge" code="BUS-02">
              {has ? <Waterfall fmt={{ t: "money", cur, compact: true, scale: 100 }} totalLabel="Op. profit" steps={[{ label: "Revenue", value: S.revenueCents / 100 }, { label: "Refunds", value: -S.refundsCents / 100 }, { label: "COGS", value: -S.cogsCents / 100 }, { label: "Other var.", value: -(S.variableCostsCents - S.cogsCents) / 100 }, { label: "Fixed", value: -(S.operatingExpensesCents - S.variableCostsCents) / 100 }]} /> : <EmptyState compact body="No revenue or costs in this range." />}
            </Panel>
          </div>

          <div className="grid xl:grid-cols-3 gap-4">
            <Panel title="Cost structure" code="BUS-03">
              {Object.keys(S.expenseByCategory).length ? <HBarList items={Object.entries(S.expenseByCategory).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: BUSINESS_EXPENSE_CATEGORIES.find((c) => c.key === k)?.label ?? k, value: v }))} fmt={{ t: "money", cur }} color="#E8B85A" /> : <EmptyState compact body="No business expenses in this range." />}
            </Panel>
            <Panel title="Acquisition & advertising" code="BUS-04">
              <KV k="Advertising spend" v={m(S.advertisingCents)} />
              <KV k="Ad-attributed revenue" v={S.attributedAdRevenueCents == null ? "not recorded" : m(S.attributedAdRevenueCents)} />
              <KV k="ROAS" v={S.roas == null ? "—" : `${S.roas.toFixed(2)}×`} />
              <KV k="New customers" v={fmtNum(S.newCustomers, 0)} />
              <KV k="CAC" v={S.cacCents == null ? "—" : m(S.cacCents)} />
              <KV k="Variable costs" v={m(S.variableCostsCents)} />
              {budget != null && <KV k="Budget used (MTD)" v={`${m(mtd.operatingExpensesCents)} / ${m(budget)} · ${fmtPct(mtd.operatingExpensesCents / budget)}`} />}
            </Panel>
            <Panel title="Conversion & orders" code="BUS-05">
              {conv.some((x) => x.visitors) ? <TimeChart data={conv} unit="%" height={200} series={[{ key: "conv", label: "Conversion %", color: "#D9FF43" }, { key: "orders", label: "Orders", color: "#6F9FFF", type: "bar", yAxis: "right" }]} /> : <EmptyState compact title="AWAITING TELEMETRY" body="Log daily orders and visitors to see conversion." />}
            </Panel>
          </div>

          <div className="grid xl:grid-cols-3 gap-4">
            {b && <Panel title="Milestones" code="BUS-06"><BizMilestones items={ms} businessId={b.id} today={ctx.today} /></Panel>}
            <Panel title="Business diagnostics" code="BUS-DX" className={b ? "" : "xl:col-span-1"}>
              {diags.length ? <div className="space-y-2">{diags.slice(0, 3).map((d) => <DiagnosticCard key={d.id} d={d} compact />)}</div> : <p className="text-sm text-ink-3">No active business diagnostics. <Link className="text-info" href="/diagnostics">Open System Diagnostics</Link>.</p>}
            </Panel>
            <Panel title="Metric definitions" code="DEF" className={b ? "" : "xl:col-span-2"}>
              <ul className="text-xs text-ink-2 space-y-1">
                <li><b className="text-ink">Net revenue</b> = revenue − customer refunds.</li>
                <li><b className="text-ink">Gross profit</b> = net revenue − cost of goods sold.</li>
                <li><b className="text-ink">Contribution margin</b> = net revenue − variable costs (COGS, fulfillment, shipping, platform fees, advertising).</li>
                <li><b className="text-ink">Operating profit</b> = net revenue − all business expenses.</li>
                <li><b className="text-ink">Conversion</b> = orders ÷ visitors · <b className="text-ink">AOV</b> = revenue ÷ orders · <b className="text-ink">CAC</b> = ad spend ÷ new customers · <b className="text-ink">ROAS</b> = attributed revenue ÷ ad spend.</li>
                <li><b className="text-ink">Hourly operating profit</b> = operating profit ÷ hours invested.</li>
                <li>Ratios with a missing or zero denominator show “—”, never 0.</li>
              </ul>
              {b?.goals && <Definition>Goals: {b.goals}</Definition>}
              {b && b.customMetrics.length > 0 && <div className="mt-2 flex gap-1 flex-wrap">{b.customMetrics.map((x) => <Tag key={x.key}>{x.label}</Tag>)}</div>}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
