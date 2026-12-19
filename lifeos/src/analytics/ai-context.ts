/** The exact, minimal data package that would be sent to an optional AI provider. Shown to the user before sending. */
import type { Ctx } from "./context";
import { lastDays, avgOf } from "./window";
import { flowTotals } from "@/lib/finance";
import { addDays } from "@/lib/dates";
import { runDiagnostics } from "./diagnostics";
import { round } from "./round";

export function aiPayload(ctx: Ctx, allowJournal: boolean) {
  const L30 = lastDays(ctx.days, ctx.today, 30);
  const a = (f: Parameters<typeof avgOf>[1]) => round(avgOf(L30, f).value);
  const fin = flowTotals(ctx.txs, { start: addDays(ctx.today, -29), end: ctx.today }, "personal");
  return {
    period: `${addDays(ctx.today, -29)} to ${ctx.today}`,
    daysRecorded: L30.length,
    averages30d: {
      sleepMinutes: a((d) => d.sleep?.durationMin), morningEnergy: a((d) => d.sleep?.morningEnergy), mood: a((d) => d.wellbeing?.mood),
      stress: a((d) => d.wellbeing?.stress), focusMinutes: a((d) => d.productivity?.focusMin), screenMinutes: a((d) => d.productivity?.screenMin),
      learningHours: a((d) => d.productivity?.learningHours),
    },
    finance30d: { income: fin.incomeCents / 100, netExpenses: fin.netExpenseCents / 100, savings: fin.savingsCents / 100, currency: ctx.profile.currency },
    activeGoals: ctx.goals.filter((g) => g.status === "active").map((g) => g.name),
    diagnostics: runDiagnostics(ctx).map((d) => `${d.code}: ${d.title} — ${d.observation}`),
    ...(allowJournal ? { journal: L30.filter((d) => d.journal).map((d) => ({ date: d.date, ...d.journal })) } : {}),
  };
}
