import { NextResponse } from "next/server";
import { sql, desc } from "drizzle-orm";
import * as s from "@/db/schema";
import { isUnlocked } from "@/server/auth";
import { conn } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isUnlocked())) return NextResponse.json({ ok: false, locked: true }, { status: 401 });
  try {
    const c = await conn();
    const n = c.db.select({ n: sql<number>`count(*)` }).from(s.dailyEntries).get()?.n ?? 0;
    const last = c.db.select({ d: s.dailyEntries.date }).from(s.dailyEntries).orderBy(desc(s.dailyEntries.date)).limit(1).get()?.d ?? null;
    return NextResponse.json({ ok: true, mode: c.mode, entries: n, lastEntry: last });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Database error" }, { status: 500 });
  }
}
