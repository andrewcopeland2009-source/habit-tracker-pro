/**
 * Personal finance calculations. Definitions (shown in the UI verbatim):
 *
 * - Income: transactions of type `income`. Transfers between own accounts are NOT income.
 * - Expenses: `expense` transactions minus `refund` transactions (refunds/reimbursements offset spending in
 *   their category; they are never counted as income).
 * - Savings contributions: `savings` transactions (money moved into savings/investments). They are not expenses.
 * - Cash flow = income − net expenses (transfers and savings moves excluded: they do not leave your possession).
 * - Savings rate = savings contributions ÷ income for the same period (null when income is zero).
 * - Net worth = assets − liabilities, using each account's most recent balance on or before the date.
 */
import type { Tx } from "./types";
import type { DateRange, ISODate } from "./dates";
import { monthKey } from "./dates";
import { safeDiv } from "./stats";

export interface FlowTotals {
  incomeCents: number;
  expenseCents: number; // gross expenses
  refundCents: number;
  netExpenseCents: number;
  savingsCents: number;
  transferCents: number;
  cashFlowCents: number;
  savingsRate: number | null;
  count: number;
}

export function flowTotals(txs: Tx[], range?: DateRange, scope?: "personal" | "business"): FlowTotals {
  let income = 0, expense = 0, refund = 0, savings = 0, transfer = 0, count = 0;
  for (const t of txs) {
    if (range && (t.date < range.start || t.date > range.end)) continue;
    if (scope && t.scope !== scope) continue;
    count++;
    switch (t.type) {
      case "income": income += t.amountCents; break;
      case "expense": expense += t.amountCents; break;
      case "refund": refund += t.amountCents; break;
      case "savings": savings += t.amountCents; break;
      case "transfer": transfer += t.amountCents; break;
    }
  }
  const netExpense = expense - refund;
  return {
    incomeCents: income,
    expenseCents: expense,
    refundCents: refund,
    netExpenseCents: netExpense,
    savingsCents: savings,
    transferCents: transfer,
    cashFlowCents: income - netExpense,
    savingsRate: safeDiv(savings, income),
    count,
  };
}

/** Net spending by category (expenses minus refunds in that category). */
export function spendingByCategory(txs: Tx[], range?: DateRange, scope?: "personal" | "business") {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (range && (t.date < range.start || t.date > range.end)) continue;
    if (scope && t.scope !== scope) continue;
    if (t.type === "expense") m.set(t.category, (m.get(t.category) ?? 0) + t.amountCents);
    if (t.type === "refund") m.set(t.category, (m.get(t.category) ?? 0) - t.amountCents);
  }
  return [...m.entries()].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents);
}

export function incomeBySource(txs: Tx[], range?: DateRange) {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (range && (t.date < range.start || t.date > range.end)) continue;
    if (t.type === "income") m.set(t.category, (m.get(t.category) ?? 0) + t.amountCents);
  }
  return [...m.entries()].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents);
}

export function monthlySeries(txs: Tx[], scope?: "personal" | "business") {
  const m = new Map<string, Tx[]>();
  for (const t of txs) {
    if (scope && t.scope !== scope) continue;
    const k = monthKey(t.date);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(t);
  }
  return [...m.keys()].sort().map((k) => ({ month: k, ...flowTotals(m.get(k)!) }));
}

export interface BalancePoint { accountId: number; date: ISODate; balanceCents: number }
export interface AccountLite { id: number; kind: "asset" | "liability"; archived?: boolean }

/** Net worth on a date using the latest balance on/before that date for each account. Liabilities are stored as positive amounts owed. */
export function netWorthAt(accounts: AccountLite[], balances: BalancePoint[], date: ISODate) {
  let assets = 0, liabilities = 0, known = 0;
  for (const a of accounts) {
    let best: BalancePoint | null = null;
    for (const b of balances) {
      if (b.accountId !== a.id || b.date > date) continue;
      if (!best || b.date > best.date) best = b;
    }
    if (!best) continue;
    known++;
    if (a.kind === "asset") assets += best.balanceCents;
    else liabilities += best.balanceCents;
  }
  return { assetsCents: assets, liabilitiesCents: liabilities, netWorthCents: assets - liabilities, accountsWithData: known };
}

export function netWorthHistory(accounts: AccountLite[], balances: BalancePoint[]) {
  const dates = [...new Set(balances.map((b) => b.date))].sort();
  return dates.map((d) => ({ date: d, ...netWorthAt(accounts, balances, d) }));
}

/** Budget vs actual for a month. */
export function budgetVsActual(
  budgets: { category: string; monthlyLimitCents: number }[],
  txs: Tx[],
  range: DateRange,
) {
  const spent = new Map(spendingByCategory(txs, range, "personal").map((s) => [s.category, s.cents]));
  return budgets.map((b) => {
    const actual = spent.get(b.category) ?? 0;
    return { category: b.category, limitCents: b.monthlyLimitCents, actualCents: actual, ratio: safeDiv(actual, b.monthlyLimitCents) };
  });
}

/** Months needed to reach a target at a fixed monthly contribution. Null if contribution ≤ 0. */
export function monthsToTarget(currentCents: number, targetCents: number, monthlyContributionCents: number): number | null {
  if (currentCents >= targetCents) return 0;
  if (monthlyContributionCents <= 0) return null;
  return Math.ceil((targetCents - currentCents) / monthlyContributionCents);
}

export interface ProjectionInput {
  startingCents: number;
  monthlyIncomeCents: number;
  monthlySpendingCents: number;
  monthlyBusinessProfitCents: number;
  plannedPurchases: { month: number; cents: number; label: string }[];
  annualReturnPct?: number; // optional growth on balance; default 0
}

/**
 * Deterministic month-by-month projection of a cash/savings balance. This is arithmetic on stated assumptions,
 * not a forecast: real outcomes vary.
 */
export function projectBalance(input: ProjectionInput, months: number) {
  const r = (input.annualReturnPct ?? 0) / 100 / 12;
  let bal = input.startingCents;
  const out = [{ month: 0, balanceCents: bal }];
  for (let m = 1; m <= months; m++) {
    bal = Math.round(bal * (1 + r));
    bal += input.monthlyIncomeCents + input.monthlyBusinessProfitCents - input.monthlySpendingCents;
    for (const p of input.plannedPurchases) if (p.month === m) bal -= p.cents;
    out.push({ month: m, balanceCents: bal });
  }
  return out;
}
