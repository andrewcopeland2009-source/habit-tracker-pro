import { getCtx } from "@/server/context";
import { readRange, str, type SP } from "@/lib/range";
import { previousRange, startOfMonth, endOfMonth, addMonths, monthKey } from "@/lib/dates";
import { flowTotals, spendingByCategory, incomeBySource, monthlySeries, netWorthAt, netWorthHistory, budgetVsActual } from "@/lib/finance";
import { summarizeBusiness } from "@/lib/business";
import { formatMoney } from "@/lib/money";
import { fmtPct, fmtSigned } from "@/lib/format";
import { pctChange, mean } from "@/lib/stats";
import { goalCurrent } from "@/analytics/goals";
import { PageHeader, Panel, Metric, EmptyState, Definition, DataKind, ProgressBar } from "@/components/ui";
import { RangeBar } from "@/components/ui/RangeBar";
import { TimeChart, HBarList, Waterfall } from "@/components/charts";
import { TxTable, CsvImport, AccountsPanel, BudgetEditor, RecurringEditor, Projection } from "@/components/modules/finance/FinanceClient";
import * as s from "@/db/schema";

export default async function FinancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const cur = ctx.profile.currency;
  const m = (v: number | null | undefined, o?: { compact?: boolean; sign?: boolean }) => formatMoney(v, cur, o);
  const earliest = ctx.txs.reduce<string | undefined>((a, t) => (!a || t.date < a ? t.date : a), undefined);
  const { key, range } = readRange(sp, ctx.today, earliest, ctx.settings.preferences.comparisonPeriod);
  const prev = previousRange(range);
  const personal = ctx.txs.filter((t) => t.scope === "personal");
  const ft = flowTotals(ctx.txs, range, "personal"), fp = flowTotals(ctx.txs, prev, "personal");
  const biz = summarizeBusiness(ctx.txs, ctx.bizStats, range);
  const nw = netWorthAt(ctx.accounts, ctx.balances, ctx.today);
  const nwHist = netWorthHistory(ctx.accounts, ctx.balances).filter((p) => p.date >= range.start && p.date <= range.end);
  const months = monthlySeries(personal).slice(-12);
  const cats = spendingByCategory(ctx.txs, range, "personal").filter((x) => x.cents > 0);
  const sources = incomeBySource(personal, range);
  const monthRange = { start: startOfMonth(ctx.today), end: endOfMonth(ctx.today) };
  const budgetRows = c.db.select().from(s.budgets).all();
  const bva = budgetVsActual(ctx.budgets, ctx.txs, monthRange).map((b) => ({ ...b, id: budgetRows.find((r) => r.category === b.category)?.id ?? 0, discretionary: !!budgetRows.find((r) => r.category === b.category)?.discretionary }));
  const savingsGoal = ctx.goals.find((g) => g.measurement === "savings_total" && g.status === "active");
  const savedTotal = savingsGoal ? goalCurrent(savingsGoal, ctx).value : null;
  const goalTarget = ctx.settings.targets.savingsGoalCents ?? (savingsGoal?.target != null ? Math.round(savingsGoal.target * 100) : null);
  const savedCents = savedTotal != null ? Math.round(savedTotal * 100) : personal.filter((t) => t.type === "savings").reduce((a, t) => a + t.amountCents, 0);

  // Month-over-month: current vs previous calendar month.
  const thisM = flowTotals(ctx.txs, monthRange, "personal");
  const lastMR = { start: addMonths(monthRange.start, -1), end: endOfMonth(addMonths(monthRange.start, -1)) };
  const lastM = flowTotals(ctx.txs, lastMR, "personal");

  // Projection defaults: averages over the last 3 complete months.
  const complete = monthlySeries(personal).filter((x) => x.month < monthKey(ctx.today)).slice(-3);
  const bizMonths = monthlySeries(ctx.txs.filter((t) => t.scope === "business")).filter((x) => x.month < monthKey(ctx.today)).slice(-3);
  const avgIncome = Math.round(mean(complete.map((x) => x.incomeCents)) ?? 0);
  const avgSpend = Math.round(mean(complete.map((x) => x.netExpenseCents)) ?? 0);
  const avgBiz = Math.round(mean(bizMonths.map((x) => x.cashFlowCents)) ?? 0);
  const liquid = ctx.accounts.filter((a) => a.kind === "asset" && !a.archived);
  const startBal = netWorthAt(liquid, ctx.balances, ctx.today).assetsCents;

  const latest: Record<number, { date: string; balanceCents: number; id: number } | undefined> = {};
  for (const b of ctx.balances) if (!latest[b.accountId] || b.date >= latest[b.accountId]!.date) latest[b.accountId] = b;
  const waterfall = [{ label: "Income", value: ft.incomeCents / 100 }, ...cats.slice(0, 6).map((x) => ({ label: x.category, value: -x.cents / 100 })), ...(cats.length > 6 ? [{ label: "other", value: -cats.slice(6).reduce((a, x) => a + x.cents, 0) / 100 }] : [])];
  const opts = { accounts: ctx.accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name })), businesses: ctx.businesses.map((b) => ({ id: b.id, name: b.name })) };

  return (
    <div className="space-y-4">
      <PageHeader code="05" title="Financial Intelligence" subtitle="Income, spending, savings, net worth and projections. Transfers are never income; refunds offset spending." actions={<RangeBar value={key} from={range.start} to={range.end} />} />
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        <Metric label="Income" value={m(ft.incomeCents)} sub={`prev ${m(fp.incomeCents)}`} />
        <Metric label="Net expenses" value={m(ft.netExpenseCents)} sub={`prev ${m(fp.netExpenseCents)} · refunds ${m(ft.refundCents)}`} />
        <Metric label="Cash flow" value={m(ft.cashFlowCents, { sign: true })} tone={ft.count ? (ft.cashFlowCents >= 0 ? "pos" : "warn") : undefined} sub="income − net expenses" />
        <Metric label="Savings rate" value={fmtPct(ft.savingsRate)} sub={`${m(ft.savingsCents)} contributed`} />
        <Metric label="Net worth" value={nw.accountsWithData ? m(nw.netWorthCents) : "—"} sub={nw.accountsWithData ? `${m(nw.assetsCents, { compact: true })} assets · ${m(nw.liabilitiesCents, { compact: true })} owed` : "record account balances"} />
        <Metric label="Business op. profit" value={biz.hasRevenueData || biz.operatingExpensesCents ? m(biz.operatingProfitCents, { sign: true }) : "—"} sub="from Business Operations" href="/business" />
      </div>

      {goalTarget != null && (
        <Panel title="Savings progress" code="FIN-SAV">
          <div className="flex items-baseline justify-between mb-2"><span className="font-mono num text-xl">{m(savedCents)}</span><span className="text-sm text-ink-2">of {m(goalTarget)} · {fmtPct(savedCents / goalTarget)}</span></div>
          <ProgressBar value={savedCents / goalTarget} label="Savings goal progress" />
          <Definition>Progress = cumulative savings contributions{savingsGoal ? ` since ${savingsGoal.startDate} for goal "${savingsGoal.name}"` : ""}. Edit the goal in Goal Management or the target in Settings → Targets.</Definition>
        </Panel>
      )}

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Income vs expenses · monthly" code="FIN-01" className="xl:col-span-2" actions={<DataKind kind="recorded" />}>
          {months.length ? (
            <TimeChart xKey="month" data={months.map((x) => ({ month: x.month, income: x.incomeCents / 100, expenses: x.netExpenseCents / 100, flow: x.cashFlowCents / 100 }))} fmt={{ t: "money", cur, compact: true, scale: 100 }} yDomain={["auto", "auto"]}
              series={[{ key: "income", label: "Income", color: "#47D993", type: "bar" }, { key: "expenses", label: "Net expenses", color: "#E06C75", type: "bar" }, { key: "flow", label: "Cash flow", color: "#D9FF43" }]} />
          ) : <EmptyState compact body="No personal transactions recorded yet." />}
          <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
            <div className="border border-line p-2"><div className="micro">MoM income</div><div className="font-mono num">{fmtSigned(pctChange(thisM.incomeCents, lastM.incomeCents) == null ? null : pctChange(thisM.incomeCents, lastM.incomeCents)! * 100, 0, "%")}</div></div>
            <div className="border border-line p-2"><div className="micro">MoM spending</div><div className="font-mono num">{fmtSigned(pctChange(thisM.netExpenseCents, lastM.netExpenseCents) == null ? null : pctChange(thisM.netExpenseCents, lastM.netExpenseCents)! * 100, 0, "%")}</div></div>
            <div className="border border-line p-2"><div className="micro">MoM cash flow</div><div className="font-mono num">{m(thisM.cashFlowCents - lastM.cashFlowCents, { sign: true })}</div></div>
          </div>
          <p className="text-[11px] text-ink-3 mt-1">Month-over-month compares this month to date with the whole of last month — partial months are expected to read lower.</p>
        </Panel>
        <Panel title="Spending breakdown" code="FIN-02">
          {cats.length ? <HBarList items={cats.slice(0, 10).map((x) => ({ label: x.category, value: x.cents, sub: fmtPct(ft.netExpenseCents ? x.cents / ft.netExpenseCents : null) }))} fmt={{ t: "money", cur }} color="#E8B85A" /> : <EmptyState compact body="No expenses in this range." />}
        </Panel>
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Cash flow waterfall" code="FIN-03" className="xl:col-span-2">
          {ft.count ? <Waterfall steps={waterfall} fmt={{ t: "money", cur, compact: true, scale: 100 }} totalLabel="Cash flow" /> : <EmptyState compact body="No transactions in this range." />}
          <Definition>Income minus net spending by category (refunds already offset). Savings contributions and transfers are excluded — they stay in your possession.</Definition>
        </Panel>
        <Panel title="Income sources" code="FIN-04">
          {sources.length ? <HBarList items={sources.map((x) => ({ label: x.category, value: x.cents }))} fmt={{ t: "money", cur }} color="#47D993" /> : <EmptyState compact body="No income recorded in this range." />}
        </Panel>
      </div>

      <div className="grid xl:grid-cols-2 gap-4">
        <Panel title="Net worth history" code="FIN-05">
          {nwHist.length >= 2 ? <TimeChart xKey="date" data={nwHist.map((p) => ({ date: p.date, nw: p.netWorthCents / 100, assets: p.assetsCents / 100, liab: p.liabilitiesCents / 100 }))} yDomain={["auto", "auto"]} fmt={{ t: "money", cur, compact: true, scale: 100 }} series={[{ key: "nw", label: "Net worth", color: "#D9FF43" }, { key: "assets", label: "Assets", color: "#47D993", dashed: true }, { key: "liab", label: "Liabilities", color: "#E8B85A", dashed: true }]} />
            : <EmptyState compact title="INSUFFICIENT OBSERVATIONS" body="Record at least two account balances on different dates in this range." />}
          <Definition>Net worth = assets − liabilities, using each account's latest recorded balance on or before each date.</Definition>
        </Panel>
        <Panel title="Accounts" code="FIN-06"><AccountsPanel accounts={ctx.accounts} latest={latest} today={ctx.today} currency={cur} /></Panel>
      </div>

      <div className="grid xl:grid-cols-2 gap-4">
        <Panel title={`Budget vs actual · ${monthKey(ctx.today)}`} code="FIN-07"><BudgetEditor rows={bva.map((b) => ({ id: b.id, category: b.category, limitCents: b.limitCents, actualCents: b.actualCents, discretionary: b.discretionary }))} currency={cur} /></Panel>
        <Panel title="Recurring bills & subscriptions" code="FIN-08"><RecurringEditor items={ctx.recurring} today={ctx.today} currency={cur} /></Panel>
      </div>

      <Panel title="Savings projection" code="FIN-09" actions={<DataKind kind="projection" />}>
        <Projection startCents={startBal} incomeCents={avgIncome} spendCents={avgSpend} bizCents={avgBiz} savingsGoalCents={goalTarget} currency={cur}
          basis={complete.length ? `averages of the last ${complete.length} complete month(s) of personal income and net spending, liquid asset balances today, and business cash flow.` : "no complete months recorded yet — enter your own assumptions."} />
      </Panel>

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Transactions" code="FIN-10" className="xl:col-span-2" id="transactions">
          <TxTable txs={ctx.txs} today={ctx.today} currency={cur} autoNew={str(sp.new) === "tx"} {...opts} />
        </Panel>
        <div className="space-y-4">
          <Panel title="Import / export" code="FIN-11"><CsvImport /></Panel>
          <Panel title="Definitions" code="DEF">
            <ul className="text-xs text-ink-2 space-y-1.5">
              <li><b className="text-ink">Income</b> — income transactions. Transfers between your own accounts are never income.</li>
              <li><b className="text-ink">Net expenses</b> — expenses minus refunds/reimbursements.</li>
              <li><b className="text-ink">Cash flow</b> — income − net expenses.</li>
              <li><b className="text-ink">Savings rate</b> — savings contributions ÷ income (blank when income is zero).</li>
              <li><b className="text-ink">Savings contributions</b> — money moved into savings or investments; not an expense.</li>
              <li><b className="text-ink">Net worth</b> — assets − liabilities from latest balances.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
