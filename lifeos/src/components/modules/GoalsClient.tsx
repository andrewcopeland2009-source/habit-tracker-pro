"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { Plus, Pencil, Trash2, Check, Flag } from "lucide-react";
import { TextInput, SelectInput, TextArea, Modal, Button, Tag } from "@/components/ui";
import { ActionForm, ActionButton, ModalForm, useAction } from "@/components/ui/actions";
import { upsertGoalAction, setGoalStatusAction, deleteGoalAction, addGoalProgressAction, deleteGoalProgressAction, addMilestoneAction, toggleMilestoneAction, setNextActionAction, deleteMilestoneAction } from "@/app/actions/goals";
import { fmtDate, cn } from "@/lib/format";
import { diffDays } from "@/lib/dates";

export interface GoalView {
  id: number; name: string; description: string | null; category: string; startDate: string; deadline: string | null; baseline: number | null; target: number | null; unit: string | null;
  measurement: string; sourceRef: string | null; priority: string; status: string; parentId: number | null; notes: string | null;
  milestones: { id: number; title: string; dueDate: string | null; completedAt: string | null; isNextAction: boolean; dependsOn: number | null }[];
  progress: { id: number; date: string; value: number; note: string | null }[];
}

const CATS = ["health", "recovery", "fitness", "finance", "business", "productivity", "learning", "social", "mind", "habits", "environment", "personal"];

export function GoalFields({ g, goals, habits, today }: { g?: GoalView; goals: { id: number; name: string }[]; habits: { id: number; name: string }[]; today: string }) {
  const [meas, setMeas] = useState(g?.measurement ?? "manual");
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {g && <input type="hidden" name="id" value={g.id} />}
      <div className="sm:col-span-2"><TextInput label="Name" name="name" required defaultValue={g?.name} /></div>
      <SelectInput label="Category" name="category" defaultValue={g?.category ?? "personal"} options={CATS.map((c) => ({ value: c, label: c }))} />
      <SelectInput label="Priority" name="priority" defaultValue={g?.priority ?? "medium"} options={["low", "medium", "high"].map((v) => ({ value: v, label: v }))} />
      <TextInput label="Start date" name="startDate" type="date" required defaultValue={g?.startDate ?? today} />
      <TextInput label="Deadline" name="deadline" type="date" defaultValue={g?.deadline ?? ""} />
      <SelectInput label="How progress is measured" name="measurement" value={meas} onChange={(e) => setMeas(e.target.value)} options={[
        { value: "manual", label: "Manual progress entries" }, { value: "savings_total", label: "Savings contributions (auto)" }, { value: "habit_done", label: "Habit completions (auto)" }, { value: "account", label: "Account balance (auto)" }]} />
      {meas === "habit_done" && <SelectInput label="Habit" name="sourceRef" defaultValue={g?.sourceRef ?? ""} options={habits.map((h) => ({ value: String(h.id), label: h.name }))} />}
      {meas === "account" && <TextInput label="Account ID" name="sourceRef" defaultValue={g?.sourceRef ?? ""} hint="From Financial Intelligence → Accounts" />}
      {meas !== "habit_done" && meas !== "account" && <div />}
      <TextInput label="Baseline" name="baseline" type="number" step="any" defaultValue={g?.baseline ?? ""} />
      <div className="grid grid-cols-2 gap-2"><TextInput label="Target" name="target" type="number" step="any" defaultValue={g?.target ?? ""} /><TextInput label="Unit" name="unit" defaultValue={g?.unit ?? ""} /></div>
      <SelectInput label="Status" name="status" defaultValue={g?.status ?? "active"} options={["planned", "active", "paused", "completed", "archived", "revised"].map((v) => ({ value: v, label: v }))} />
      <SelectInput label="Depends on / part of" name="parentId" defaultValue={g?.parentId ?? ""} options={[{ value: "", label: "—" }, ...goals.filter((x) => x.id !== g?.id).map((x) => ({ value: String(x.id), label: x.name }))]} />
      <div className="sm:col-span-2"><TextArea label="Description" name="description" rows={2} defaultValue={g?.description ?? ""} /></div>
      <div className="sm:col-span-2"><TextArea label="Notes" name="notes" rows={2} defaultValue={g?.notes ?? ""} /></div>
      {g && <p className="sm:col-span-2 text-xs text-ink-3">Changing the target or deadline keeps all progress history and logs the revision on your timeline.</p>}
    </div>
  );
}

export function GoalEditor({ g, goals, habits, today, autoOpen }: { g?: GoalView; goals: { id: number; name: string }[]; habits: { id: number; name: string }[]; today: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(!!autoOpen);
  return (
    <>
      <Button size="sm" variant={g ? "ghost" : "primary"} onClick={() => setOpen(true)} aria-label={g ? `Edit ${g.name}` : "New goal"}>{g ? <Pencil size={12} /> : <><Plus size={12} />Goal</>}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={g ? `Edit goal — ${g.name}` : "New goal"} wide>
        <ActionForm action={upsertGoalAction} onDone={() => setOpen(false)}><GoalFields g={g} goals={goals} habits={habits} today={today} /></ActionForm>
      </Modal>
    </>
  );
}

export function GoalActions({ g }: { g: GoalView }) {
  const { exec, pending } = useAction();
  return (
    <div className="flex items-center gap-1">
      <select aria-label="Goal status" className="input py-1 text-xs" value={g.status} disabled={pending} onChange={(e) => exec(() => setGoalStatusAction(g.id, e.target.value as any))}>
        {["planned", "active", "paused", "completed", "archived", "revised"].map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <ActionButton variant="danger" run={() => deleteGoalAction(g.id)} confirm="Delete goal?"><Trash2 size={12} /></ActionButton>
    </div>
  );
}

export function ProgressLog({ g, today }: { g: GoalView; today: string }) {
  return (
    <div className="space-y-2">
      {g.measurement === "manual" ? (
        <ModalForm label={<><Plus size={12} />Progress</>} title={`Record progress — ${g.name}`} action={addGoalProgressAction}>
          <input type="hidden" name="goalId" value={g.id} />
          <div className="grid grid-cols-2 gap-3"><TextInput label="Date" name="date" type="date" defaultValue={today} required /><TextInput label={`Value${g.unit ? ` (${g.unit})` : ""}`} name="value" type="number" step="any" required hint="Current total, not the increment." /></div>
          <TextInput label="Note" name="note" />
        </ModalForm>
      ) : <p className="text-xs text-ink-3">Progress is calculated automatically from {g.measurement === "savings_total" ? "savings contributions" : g.measurement === "habit_done" ? "habit completions" : "account balances"}.</p>}
      {g.progress.length > 0 && (
        <ul className="text-xs max-h-32 overflow-y-auto scroll-thin">
          {[...g.progress].reverse().map((p) => <li key={p.id} className="flex items-center gap-2 py-0.5"><span className="font-mono text-ink-3 w-20">{fmtDate(p.date)}</span><span className="font-mono num">{p.value}{g.unit ? ` ${g.unit}` : ""}</span><span className="text-ink-3 flex-1 truncate">{p.note}</span><ActionButton variant="ghost" run={() => deleteGoalProgressAction(p.id)} confirm="Delete?"><Trash2 size={10} /></ActionButton></li>)}
        </ul>
      )}
    </div>
  );
}

export function Milestones({ g, today }: { g: GoalView; today: string }) {
  const titles = new Map(g.milestones.map((m) => [m.id, m.title]));
  return (
    <div className="space-y-1">
      {g.milestones.map((m) => {
        const blocked = m.dependsOn != null && !g.milestones.find((x) => x.id === m.dependsOn)?.completedAt;
        return (
          <div key={m.id} className="flex items-center gap-2 text-sm">
            <ActionButton variant="ghost" run={() => toggleMilestoneAction(m.id)} title="Toggle complete"><span className={cn("w-3.5 h-3.5 border flex items-center justify-center", m.completedAt ? "bg-pos/20 border-pos" : "border-line-2")}>{m.completedAt && <Check size={10} className="text-pos" />}</span></ActionButton>
            <span className={cn("flex-1", m.completedAt && "line-through text-ink-3")}>{m.title}{m.dependsOn && <span className="micro ml-2">after “{titles.get(m.dependsOn)}”</span>}</span>
            {m.isNextAction && !m.completedAt && <Tag tone="accent">next action</Tag>}
            {blocked && !m.completedAt && <Tag tone="muted">waiting</Tag>}
            {m.dueDate && !m.completedAt && <Tag tone={m.dueDate < today ? "warn" : "muted"}>{fmtDate(m.dueDate)}</Tag>}
            {!m.completedAt && <ActionButton variant="ghost" run={() => setNextActionAction(m.id)} title="Mark as next action"><Flag size={11} /></ActionButton>}
            <ActionButton variant="ghost" run={() => deleteMilestoneAction(m.id)} confirm="Delete?"><Trash2 size={11} /></ActionButton>
          </div>
        );
      })}
      <ModalForm label={<><Plus size={12} />Milestone</>} title={`Milestone — ${g.name}`} action={addMilestoneAction}>
        <input type="hidden" name="goalId" value={g.id} />
        <TextInput label="Title" name="title" required />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Due date" name="dueDate" type="date" />
          <SelectInput label="Depends on" name="dependsOn" options={[{ value: "", label: "—" }, ...g.milestones.map((m) => ({ value: String(m.id), label: m.title }))]} />
        </div>
      </ModalForm>
    </div>
  );
}

/** Dependency map: goals as nodes grouped by category, parent links drawn as animated paths. */
export function DependencyMap({ goals, progress }: { goals: GoalView[]; progress: Record<number, number | null> }) {
  const cats = [...new Set(goals.map((g) => g.category))];
  const W = 900, rowH = 64, H = Math.max(160, Math.ceil(goals.length / cats.length + 1) * rowH + 40);
  const pos = new Map<number, { x: number; y: number }>();
  cats.forEach((c, ci) => goals.filter((g) => g.category === c).forEach((g, i) => pos.set(g.id, { x: 70 + (ci * (W - 140)) / Math.max(1, cats.length - 1 || 1), y: 50 + i * rowH })));
  if (cats.length === 1) goals.forEach((g, i) => pos.set(g.id, { x: 120 + (i % 5) * 170, y: 50 + Math.floor(i / 5) * rowH }));
  const links = goals.filter((g) => g.parentId && pos.has(g.parentId));
  return (
    <div className="overflow-x-auto scroll-thin">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[640px]" style={{ height: H }} role="img" aria-label="Goal dependency map">
        {cats.length > 1 && cats.map((c, ci) => <text key={c} x={70 + (ci * (W - 140)) / Math.max(1, cats.length - 1)} y={18} textAnchor="middle" className="fill-ink-3 font-mono uppercase" fontSize={9} letterSpacing=".14em">{c}</text>)}
        {links.map((g, i) => { const a = pos.get(g.parentId!)!, b = pos.get(g.id)!; const mx = (a.x + b.x) / 2; return (
          <motion.path key={g.id} d={`M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`} fill="none" stroke="#D9FF43" strokeOpacity={0.5} strokeDasharray="4 4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, delay: 0.2 + i * 0.1 }} />); })}
        {goals.map((g, i) => { const p = pos.get(g.id)!; const pr = progress[g.id]; const r = 16; const C = 2 * Math.PI * r; return (
          <motion.g key={g.id} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }} style={{ transformOrigin: `${p.x}px ${p.y}px` }}>
            <a href={`#goal-${g.id}`}>
              <circle cx={p.x} cy={p.y} r={r} fill="#0D0F12" stroke="#22262D" />
              {pr != null && <circle cx={p.x} cy={p.y} r={r} fill="none" stroke={g.status === "completed" ? "#47D993" : "#D9FF43"} strokeWidth={2} strokeDasharray={`${pr * C} ${C}`} transform={`rotate(-90 ${p.x} ${p.y})`} />}
              <text x={p.x} y={p.y + 3} textAnchor="middle" className="fill-ink font-mono" fontSize={8}>{pr == null ? "—" : `${Math.round(pr * 100)}%`}</text>
              <text x={p.x} y={p.y + r + 12} textAnchor="middle" className="fill-ink-2" fontSize={10}>{g.name.length > 24 ? g.name.slice(0, 23) + "…" : g.name}</text>
            </a>
          </motion.g>); })}
      </svg>
      <p className="micro mt-1">RING = PROGRESS · DASHED LINK = DEPENDS ON / PART OF · CLICK A NODE TO JUMP TO IT</p>
    </div>
  );
}

/** Timeline: start → deadline bars, milestones as ticks, today marker, forecast as a ghost extension. */
export function GoalTimeline({ goals, today, forecasts }: { goals: GoalView[]; today: string; forecasts: Record<number, string | null> }) {
  const dated = goals.filter((g) => g.status !== "archived");
  if (!dated.length) return null;
  const ends = dated.map((g) => [g.deadline, forecasts[g.id], today].filter(Boolean).sort().pop()!);
  const lo = dated.map((g) => g.startDate).sort()[0], hi = [...ends].sort().pop()!;
  const span = Math.max(1, diffDays(hi, lo));
  const x = (d: string) => `${(diffDays(d, lo) / span) * 100}%`;
  return (
    <div className="space-y-2 relative">
      <div className="absolute top-0 bottom-0 w-px bg-accent/60 z-10" style={{ left: `calc(180px + (100% - 180px) * ${diffDays(today, lo) / span})` }} title="Today" />
      {dated.map((g) => (
        <div key={g.id} className="grid grid-cols-[180px_1fr] items-center gap-0 text-xs">
          <span className="truncate pr-2 text-ink-2">{g.name}</span>
          <div className="relative h-5 bg-bg border border-line/60">
            <motion.div className="absolute inset-y-1 bg-info/30 border border-info/50" style={{ left: x(g.startDate) }} initial={{ width: 0 }} animate={{ width: `calc(${x(g.deadline ?? today)} - ${x(g.startDate)})` }} transition={{ duration: 0.8 }} />
            {forecasts[g.id] && g.deadline && forecasts[g.id]! > g.deadline && <div className="absolute inset-y-1.5 border border-dashed border-warn/60" style={{ left: x(g.deadline), width: `calc(${x(forecasts[g.id]!)} - ${x(g.deadline)})` }} title={`Projected ${forecasts[g.id]}`} />}
            {g.milestones.filter((m) => m.dueDate || m.completedAt).map((m) => <div key={m.id} className={cn("absolute top-0 bottom-0 w-[3px]", m.completedAt ? "bg-pos" : "bg-ink-3")} style={{ left: x((m.completedAt ?? m.dueDate)!) }} title={m.title} />)}
          </div>
        </div>
      ))}
      <div className="grid grid-cols-[180px_1fr] micro"><span /><div className="flex justify-between"><span>{fmtDate(lo)}</span><span>{fmtDate(hi)}</span></div></div>
      <p className="micro">BAR = START → DEADLINE · TICKS = MILESTONES · DASHED = PROJECTED OVERRUN · LINE = TODAY</p>
    </div>
  );
}
