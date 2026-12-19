/**
 * Business metric definitions.
 *
 * - Revenue: gross sales (business income transactions in category "revenue" or any business income).
 * - Refunds: customer refunds (business expense category "refunds"); reduce net revenue.
 * - Net revenue = revenue − refunds.
 * - COGS: cost of goods sold (category "cogs").
 * - Gross profit = net revenue − COGS.
 * - Variable costs = COGS + fulfillment + shipping + platform fees + advertising.
 * - Contribution margin = net revenue − variable costs.
 * - Operating profit = net revenue − all business expenses (excluding refunds already deducted).
 * - Conversion rate = orders ÷ visitors.  AOV = revenue ÷ orders.  CAC = advertising ÷ new customers.
 * - ROAS = attributed advertising revenue ÷ advertising spend.
 * - Effective hourly operating profit = operating profit ÷ hours invested.
 * Any ratio with a zero or missing denominator is null, never 0 or Infinity.
 */
import type { Tx } from "./types";
import type { DateRange } from "./dates";
import { safeDiv } from "./stats";

export const BUSINESS_EXPENSE_CATEGORIES = [
  { key: "cogs", label: "Cost of goods sold", variable: true },
  { key: "advertising", label: "Advertising", variable: true },
  { key: "fulfillment", label: "Fulfillment", variable: true },
  { key: "shipping", label: "Shipping", variable: true },
  { key: "platform_fees", label: "Platform fees", variable: true },
  { key: "refunds", label: "Refunds", variable: false },
  { key: "subscriptions", label: "Subscriptions", variable: false },
  { key: "other_operating", label: "Other operating", variable: false },
] as const;

export interface BizStatsRow {
  date: string;
  orders: number | null;
  visitors: number | null;
  newCustomers: number | null;
  attributedAdRevenueCents: number | null;
  hours: number | null;
}

export interface BusinessSummary {
  revenueCents: number;
  refundsCents: number;
  netRevenueCents: number;
  cogsCents: number;
  grossProfitCents: number;
  variableCostsCents: number;
  contributionMarginCents: number;
  operatingExpensesCents: number;
  operatingProfitCents: number;
  advertisingCents: number;
  expenseByCategory: Record<string, number>;
  orders: number | null;
  visitors: number | null;
  newCustomers: number | null;
  attributedAdRevenueCents: number | null;
  hours: number | null;
  conversionRate: number | null;
  aovCents: number | null;
  cacCents: number | null;
  roas: number | null;
  hourlyProfitCents: number | null;
  grossMargin: number | null;
  hasRevenueData: boolean;
}

function sumNullable(rows: BizStatsRow[], k: keyof BizStatsRow): number | null {
  let s = 0, any = false;
  for (const r of rows) {
    const v = r[k];
    if (typeof v === "number" && Number.isFinite(v)) { s += v; any = true; }
  }
  return any ? s : null;
}

export function summarizeBusiness(txs: Tx[], stats: BizStatsRow[], range?: DateRange, businessId?: number | null): BusinessSummary {
  const inR = (d: string) => !range || (d >= range.start && d <= range.end);
  const t = txs.filter((x) => x.scope === "business" && inR(x.date) && (businessId == null || x.businessId === businessId));
  const s = stats.filter((x) => inR(x.date));
  let revenue = 0;
  const exp: Record<string, number> = {};
  let anyRevenue = false;
  for (const x of t) {
    if (x.type === "income") { revenue += x.amountCents; anyRevenue = true; }
    else if (x.type === "expense") exp[x.category] = (exp[x.category] ?? 0) + x.amountCents;
    else if (x.type === "refund") exp[x.category] = (exp[x.category] ?? 0) - x.amountCents; // vendor refund offsets that cost
  }
  const g = (k: string) => exp[k] ?? 0;
  const refunds = g("refunds");
  const netRevenue = revenue - refunds;
  const cogs = g("cogs");
  const variable = cogs + g("fulfillment") + g("shipping") + g("platform_fees") + g("advertising");
  const opex = Object.entries(exp).filter(([k]) => k !== "refunds").reduce((a, [, v]) => a + v, 0);
  const operatingProfit = netRevenue - opex;
  const orders = sumNullable(s, "orders");
  const visitors = sumNullable(s, "visitors");
  const newCustomers = sumNullable(s, "newCustomers");
  const attributed = sumNullable(s, "attributedAdRevenueCents");
  const hours = sumNullable(s, "hours");
  const ads = g("advertising");
  return {
    revenueCents: revenue,
    refundsCents: refunds,
    netRevenueCents: netRevenue,
    cogsCents: cogs,
    grossProfitCents: netRevenue - cogs,
    variableCostsCents: variable,
    contributionMarginCents: netRevenue - variable,
    operatingExpensesCents: opex,
    operatingProfitCents: operatingProfit,
    advertisingCents: ads,
    expenseByCategory: exp,
    orders,
    visitors,
    newCustomers,
    attributedAdRevenueCents: attributed,
    hours,
    conversionRate: safeDiv(orders, visitors),
    aovCents: safeDiv(revenue, orders),
    cacCents: ads > 0 ? safeDiv(ads, newCustomers) : null,
    roas: safeDiv(attributed, ads),
    hourlyProfitCents: safeDiv(operatingProfit, hours),
    grossMargin: safeDiv(netRevenue - cogs, netRevenue),
    hasRevenueData: anyRevenue,
  };
}
