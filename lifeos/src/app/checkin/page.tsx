import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { getCtx } from "@/server/context";
import { isISODate } from "@/lib/dates";
import { str, type SP } from "@/lib/range";
import { CheckinFlow, type CheckinInitial } from "@/components/modules/CheckinFlow";

export default async function CheckinPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const q = str(sp.date);
  const date = q && isISODate(q) && q <= ctx.today ? q : ctx.today;
  const day = ctx.days.find((d) => d.date === date) ?? null;
  const draft = c.db.select().from(s.checkinDrafts).where(eq(s.checkinDrafts.date, date)).get() ?? null;
  const fin = day ? ctx.txs.filter((t) => t.entryId === day.entryId && t.source === "checkin") : [];
  const sumOf = (type: string, cat: string, scope: string) => { const xs = fin.filter((t) => t.type === type && t.category === cat && t.scope === scope); return xs.length ? xs.reduce((a, t) => a + t.amountCents, 0) / 100 : null; };
  const habitRecs = ctx.habitRecords.filter((r) => r.date === date);
  const metricsToday = ctx.observations.filter((o) => o.date === date);
  const habits = ctx.habits.filter((h) => {
    if (h.schedule.frequency !== "weekdays") return true;
    const wd = new Date(date + "T00:00:00Z").getUTCDay();
    return h.schedule.weekdays.includes(wd) || habitRecs.some((r) => r.habitId === h.id);
  });
  const initial: CheckinInitial = {
    date, today: ctx.today, exists: !!day, currency: ctx.profile.currency,
    sleep: day?.sleep ?? {}, activity: day?.activity ?? {}, productivity: day?.productivity ? { ...day.productivity } : {},
    finance: { employmentIncome: sumOf("income", "employment", "personal"), personalExpenses: sumOf("expense", "general", "personal"), savings: sumOf("savings", "savings", "personal"), otherIn: sumOf("income", "other", "personal"), otherOut: sumOf("expense", "other", "personal"), businessRevenue: sumOf("income", "revenue", "business"), businessExpenses: sumOf("expense", "other_operating", "business"), businessId: fin.find((t) => t.scope === "business")?.businessId ?? ctx.businesses.find((b) => b.status === "active")?.id ?? null },
    wellbeing: day ? { ...(day.wellbeing ?? {}), ...(day.social ? { socialMin: day.social.socialMin, conversations: day.social.conversations, newExperience: day.social.newExperience, commComfort: day.social.commComfort } : {}) } : {},
    reflection: day?.journal ?? {},
    habits: habitRecs.map((r) => ({ habitId: r.habitId, status: r.status, value: r.value, cravings: r.cravings, trigger: r.trigger, note: r.note })),
    metrics: Object.fromEntries(metricsToday.map((o) => [ctx.metrics.find((m) => m.id === o.metricId)?.key ?? "", o.value])),
    draft: draft ? { payload: draft.payload, updatedAt: draft.updatedAt } : null,
    habitDefs: habits.map((h) => ({ id: h.id, name: h.name, measurement: h.measurement, unit: h.unit, target: h.target, cessation: h.cessation, options: h.options })),
    metricDefs: ctx.metrics.filter((m) => m.inCheckin && !m.archived).map((m) => ({ key: m.key, name: m.name, unit: m.unit, min: m.min, max: m.max, precision: m.precision, inputType: m.inputType, description: m.description })),
    businesses: ctx.businesses.filter((b) => b.status !== "closed").map((b) => ({ id: b.id, name: b.name })),
    recentDates: ctx.days.slice(-10).map((d) => d.date).reverse(),
  };
  return <CheckinFlow key={date} initial={initial} />;
}
