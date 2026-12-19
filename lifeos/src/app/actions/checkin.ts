"use server";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { checkinSchema } from "@/lib/validation";
import { saveCheckin, deleteCheckin } from "@/server/checkin-write";
import { buildCtx } from "@/server/context";
import { syncDiagnostics } from "@/server/diagnostics-sync";
import { runDiagnostics } from "@/analytics/diagnostics";
import { run } from "./util";
import { lastDays, avgOf } from "@/analytics/window";
import { fmtHours, fmtNum } from "@/lib/format";

export async function saveCheckinAction(payload: unknown) {
  return run(async () => {
    const c = await guarded();
    const input = checkinSchema.parse(payload);
    const res = saveCheckin(c, input); // throws → nothing committed, error returned
    // Verify persistence before reporting success.
    const stored = c.db.select().from(s.dailyEntries).where(eq(s.dailyEntries.date, input.date)).get();
    if (!stored) throw new Error("The entry could not be verified in the database after saving.");
    const ctx = buildCtx(c);
    syncDiagnostics(c, ctx);
    const L7 = lastDays(ctx.days, input.date, 7);
    const day = ctx.days.find((d) => d.date === input.date)!;
    const summary = [
      day.sleep?.durationMin != null && `Sleep ${fmtHours(day.sleep.durationMin)} (7-day avg ${fmtHours(avgOf(L7, (d) => d.sleep?.durationMin).value)})`,
      day.productivity?.focusMin != null && `Focus ${fmtHours(day.productivity.focusMin)}`,
      day.wellbeing?.mood != null && `Mood ${day.wellbeing.mood}/10 (7-day avg ${fmtNum(avgOf(L7, (d) => d.wellbeing?.mood).value)})`,
    ].filter(Boolean) as string[];
    const observations = runDiagnostics(ctx).filter((d) => d.severity !== "info").slice(0, 3).map((d) => ({ code: d.code, title: d.title, observation: d.observation }));
    return { ...res, summary, observations };
  });
}

export async function saveDraftAction(date: string, payload: string) {
  return run(async () => {
    const c = await guarded();
    if (payload.length > 200_000) throw new Error("Draft too large.");
    c.db.insert(s.checkinDrafts).values({ date, payload, updatedAt: new Date().toISOString() })
      .onConflictDoUpdate({ target: s.checkinDrafts.date, set: { payload, updatedAt: new Date().toISOString() } }).run();
  });
}

export async function discardDraftAction(date: string) {
  return run(async () => {
    const c = await guarded();
    c.db.delete(s.checkinDrafts).where(eq(s.checkinDrafts.date, date)).run();
  });
}

export async function deleteCheckinAction(date: string) {
  return run(async () => {
    const c = await guarded();
    deleteCheckin(c, date);
    syncDiagnostics(c, buildCtx(c));
  }, "Entry deleted.");
}
