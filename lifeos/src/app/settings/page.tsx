import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { getCtx } from "@/server/context";
import { str, type SP } from "@/lib/range";
import * as s from "@/db/schema";
import { backupDir, dbPath } from "@/db/paths";
import { lockEnabled } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { AppearanceTab, PreferencesTab, TargetsTab, AnalyticsTab, MetricsTab, DataTab, PrivacyTab, type MetricRow } from "@/components/modules/settings/SettingsClient";

const TABS = [["appearance", "Profile & appearance"], ["preferences", "Preferences"], ["targets", "Targets"], ["analytics", "Analytics"], ["metrics", "Custom metrics"], ["data", "Data & backups"], ["privacy", "Privacy & AI"]] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = TABS.find(([k]) => k === str(sp.tab))?.[0] ?? "appearance";
  const { c, ctx } = await getCtx();
  const st = ctx.settings;
  let body;
  if (tab === "appearance") body = <AppearanceTab s={st.appearance} profile={{ name: ctx.profile.name, ageRange: ctx.profile.ageRange, timeZone: ctx.profile.timeZone, currency: ctx.profile.currency }} />;
  else if (tab === "preferences") body = <PreferencesTab s={st.preferences} />;
  else if (tab === "targets") body = <TargetsTab s={st.targets} currency={ctx.profile.currency} />;
  else if (tab === "analytics") body = <AnalyticsTab s={st.analytics} />;
  else if (tab === "metrics") {
    const rows: MetricRow[] = c.db.select().from(s.customMetrics).all().map((m) => { const obs = ctx.observations.filter((o) => o.metricId === m.id); return { ...m, count: obs.length, last: obs.at(-1)?.date ?? null } as MetricRow; });
    body = <MetricsTab metrics={rows} today={ctx.today} />;
  } else if (tab === "data") {
    const dir = backupDir();
    const backups = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".db")).map((f) => { const p = path.join(dir, f); const stt = fs.statSync(p); return { name: f, size: stt.size, mtime: stt.mtime.toISOString() }; }).sort((a, b) => b.mtime.localeCompare(a.mtime)).slice(0, 50) : [];
    const counts = { "check-ins": ctx.days.length, transactions: ctx.txs.length, "habit records": ctx.habitRecords.length, goals: ctx.goals.length };
    body = <DataTab mode={c.mode} paths={{ data: path.dirname(dbPath(c.mode)), db: dbPath(c.mode), backups: dir }} backups={backups} counts={counts} />;
  } else {
    const hasKey = !!c.db.select().from(s.settings).where(eq(s.settings.key, "ai_key")).get();
    body = <PrivacyTab ai={st.privacy.ai} lockOn={lockEnabled()} hasKey={hasKey} />;
  }
  return (
    <div className="space-y-4">
      <PageHeader code="18" title="Settings" subtitle="Every preference is stored in your local database." />
      <div className="grid lg:grid-cols-[220px_1fr] gap-4">
        <nav aria-label="Settings sections" className="flex lg:flex-col gap-1 overflow-x-auto">
          {TABS.map(([k, l]) => <Link key={k} href={`/settings?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={`whitespace-nowrap text-sm px-3 py-2 border-l-2 ${tab === k ? "border-accent bg-bg-3 text-ink" : "border-transparent text-ink-2 hover:text-ink hover:bg-bg-3/50"}`}>{l}</Link>)}
        </nav>
        <section className="panel p-4 md:p-6 min-w-0" key={tab}>{body}</section>
      </div>
    </div>
  );
}
