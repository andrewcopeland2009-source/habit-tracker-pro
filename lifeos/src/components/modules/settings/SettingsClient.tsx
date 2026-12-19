"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, Lock, Eye, Send, Plus, Archive, RotateCcw } from "lucide-react";
import { Button, TextInput, SelectInput, Segmented, Toggle, Tag, Modal, TextArea } from "@/components/ui";
import { ActionForm, ActionButton, ModalForm, useAction, toast } from "@/components/ui/actions";
import { saveSettingsAction, saveProfileAction, createBackupAction, restoreBackupAction, uploadRestoreAction, deletePersonalRecordsAction, factoryResetAction, regenerateDemoAction, setPasswordAction, lockAction, saveAiKeyAction, setModeAction } from "@/app/actions/data";
import { upsertMetricAction, archiveMetricAction, recordMetricAction } from "@/app/actions/misc";
import { MODULES, SUMMARY_METRICS, type Settings } from "@/lib/settings";
import { cn, fmtDate } from "@/lib/format";

const ACCENTS = ["#D9FF43", "#47D993", "#6F9FFF", "#B89CFF", "#E8B85A", "#6FD6C6", "#E08FB4"];
const TZS = typeof Intl !== "undefined" && "supportedValuesOf" in Intl ? (Intl as any).supportedValuesOf("timeZone") as string[] : ["UTC"];

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid md:grid-cols-[260px_1fr] gap-2 md:gap-6 py-3 border-b border-line/60">
      <div><div className="text-sm">{label}</div>{hint && <div className="text-xs text-ink-3 mt-0.5">{hint}</div>}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function useSection<T>(initial: T) {
  const [v, setV] = useState<T>(initial);
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  return { v, setV, dirty, up: <K extends keyof T>(k: K, x: T[K]) => setV((o) => ({ ...o, [k]: x })), reset: () => setV(initial) };
}

function SaveBar({ dirty, onSave, onReset, pending }: { dirty: boolean; onSave: () => void; onReset: () => void; pending: boolean }) {
  return (
    <div className={cn("sticky bottom-0 mt-4 flex items-center gap-2 py-3 bg-bg-2/95 backdrop-blur border-t border-line transition-opacity", !dirty && "opacity-60")}>
      <Button variant="primary" disabled={!dirty || pending} onClick={onSave}>{pending ? "Saving…" : "Save changes"}</Button>
      <Button variant="ghost" disabled={!dirty || pending} onClick={onReset}>Discard</Button>
      {dirty && <span className="micro text-warn">UNSAVED CHANGES</span>}
    </div>
  );
}

const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

/* ── Appearance & profile ────────────────────────────────────────────── */
export function AppearanceTab({ s, profile }: { s: Settings["appearance"]; profile: { name: string | null; ageRange: string | null; timeZone: string; currency: string } }) {
  const a = useSection(s);
  const p = useSection(profile);
  const { exec, pending } = useAction();
  const router = useRouter();
  return (
    <div>
      <h3 className="label mb-1">Profile</h3>
      <Row label="Display name"><TextInput label="Name" value={p.v.name ?? ""} onChange={(e) => p.up("name", e.target.value)} /></Row>
      <Row label="Age range" hint="Used only to choose age-appropriate published guidance and flag benchmark mismatches.">
        <Segmented value={p.v.ageRange ?? ""} onChange={(v) => p.up("ageRange", v || null)} options={[{ value: "", label: "Not set" }, ...["13-17", "18-24", "25-34", "35-49", "50-64", "65+"].map((x) => ({ value: x, label: x }))]} size="sm" />
      </Row>
      <Row label="Time zone" hint="Defines when a day starts and ends.">
        <select className="input w-72" value={p.v.timeZone} onChange={(e) => p.up("timeZone", e.target.value)}>{TZS.map((z) => <option key={z}>{z}</option>)}</select>
      </Row>
      <Row label="Currency"><input className="input w-24 uppercase" maxLength={3} value={p.v.currency} onChange={(e) => p.up("currency", e.target.value.toUpperCase())} /></Row>
      {p.dirty && <div className="py-2"><Button variant="primary" size="sm" disabled={pending} onClick={() => exec(() => saveProfileAction(p.v))}>Save profile</Button></div>}

      <h3 className="label mt-6 mb-1">Appearance</h3>
      <Row label="Accent color">
        <div className="flex items-center gap-2 flex-wrap">
          {ACCENTS.map((c) => <button key={c} type="button" aria-label={`Accent ${c}`} onClick={() => a.up("accent", c)} className={cn("w-7 h-7 border-2", a.v.accent.toUpperCase() === c ? "border-ink" : "border-transparent")} style={{ background: c }} />)}
          <input type="color" aria-label="Custom accent" value={a.v.accent} onChange={(e) => a.up("accent", e.target.value)} className="w-9 h-7 bg-transparent border border-line" />
        </div>
      </Row>
      <Row label="Font size" hint={`${Math.round(a.v.fontScale * 100)}%`}><input type="range" className="slider max-w-xs" min={0.85} max={1.25} step={0.05} value={a.v.fontScale} onChange={(e) => a.up("fontScale", Number(e.target.value))} /></Row>
      <Row label="Layout density"><Segmented value={a.v.density} onChange={(v) => a.up("density", v)} options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]} size="sm" /></Row>
      <Row label="Sidebar" hint="Auto collapses on narrower screens."><Segmented value={a.v.sidebar} onChange={(v) => a.up("sidebar", v)} options={[{ value: "auto", label: "Auto" }, { value: "expanded", label: "Expanded" }, { value: "collapsed", label: "Collapsed" }]} size="sm" /></Row>
      <Row label="Animation intensity"><Segmented value={a.v.animation} onChange={(v) => a.up("animation", v)} options={[{ value: "full", label: "Full" }, { value: "subtle", label: "Subtle" }, { value: "off", label: "Off" }]} size="sm" /></Row>
      <Row label="Reduced motion" hint="System follows your operating system preference."><Segmented value={a.v.reducedMotion} onChange={(v) => a.up("reducedMotion", v)} options={[{ value: "system", label: "System" }, { value: "on", label: "Always reduce" }, { value: "off", label: "Never" }]} size="sm" /></Row>
      <Row label="3D graphics quality" hint="Controls Life Core particle density. If frame rate drops, quality steps down automatically; if WebGL is unavailable, a 2D view is used.">
        <Segmented value={a.v.graphics} onChange={(v) => a.up("graphics", v)} options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "cinematic", label: "Cinematic" }]} size="sm" />
      </Row>
      <Row label="Background effects"><Toggle checked={a.v.backgroundEffects} onChange={(v) => a.up("backgroundEffects", v)} label="Animated background field" /></Row>
      <Row label="Boot sequence" hint="Shown once per browser session; always skippable."><Toggle checked={a.v.bootSequence} onChange={(v) => a.up("bootSequence", v)} label="Show startup sequence" /></Row>
      <Row label="Command Center metrics" hint="Choose and order the summary metrics (click to toggle; order follows selection).">
        <div className="flex flex-wrap gap-1">
          {SUMMARY_METRICS.map((m) => { const i = a.v.dashboardMetrics.indexOf(m.key); return (
            <button key={m.key} type="button" onClick={() => a.up("dashboardMetrics", i >= 0 ? a.v.dashboardMetrics.filter((x) => x !== m.key) : [...a.v.dashboardMetrics, m.key])} className={cn("text-xs px-2 py-1 border", i >= 0 ? "border-accent text-ink bg-accent/10" : "border-line text-ink-3 hover:text-ink")}>
              {i >= 0 && <span className="font-mono text-accent mr-1">{i + 1}</span>}{m.label}
            </button>); })}
        </div>
      </Row>
      <SaveBar dirty={a.dirty} pending={pending} onReset={a.reset} onSave={() => exec(() => saveSettingsAction({ appearance: a.v }), { onOk: () => router.refresh() })} />
    </div>
  );
}

/* ── Preferences ─────────────────────────────────────────────────────── */
export function PreferencesTab({ s }: { s: Settings["preferences"] }) {
  const p = useSection(s);
  const { exec, pending } = useAction();
  return (
    <div>
      <Row label="Date format"><Segmented value={p.v.dateFormat} onChange={(v) => p.up("dateFormat", v)} options={["DD MMM YYYY", "YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY"].map((x) => ({ value: x as typeof p.v.dateFormat, label: x }))} size="sm" /></Row>
      <Row label="Units" hint="Default resistance unit for new exercises (kg or lb)."><Segmented value={p.v.units} onChange={(v) => p.up("units", v)} options={[{ value: "metric", label: "Metric" }, { value: "imperial", label: "Imperial" }]} size="sm" /></Row>
      <Row label="Nightly check-in time" hint="After this time, a “check-in due” reminder appears in the header until today is recorded."><input type="time" className="input" value={p.v.checkinTime} onChange={(e) => p.up("checkinTime", e.target.value)} /></Row>
      <Row label="Default comparison period"><Segmented value={p.v.comparisonPeriod} onChange={(v) => p.up("comparisonPeriod", v)} options={["7d", "14d", "30d", "90d"].map((x) => ({ value: x as typeof p.v.comparisonPeriod, label: x.toUpperCase() }))} size="sm" /></Row>
      <Row label="Week starts on Monday"><Toggle checked={p.v.weekStartsMonday} onChange={(v) => p.up("weekStartsMonday", v)} label="Monday" /></Row>
      <Row label="Enabled modules" hint="Disabled modules are hidden from navigation. Their data is kept.">
        <div className="flex flex-wrap gap-1">{MODULES.map((m) => { const on = p.v.enabledModules.includes(m); return <button key={m} type="button" onClick={() => p.up("enabledModules", on ? p.v.enabledModules.filter((x) => x !== m) : [...p.v.enabledModules, m])} className={cn("text-xs px-2 py-1 border capitalize", on ? "border-accent bg-accent/10" : "border-line text-ink-3")}>{on && <Check size={10} className="inline mr-1" />}{m}</button>; })}</div>
      </Row>
      <SaveBar dirty={p.dirty} pending={pending} onReset={p.reset} onSave={() => exec(() => saveSettingsAction({ preferences: p.v }))} />
    </div>
  );
}

/* ── Targets ─────────────────────────────────────────────────────────── */
export function TargetsTab({ s, currency }: { s: Settings["targets"]; currency: string }) {
  const toForm = (t: Settings["targets"]) => ({ sleepHours: t.sleepHours?.toString() ?? "", bedtime: t.bedtime ?? "", wakeTime: t.wakeTime ?? "", focusMinPerDay: t.focusMinPerDay?.toString() ?? "", screenMinPerDay: t.screenMinPerDay?.toString() ?? "", activeDaysPerWeek: t.activeDaysPerWeek?.toString() ?? "", monthlySavings: t.monthlySavingsCents != null ? (t.monthlySavingsCents / 100).toString() : "", savingsGoal: t.savingsGoalCents != null ? (t.savingsGoalCents / 100).toString() : "", learningHoursPerWeek: t.learningHoursPerWeek?.toString() ?? "", socialMinPerWeek: t.socialMinPerWeek?.toString() ?? "" });
  const f = useSection(toForm(s));
  const { exec, pending } = useAction();
  const fld = (k: keyof ReturnType<typeof toForm>, label: string, hint: string, type = "number", extra: Record<string, unknown> = {}) => (
    <Row label={label} hint={hint}><input className="input w-40" type={type} value={f.v[k]} onChange={(e) => f.up(k, e.target.value)} placeholder="not set" {...extra} /></Row>
  );
  const save = () => {
    const m = (x: string) => (x.trim() === "" ? null : Math.round(Number(x) * 100));
    exec(() => saveSettingsAction({ targets: {
      sleepHours: numOrNull(f.v.sleepHours), bedtime: f.v.bedtime || null, wakeTime: f.v.wakeTime || null, focusMinPerDay: numOrNull(f.v.focusMinPerDay), screenMinPerDay: numOrNull(f.v.screenMinPerDay),
      activeDaysPerWeek: numOrNull(f.v.activeDaysPerWeek), monthlySavingsCents: m(f.v.monthlySavings), savingsGoalCents: m(f.v.savingsGoal), learningHoursPerWeek: numOrNull(f.v.learningHoursPerWeek), socialMinPerWeek: numOrNull(f.v.socialMinPerWeek),
    } }));
  };
  return (
    <div>
      <p className="text-sm text-ink-3 mb-2">Targets drive statuses and diagnostics. A blank target shows as “Target not configured” rather than guessing. Changes are logged on your timeline; past records are never altered.</p>
      {fld("sleepHours", "Sleep duration (hours)", "Published guidance: 8–10 h for ages 13–18; ≥7 h for adults.", "number", { step: 0.25, min: 4, max: 14 })}
      {fld("bedtime", "Bedtime target", "", "time")}
      {fld("wakeTime", "Wake time target", "", "time")}
      {fld("focusMinPerDay", "Focused work (min/day)", "")}
      {fld("screenMinPerDay", "Recreational screen limit (min/day)", "")}
      {fld("activeDaysPerWeek", "Active days per week", "", "number", { min: 0, max: 7 })}
      {fld("learningHoursPerWeek", "Learning (hours/week)", "")}
      {fld("socialMinPerWeek", "Social time (min/week)", "")}
      {fld("monthlySavings", `Monthly savings (${currency})`, "", "number", { step: 0.01, min: 0 })}
      {fld("savingsGoal", `Savings goal (${currency})`, "Used for progress and projections.", "number", { step: 0.01, min: 0 })}
      <SaveBar dirty={f.dirty} pending={pending} onReset={f.reset} onSave={save} />
    </div>
  );
}

/* ── Analytics ───────────────────────────────────────────────────────── */
export function AnalyticsTab({ s }: { s: Settings["analytics"] }) {
  const a = useSection(s);
  const { exec, pending } = useAction();
  const th = (k: keyof Settings["analytics"]["thresholds"], label: string, hint: string, step = 1, min = 0, max = 300) => (
    <Row label={label} hint={hint}><input className="input w-28" type="number" step={step} min={min} max={max} value={a.v.thresholds[k]} onChange={(e) => a.up("thresholds", { ...a.v.thresholds, [k]: Number(e.target.value) })} /></Row>
  );
  return (
    <div>
      <Row label="Rolling-average window" hint="Days used for trend lines."><input className="input w-28" type="number" min={3} max={60} value={a.v.rollingWindow} onChange={(e) => a.up("rollingWindow", Number(e.target.value))} /></Row>
      <Row label="Minimum observations for correlations" hint="Pairs required before a coefficient is reported. Lower values produce more chance findings."><input className="input w-28" type="number" min={10} max={365} value={a.v.minCorrelationObs} onChange={(e) => a.up("minCorrelationObs", Number(e.target.value))} /></Row>
      <Row label="Diagnostics engine" hint="Safety notices (repeated difficult days, recurring pain) stay on regardless."><Toggle checked={a.v.diagnosticsEnabled} onChange={(v) => a.up("diagnosticsEnabled", v)} label="Enabled" /></Row>
      <Row label="External benchmarks"><Toggle checked={a.v.showPopulationBenchmarks} onChange={(v) => a.up("showPopulationBenchmarks", v)} label="Show cited external comparisons" /></Row>
      <h3 className="label mt-5 mb-1">Diagnostic thresholds</h3>
      {th("sleepDropMin", "Sleep drop (minutes)", "Flag when 7-day average falls this far below the previous week.", 5, 10, 240)}
      {th("spendIncreasePct", "Spending increase (%)", "Flag discretionary spending this far above your usual month.", 5, 5, 200)}
      {th("screenIncreaseMin", "Screen time increase (min/day)", "", 5, 10, 300)}
      {th("stressHigh", "High stress level (/10)", "", 1, 5, 10)}
      {th("habitConsistencyLow", "Low habit consistency (0–1)", "", 0.05, 0.1, 0.9)}
      <SaveBar dirty={a.dirty} pending={pending} onReset={a.reset} onSave={() => exec(() => saveSettingsAction({ analytics: a.v }))} />
    </div>
  );
}

/* ── Custom metrics ──────────────────────────────────────────────────── */
export interface MetricRow { id: number; key: string; name: string; description: string | null; category: string; unit: string | null; inputType: string; min: number | null; max: number | null; precision: number; direction: string; target: number | null; aggregation: string; chart: string; inCheckin: boolean; archived: boolean; count: number; last: string | null }

function MetricFields({ m }: { m?: MetricRow }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {m && <input type="hidden" name="id" value={m.id} />}
      <TextInput label="Name" name="name" required defaultValue={m?.name} />
      <TextInput label="Category" name="category" required defaultValue={m?.category ?? "personal"} />
      <SelectInput label="Input type" name="inputType" defaultValue={m?.inputType ?? "number"} options={[{ value: "number", label: "Number" }, { value: "scale", label: "Scale" }, { value: "boolean", label: "Yes / no" }, { value: "duration", label: "Duration (min)" }]} />
      <TextInput label="Unit" name="unit" defaultValue={m?.unit ?? ""} />
      <TextInput label="Minimum" name="min" type="number" step="any" defaultValue={m?.min ?? ""} />
      <TextInput label="Maximum" name="max" type="number" step="any" defaultValue={m?.max ?? ""} />
      <TextInput label="Decimal places" name="precision" type="number" min={0} max={4} defaultValue={m?.precision ?? 0} />
      <TextInput label="Target" name="target" type="number" step="any" defaultValue={m?.target ?? ""} />
      <SelectInput label="Better when" name="direction" defaultValue={m?.direction ?? "neutral"} options={[{ value: "up", label: "Higher" }, { value: "down", label: "Lower" }, { value: "neutral", label: "Neutral" }]} />
      <SelectInput label="Aggregation" name="aggregation" defaultValue={m?.aggregation ?? "average"} options={["average", "sum", "median", "min", "max", "latest", "completion"].map((x) => ({ value: x, label: x }))} />
      <SelectInput label="Chart" name="chart" defaultValue={m?.chart ?? "line"} options={["line", "bar", "area"].map((x) => ({ value: x, label: x }))} />
      <label className="flex items-center gap-2 text-sm pt-5"><input type="checkbox" name="inCheckin" defaultChecked={m?.inCheckin ?? true} />Ask in nightly check-in</label>
      <div className="sm:col-span-2"><TextArea label="Description" name="description" rows={2} defaultValue={m?.description ?? ""} /></div>
    </div>
  );
}

export function MetricsTab({ metrics, today }: { metrics: MetricRow[]; today: string }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center"><p className="text-sm text-ink-3">Custom metrics appear in the check-in, the correlation explorer, experiments and benchmarks. Values outside min/max are rejected.</p>
        <ModalForm label={<><Plus size={12} />Metric</>} variant="primary" title="New custom metric" action={upsertMetricAction} wide><MetricFields /></ModalForm></div>
      {metrics.length === 0 ? <p className="text-sm text-ink-3">No custom metrics.</p> : (
        <table className="w-full text-sm">
          <thead><tr className="micro text-left border-b border-line">{["Metric", "Category", "Type", "Range", "Target", "Obs.", ""].map((h) => <th key={h} className="px-2 py-2 font-normal">{h}</th>)}</tr></thead>
          <tbody>{metrics.map((m) => (
            <tr key={m.id} className={cn("border-b border-line/50", m.archived && "opacity-50")}>
              <td className="px-2 py-1.5">{m.name} {m.unit && <span className="micro">{m.unit}</span>}<div className="micro">metric.{m.key}</div></td>
              <td className="px-2">{m.category}</td><td className="px-2">{m.inputType}</td>
              <td className="px-2 font-mono text-xs">{m.min ?? "−∞"} – {m.max ?? "∞"}</td><td className="px-2 font-mono">{m.target ?? "—"}</td>
              <td className="px-2 font-mono">{m.count}{m.last && <div className="micro">{fmtDate(m.last)}</div>}</td>
              <td className="px-2 text-right whitespace-nowrap">
                <ModalForm label="Record" title={`Record — ${m.name}`} action={recordMetricAction}>
                  <input type="hidden" name="metricId" value={m.id} />
                  <div className="grid grid-cols-2 gap-3"><TextInput label="Date" name="date" type="date" defaultValue={today} required /><TextInput label={`Value${m.unit ? ` (${m.unit})` : ""}`} name="value" type="number" step="any" min={m.min ?? undefined} max={m.max ?? undefined} required /></div>
                </ModalForm>
                <ModalForm label="Edit" variant="ghost" title={`Edit — ${m.name}`} action={upsertMetricAction} wide><MetricFields m={m} /></ModalForm>
                <ActionButton variant="ghost" run={() => archiveMetricAction(m.id, !m.archived)} title={m.archived ? "Restore" : "Archive"}>{m.archived ? <RotateCcw size={12} /> : <Archive size={12} />}</ActionButton>
              </td>
            </tr>))}</tbody>
        </table>
      )}
    </div>
  );
}

/* ── Data ────────────────────────────────────────────────────────────── */
export function DataTab({ mode, paths, backups, counts }: { mode: "personal" | "demo"; paths: { data: string; db: string; backups: string }; backups: { name: string; size: number; mtime: string }[]; counts: Record<string, number> }) {
  const [del, setDel] = useState("");
  const [reset, setReset] = useState("");
  const [encPw, setEncPw] = useState("");
  const { exec, pending } = useAction();
  const router = useRouter();
  return (
    <div>
      <Row label="Active profile" hint="Demo data lives in a separate database file and is never mixed with personal records.">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone={mode === "demo" ? "warn" : "pos"}>{mode === "demo" ? "Demonstration" : "Personal"}</Tag>
          <form action={setModeAction}><input type="hidden" name="mode" value={mode === "demo" ? "personal" : "demo"} /><Button size="sm" type="submit">{mode === "demo" ? "Switch to personal" : "Open demo profile"}</Button></form>
          {mode === "demo" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => exec(async () => { const r = await regenerateDemoAction(); return { ...r, message: "Demo profile regenerated." }; }, { onOk: () => router.refresh() })}>Regenerate demo data</Button>}
        </div>
      </Row>
      <Row label="Storage location" hint="Everything is stored locally in SQLite. Set LIFEOS_DATA_DIR to move it.">
        <div className="font-mono text-xs space-y-1 break-all"><div><span className="text-ink-3">Database </span>{paths.db}</div><div><span className="text-ink-3">Backups&nbsp; </span>{paths.backups}</div></div>
        <div className="micro mt-2">{Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(" · ")}</div>
      </Row>
      <Row label="Export" hint="Complete JSON export of this profile (excludes password hash and API key), or CSV tables.">
        <div className="flex flex-wrap gap-2">
          {[["/api/export?format=json", "JSON (everything)"], ["/api/export?format=csv&table=daily", "Daily CSV"], ["/api/export?format=csv&table=transactions", "Transactions CSV"], ["/api/export?format=csv&table=habits", "Habits CSV"]].map(([h, l]) => <a key={h} href={h} className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[.12em] px-2.5 py-1.5 border border-line hover:bg-bg-3"><Download size={11} />{l}</a>)}
        </div>
      </Row>
      <Row label="Backups" hint="Consistent snapshots made with SQLite's online backup API. Restoring always saves a safety copy of the current database first.">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2 items-end">
            <ActionButton run={createBackupAction}>Create backup now</ActionButton>
            <form method="post" action="/api/backup" className="flex items-end gap-2">
              <input type="password" name="password" value={encPw} onChange={(e) => setEncPw(e.target.value)} placeholder="optional password" className="input py-1 text-xs w-44" autoComplete="new-password" aria-label="Backup encryption password" />
              <Button size="sm" type="submit"><Download size={11} />{encPw ? "Download encrypted" : "Download backup"}</Button>
            </form>
          </div>
          <p className="text-[11px] text-ink-3">With a password, the download is encrypted with AES-256-GCM (key derived with scrypt). Without the password it cannot be restored — there is no recovery.</p>
          {backups.length > 0 && (
            <ul className="text-xs divide-y divide-line/60 max-h-56 overflow-y-auto scroll-thin border border-line">
              {backups.map((b) => <li key={b.name} className="flex items-center gap-2 px-2 py-1.5"><span className="font-mono flex-1 truncate">{b.name}</span><span className="text-ink-3">{(b.size / 1024).toFixed(0)} KB</span><ActionButton variant="outline" run={() => restoreBackupAction(b.name)} confirm="Restore this?">Restore</ActionButton></li>)}
            </ul>
          )}
        </div>
      </Row>
      <Row label="Restore from file" hint="Accepts a .db backup, an encrypted .lifeos file, or a LIFE//OS JSON export. Files are validated (header, integrity check, schema) before anything is replaced.">
        <ActionForm action={uploadRestoreAction} submitLabel="Validate & restore" reset>
          <input type="file" name="file" required accept=".db,.lifeos,.json" className="input w-full" />
          <input type="password" name="password" placeholder="password (encrypted backups only)" className="input w-64" autoComplete="off" />
        </ActionForm>
      </Row>
      <Row label="Delete records" hint="Removes all daily entries, transactions, habit records, progress and events from the active profile. Habits, goals, accounts and settings are kept. A backup is made first.">
        <div className="flex items-center gap-2"><input className="input w-36" value={del} onChange={(e) => setDel(e.target.value)} placeholder="type DELETE" aria-label="Type DELETE to confirm" /><Button variant="danger" size="sm" disabled={del !== "DELETE" || pending} onClick={() => exec(() => deletePersonalRecordsAction(del), { onOk: () => setDel("") })}>Delete records permanently</Button></div>
      </Row>
      <Row label="Factory reset" hint="Deletes the entire database for the active profile (after making a backup) and restarts onboarding.">
        <div className="flex items-center gap-2"><input className="input w-36" value={reset} onChange={(e) => setReset(e.target.value)} placeholder="type RESET" aria-label="Type RESET to confirm" /><Button variant="danger" size="sm" disabled={reset !== "RESET" || pending} onClick={() => exec(async () => { const r = await factoryResetAction(reset); return r ?? { ok: true }; })}>Reset everything</Button></div>
      </Row>
    </div>
  );
}

/* ── Privacy & AI ────────────────────────────────────────────────────── */
export function PrivacyTab({ ai, lockOn, hasKey }: { ai: Settings["privacy"]["ai"]; lockOn: boolean; hasKey: boolean }) {
  const a = useSection(ai);
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState("");
  const [key, setKey] = useState("");
  const [question, setQuestion] = useState("What patterns stand out in my sleep and energy over the last 30 days?");
  const [preview, setPreview] = useState<any>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { exec, pending } = useAction();
  const ask = async (consent: boolean) => {
    setBusy(true); if (!consent) setAnswer(null);
    try {
      const r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, preview: !consent, consent }) });
      const j = await r.json();
      if (j.error) toast(j.error, "alert");
      else if (j.preview) setPreview(j);
      else { setAnswer(j.interpretation); setPreview(null); }
    } catch { toast("Request failed.", "alert"); } finally { setBusy(false); }
  };
  return (
    <div>
      <div className="panel p-3 text-sm text-ink-2 mb-3 space-y-1">
        <p><b className="text-ink">Local-first.</b> All records stay in the SQLite file on this computer. LIFE//OS sends no telemetry and loads no remote fonts or scripts. The server listens on 127.0.0.1 only.</p>
        <p><b className="text-ink">Do not publish this application publicly</b> or expose its port to a network without explicit authorization — it is designed for a single local user.</p>
      </div>
      <h3 className="label mb-1">Access protection</h3>
      <Row label="Password lock" hint="Requires a password before the interface opens. The password is hashed with scrypt. Important: this protects the app screen only — it does NOT encrypt the database file. For encrypted copies use password-protected backups.">
        <div className="space-y-2">
          <Tag tone={lockOn ? "pos" : "muted"}>{lockOn ? "Enabled" : "Disabled"}</Tag>
          <div className="flex flex-wrap gap-2 items-center">
            <input type="password" className="input w-44" placeholder={lockOn ? "new password" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" aria-label="Password" />
            <input type="password" className="input w-44" placeholder="confirm" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" aria-label="Confirm password" />
            <Button size="sm" variant="primary" disabled={pw.length < 6 || pw !== pw2 || pending} onClick={() => exec(() => setPasswordAction(pw), { onOk: () => { setPw(""); setPw2(""); } })}>{lockOn ? "Change password" : "Enable lock"}</Button>
          </div>
          {pw && pw.length < 6 && <p className="text-xs text-warn">At least 6 characters.</p>}
          {pw2 && pw !== pw2 && <p className="text-xs text-warn">Passwords don't match.</p>}
          {lockOn && <div className="flex gap-2"><ActionButton variant="danger" run={() => setPasswordAction(null)} confirm="Remove lock?">Remove lock</ActionButton><form action={lockAction}><Button size="sm" type="submit"><Lock size={11} />Lock now</Button></form></div>}
        </div>
      </Row>
      <h3 className="label mt-6 mb-1">Optional AI interpretation</h3>
      <Row label="Provider" hint="Disabled by default. Ollama runs locally; an OpenAI-compatible endpoint may be remote. AI responses are labelled as interpretations and can never modify records.">
        <Segmented value={a.v.provider} onChange={(v) => a.up("provider", v)} options={[{ value: "disabled", label: "Disabled" }, { value: "ollama", label: "Ollama (local)" }, { value: "openai_compatible", label: "OpenAI-compatible" }]} size="sm" />
      </Row>
      {a.v.provider !== "disabled" && (
        <>
          <Row label="Endpoint"><input className="input w-full max-w-md font-mono text-xs" value={a.v.endpoint} onChange={(e) => a.up("endpoint", e.target.value)} /></Row>
          <Row label="Model"><input className="input w-64 font-mono text-xs" value={a.v.model} onChange={(e) => a.up("model", e.target.value)} /></Row>
          <Row label="Include journal text" hint="Off by default. When on, reflection text is included in what is sent — you'll still see it in the preview first."><Toggle checked={a.v.allowJournal} onChange={(v) => a.up("allowJournal", v)} label="Allow journal entries" /></Row>
          {a.v.provider === "openai_compatible" && (
            <Row label="API key" hint="Stored in the local database and used only by the local server. Never sent to the browser.">
              <div className="flex gap-2 items-center"><Tag tone={hasKey ? "pos" : "muted"}>{hasKey ? "Stored" : "Not set"}</Tag><input type="password" className="input w-64" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-…" autoComplete="off" aria-label="API key" /><Button size="sm" disabled={!key || pending} onClick={() => exec(() => saveAiKeyAction(key), { onOk: () => setKey("") })}>Save key</Button>{hasKey && <ActionButton variant="ghost" run={() => saveAiKeyAction(null)}>Remove</ActionButton>}</div>
            </Row>
          )}
        </>
      )}
      <SaveBar dirty={a.dirty} pending={pending} onReset={a.reset} onSave={() => exec(() => saveSettingsAction({ privacy: { ai: a.v } }))} />
      {ai.provider !== "disabled" && (
        <div className="panel p-4 mt-4 space-y-3">
          <div className="label">Ask for an interpretation</div>
          <TextArea label="Question" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} />
          <Button disabled={busy} onClick={() => ask(false)}><Eye size={12} />Preview exactly what will be sent</Button>
          <Modal open={!!preview} onClose={() => setPreview(null)} title="Review before sending" wide>
            {preview && (
              <div className="space-y-3 text-sm">
                <p>The following will be sent to <b className="font-mono">{preview.endpoint}</b> (model <span className="font-mono">{preview.model}</span>). Nothing has been sent yet.</p>
                <pre className="bg-bg border border-line p-3 text-[11px] max-h-80 overflow-auto scroll-thin whitespace-pre-wrap">{`SYSTEM: ${preview.system}\n\nQUESTION: ${preview.question}\n\nDATA:\n${JSON.stringify(preview.payload, null, 2)}`}</pre>
                <div className="flex gap-2"><Button variant="primary" disabled={busy} onClick={() => ask(true)}><Send size={12} />{busy ? "Sending…" : "I consent — send this"}</Button><Button variant="ghost" onClick={() => setPreview(null)}>Cancel</Button></div>
              </div>
            )}
          </Modal>
          {answer != null && <div className="border border-info/40 p-3"><div className="flex items-center gap-2 mb-1"><Tag tone="info">AI interpretation</Tag><span className="micro">not a recorded fact · verify against your data</span></div><p className="text-sm whitespace-pre-wrap">{answer || "(empty response)"}</p></div>}
        </div>
      )}
    </div>
  );
}
