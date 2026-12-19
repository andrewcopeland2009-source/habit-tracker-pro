/** Persists diagnostic candidates, de-duplicating by fingerprint and respecting user state. */
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Conn } from "@/db/client";
import type { Ctx } from "@/analytics/context";
import { runDiagnostics } from "@/analytics/diagnostics";

export function syncDiagnostics(c: Conn, ctx: Ctx) {
  const cands = runDiagnostics(ctx);
  const now = new Date().toISOString();
  const seen = new Set<string>();
  c.sqlite.transaction(() => {
    const existing = new Map(c.db.select().from(s.diagnostics).all().map((d) => [d.fingerprint, d]));
    for (const d of cands) {
      seen.add(d.fingerprint);
      const ex = existing.get(d.fingerprint);
      const body = {
        code: d.code, system: d.system, title: d.title, severity: d.severity, observation: d.observation,
        metrics: JSON.stringify(d.metrics), comparison: d.comparison, confidence: d.confidence, uncertainty: d.uncertainty,
        action: d.action, link: d.link, lastSeen: now, active: true,
      };
      if (!ex) {
        c.db.insert(s.diagnostics).values({ ...body, fingerprint: d.fingerprint, firstSeen: now, state: "open" }).run();
        continue;
      }
      let state = ex.state;
      // A snooze expires; a resolved item whose condition returns after resolution is reopened.
      if (state === "snoozed" && ex.snoozedUntil && ex.snoozedUntil <= ctx.today) state = "open";
      if (state === "resolved" && !ex.active) state = "open";
      // Safeguards cannot stay dismissed while the condition persists across a new day.
      if (d.safeguard && state === "dismissed" && ex.lastSeen.slice(0, 10) < now.slice(0, 10)) state = "open";
      c.db.update(s.diagnostics).set({ ...body, state, occurrences: ex.active ? ex.occurrences : ex.occurrences + 1 }).where(eq(s.diagnostics.id, ex.id)).run();
    }
    for (const [fp, ex] of existing) if (!seen.has(fp) && ex.active) c.db.update(s.diagnostics).set({ active: false }).where(eq(s.diagnostics.id, ex.id)).run();
  })();
}

export function loadDiagnostics(c: Conn) {
  return c.db.select().from(s.diagnostics).all().map((d) => ({ ...d, metrics: JSON.parse(d.metrics) as { label: string; value: string }[] }));
}
export type DiagnosticRow = ReturnType<typeof loadDiagnostics>[number];
