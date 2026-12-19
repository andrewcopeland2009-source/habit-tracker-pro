/**
 * Optimization Lab simulation maths. Inputs are hypothetical; nothing here reads or writes records.
 * Financial and time outputs are arithmetic consequences of the stated assumptions. Health/wellbeing effects are
 * NOT quantified; they are described qualitatively in the UI with sources.
 */
import { projectBalance } from "./finance";

export interface LabParams {
  monthlyIncomeCents: number;
  monthlySpendingCents: number; // all personal spending incl. discretionary
  discretionaryCents: number; // portion of spending that is discretionary
  monthlySavingsCents: number;
  startingSavingsCents: number;
  savingsGoalCents: number;
  businessRevenueCents: number;
  businessExpensesCents: number;
  adSpendCents: number;
  weeklyBusinessHours: number;
  weeklyLearningHours: number;
  dailyScreenMin: number;
  bedtime: string;
  wakeTime: string;
  purchaseCents: number;
  purchaseMonth: number;
}

export function simulate(p: LabParams, months = 60) {
  const bizProfit = p.businessRevenueCents - p.businessExpensesCents - p.adSpendCents;
  const savingsSeries = projectBalance({
    startingCents: p.startingSavingsCents, monthlyIncomeCents: p.monthlySavingsCents, monthlySpendingCents: 0,
    monthlyBusinessProfitCents: 0, plannedPurchases: p.purchaseCents > 0 ? [{ month: p.purchaseMonth, cents: p.purchaseCents, label: "Planned purchase" }] : [],
  }, months);
  const cashFlow = p.monthlyIncomeCents + bizProfit - p.monthlySpendingCents - p.monthlySavingsCents;
  const goalMonth = savingsSeries.find((x) => x.balanceCents >= p.savingsGoalCents)?.month ?? null;
  const [bh, bm] = p.bedtime.split(":").map(Number);
  const [wh, wm] = p.wakeTime.split(":").map(Number);
  const sleepWindow = ((wh * 60 + wm - (bh * 60 + bm)) + 1440) % 1440;
  return {
    bizProfitCents: bizProfit,
    monthlyCashFlowCents: cashFlow,
    savingsSeries,
    goalMonth,
    sleepWindowMin: sleepWindow,
    weeklyScreenHours: (p.dailyScreenMin * 7) / 60,
    yearlyLearningHours: p.weeklyLearningHours * 52,
    yearlyBusinessHours: p.weeklyBusinessHours * 52,
  };
}

export function diffSim(base: ReturnType<typeof simulate>, next: ReturnType<typeof simulate>) {
  return {
    cashFlowDelta: next.monthlyCashFlowCents - base.monthlyCashFlowCents,
    bizProfitDelta: next.bizProfitCents - base.bizProfitCents,
    savings12Delta: (next.savingsSeries[12]?.balanceCents ?? 0) - (base.savingsSeries[12]?.balanceCents ?? 0),
    sleepWindowDelta: next.sleepWindowMin - base.sleepWindowMin,
    screenHoursFreedPerWeek: base.weeklyScreenHours - next.weeklyScreenHours,
    learningHoursPerYearDelta: next.yearlyLearningHours - base.yearlyLearningHours,
  };
}
