/**
 * Optional AI interpretation. Disabled by default. Nothing is sent unless:
 *   1. a provider is configured in Settings → Privacy, and
 *   2. the request carries consent=true after the user has seen the exact payload (preview=true returns it).
 * Responses are interpretations; this endpoint never modifies any record.
 */
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { buildCtx } from "@/server/context";
import { aiPayload } from "@/analytics/ai-context";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let c;
  try { c = await guarded(); } catch { return NextResponse.json({ error: "Locked" }, { status: 401 }); }
  const body = (await req.json().catch(() => ({}))) as { question?: string; preview?: boolean; consent?: boolean };
  const ctx = buildCtx(c);
  const ai = ctx.settings.privacy.ai;
  const question = String(body.question ?? "").slice(0, 2000);
  const payload = aiPayload(ctx, ai.allowJournal);
  const system = "You are an analytical assistant inside a personal tracking app. Use ONLY the data provided. Label conclusions as interpretations, cite the specific figures you used, never give medical diagnoses, never claim causation from correlation, and keep suggestions small and safe.";
  if (body.preview || !body.consent) {
    return NextResponse.json({ preview: true, provider: ai.provider, endpoint: ai.endpoint, model: ai.model, system, question, payload });
  }
  if (ai.provider === "disabled") return NextResponse.json({ error: "AI is disabled. Configure a provider in Settings → Privacy." }, { status: 400 });
  const messages = [{ role: "system", content: system }, { role: "user", content: `Question: ${question}\n\nRecorded data (JSON):\n${JSON.stringify(payload)}` }];
  try {
    let text = "";
    if (ai.provider === "ollama") {
      const r = await fetch(new URL("/api/chat", ai.endpoint), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: ai.model, messages, stream: false }), signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`Ollama responded ${r.status}`);
      text = (await r.json()).message?.content ?? "";
    } else {
      const key = c.db.select().from(s.settings).where(eq(s.settings.key, "ai_key")).get()?.value;
      const r = await fetch(new URL("/v1/chat/completions", ai.endpoint), { method: "POST", headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${JSON.parse(key)}` } : {}) }, body: JSON.stringify({ model: ai.model, messages }), signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`Provider responded ${r.status}`);
      text = (await r.json()).choices?.[0]?.message?.content ?? "";
    }
    return NextResponse.json({ interpretation: text, dataUsed: Object.keys(payload), payload });
  } catch (e) {
    return NextResponse.json({ error: `Could not reach the AI provider: ${(e as Error).message}` }, { status: 502 });
  }
}
