import { NextRequest, NextResponse } from "next/server";
import { guarded } from "@/server/auth";
import { exportJson, toCsv } from "@/server/backup";
import { loadDays, loadTransactions, loadHabitRecords, loadHabits } from "@/server/repo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  let c;
  try { c = await guarded(); } catch { return NextResponse.json({ error: "Locked" }, { status: 401 }); }
  const format = req.nextUrl.searchParams.get("format") ?? "json";
  const table = req.nextUrl.searchParams.get("table") ?? "daily";
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "json") {
    return new NextResponse(JSON.stringify(exportJson(c), null, 2), {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="lifeos-${c.mode}-${stamp}.json"` },
    });
  }
  let csv = "";
  if (table === "transactions") {
    csv = toCsv(loadTransactions(c).map((t) => ({ date: t.date, amount: (t.amountCents / 100).toFixed(2), type: t.type, category: t.category, description: t.description, scope: t.scope, business_id: t.businessId, source: t.source, notes: t.notes })));
  } else if (table === "habits") {
    const names = new Map(loadHabits(c, true).map((h) => [h.id, h.name]));
    csv = toCsv(loadHabitRecords(c).map((r) => ({ date: r.date, habit: names.get(r.habitId), status: r.status, value: r.value, cravings: r.cravings, trigger: r.trigger, note: r.note })));
  } else {
    csv = toCsv(loadDays(c).map((d) => ({
      date: d.date, bedtime: d.sleep?.bedtime, sleep_onset: d.sleep?.sleepOnset, wake_time: d.sleep?.wakeTime, sleep_min: d.sleep?.durationMin, sleep_quality: d.sleep?.quality,
      morning_energy: d.sleep?.morningEnergy, recovery: d.sleep?.recovery, active: d.activity?.active, activity_type: d.activity?.activityType, activity_min: d.activity?.durationMin,
      enjoyment: d.activity?.enjoyment, discomfort: d.activity?.discomfort, regular_meals: d.activity?.regularMeals, job_h: d.productivity?.jobHours, business_h: d.productivity?.businessHours,
      learning_h: d.productivity?.learningHours, focus_min: d.productivity?.focusMin, screen_min: d.productivity?.screenMin, tasks_done: d.productivity?.tasksCompleted,
      priorities: d.productivity?.prioritiesDone, mood: d.wellbeing?.mood, stress: d.wellbeing?.stress, motivation: d.wellbeing?.motivation, connection: d.wellbeing?.connection,
      satisfaction: d.wellbeing?.satisfaction, social_min: d.social?.socialMin, went_well: d.journal?.wentWell, held_back: d.journal?.heldBack, learned: d.journal?.learned, adjustment: d.journal?.adjustment,
    })));
  }
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="lifeos-${table}-${stamp}.csv"` } });
}
