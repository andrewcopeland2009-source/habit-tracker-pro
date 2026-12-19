"use client";
import { useState } from "react";
import { Plus, Pencil, Archive, Trash2, RotateCcw } from "lucide-react";
import { TextInput, SelectInput, TextArea, Modal, Button, Tag } from "@/components/ui";
import { ActionForm, ActionButton, useAction } from "@/components/ui/actions";
import { upsertHabitAction, archiveHabitAction, deleteHabitAction, recordHabitAction } from "@/app/actions/habits";
import type { Habit, HabitStatus } from "@/lib/types";
import { cn } from "@/lib/format";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function HabitFields({ h }: { h?: Habit }) {
  const [meas, setMeas] = useState<Habit["measurement"]>(h?.measurement ?? "boolean");
  const [freq, setFreq] = useState<Habit["schedule"]["frequency"]>(h?.schedule.frequency ?? "daily");
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {h && <input type="hidden" name="id" value={h.id} />}
      <TextInput label="Name" name="name" required defaultValue={h?.name} />
      <TextInput label="Category" name="category" defaultValue={h?.category ?? "habits"} />
      <SelectInput label="Measurement" name="measurement" value={meas} onChange={(e) => setMeas(e.target.value as Habit["measurement"])} options={[
        { value: "boolean", label: "Done / not done" }, { value: "quantity", label: "Quantity" }, { value: "duration", label: "Duration (minutes)" },
        { value: "frequency", label: "Count / frequency" }, { value: "rating", label: "Rating 1–10" }, { value: "select", label: "Choose an option" }]} />
      {(meas === "quantity" || meas === "duration" || meas === "frequency" || meas === "rating") && (
        <div className="grid grid-cols-2 gap-2"><TextInput label="Daily target" name="target" type="number" step="any" min="0" defaultValue={h?.target ?? ""} /><TextInput label="Unit" name="unit" defaultValue={h?.unit ?? (meas === "duration" ? "min" : "")} /></div>
      )}
      {meas === "select" && <TextInput label="Options" name="options" defaultValue={h?.options.join(", ")} hint="Comma-separated" />}
      <SelectInput label="Schedule" name="frequency" value={freq} onChange={(e) => setFreq(e.target.value as Habit["schedule"]["frequency"])} options={[{ value: "daily", label: "Every day" }, { value: "weekdays", label: "Specific weekdays" }, { value: "times_per_week", label: "N times per week" }]} />
      {freq === "weekdays" && (
        <fieldset className="sm:col-span-2"><legend className="label mb-1">Weekdays</legend>
          <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-1 text-sm border border-line px-2 py-1"><input type="checkbox" name="weekdays[]" value={i} defaultChecked={h?.schedule.weekdays.includes(i) ?? (i > 0 && i < 6)} />{d}</label>)}</div>
        </fieldset>
      )}
      {freq === "times_per_week" && <TextInput label="Times per week" name="timesPerWeek" type="number" min={1} max={7} defaultValue={h?.schedule.timesPerWeek ?? 3} />}
      <TextInput label="Reminder time (shown in app)" name="reminderTime" type="time" defaultValue={h?.reminderTime ?? ""} />
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="cessation" defaultChecked={h?.cessation} className="mt-1" /><span>This is a habit I'm reducing or quitting. <span className="text-ink-3">Progress is tracked as successful days and lower cravings over time — a setback never wipes out your progress.</span></span></label>
      <div className="sm:col-span-2"><TextArea label="Description" name="description" rows={2} defaultValue={h?.description ?? ""} /></div>
      {h && <p className="sm:col-span-2 text-xs text-ink-3">Schedule changes apply from today forward; past consistency keeps using the schedule that was in force at the time.</p>}
    </div>
  );
}

export function HabitEditor({ habit, autoOpen, label }: { habit?: Habit; autoOpen?: boolean; label?: string }) {
  const [open, setOpen] = useState(!!autoOpen);
  return (
    <>
      <Button size="sm" variant={habit ? "ghost" : "primary"} onClick={() => setOpen(true)} aria-label={habit ? `Edit ${habit.name}` : undefined}>{habit ? <Pencil size={12} /> : <><Plus size={12} />{label ?? "Habit"}</>}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={habit ? `Edit habit — ${habit.name}` : "New habit"} wide>
        <ActionForm action={upsertHabitAction} onDone={() => setOpen(false)}><HabitFields h={habit} /></ActionForm>
      </Modal>
    </>
  );
}

export function HabitAdmin({ h }: { h: Habit }) {
  return (
    <div className="flex items-center gap-1">
      <HabitEditor habit={h} />
      <ActionButton variant="ghost" run={() => archiveHabitAction(h.id, !h.archived)} title={h.archived ? "Restore" : "Archive (keeps history)"}>{h.archived ? <RotateCcw size={12} /> : <Archive size={12} />}</ActionButton>
      <ActionButton variant="danger" run={() => deleteHabitAction(h.id)} confirm="Delete + all records?"><Trash2 size={12} /></ActionButton>
    </div>
  );
}

const STATUS: { v: HabitStatus; label: string; cls: string }[] = [
  { v: "done", label: "Done", cls: "border-pos/60 bg-pos/15 text-pos" },
  { v: "partial", label: "Partial", cls: "border-info/60 bg-info/15 text-info" },
  { v: "missed", label: "Not today", cls: "border-line-2 bg-bg-3 text-ink-2" },
  { v: "na", label: "N/A", cls: "border-line bg-bg text-ink-3" },
];

/** Quick record for one date. Choosing the active status again clears the record (not recorded ≠ missed). */
export function QuickRecord({ h, date, current, value }: { h: Habit; date: string; current: HabitStatus | null; value: number | null }) {
  const { exec, pending } = useAction();
  const [v, setV] = useState(value == null ? "" : String(value));
  const send = (status: HabitStatus | null) => {
    const fd = new FormData();
    fd.set("habitId", String(h.id)); fd.set("date", date); fd.set("status", status ?? ""); fd.set("value", v);
    exec(() => recordHabitAction(fd), { quiet: true });
  };
  const numeric = h.measurement !== "boolean" && h.measurement !== "select";
  return (
    <div className={cn("flex flex-wrap items-center gap-1", pending && "opacity-60")} aria-busy={pending}>
      {numeric && <input aria-label={`${h.name} value`} className="input w-20 py-1 text-xs" type="number" step="any" value={v} onChange={(e) => setV(e.target.value)} placeholder={h.unit ?? "value"} />}
      {STATUS.map((s) => (
        <button key={s.v} type="button" disabled={pending} onClick={() => send(current === s.v ? null : s.v)} aria-pressed={current === s.v}
          className={cn("font-mono text-[10px] uppercase tracking-wider px-2 py-1 border transition-colors", current === s.v ? s.cls : "border-line text-ink-3 hover:text-ink hover:border-line-2")}>
          {h.cessation && s.v === "done" ? "Avoided" : h.cessation && s.v === "missed" ? "Setback" : s.label}
        </button>
      ))}
      {current && <Tag tone="muted">recorded</Tag>}
    </div>
  );
}
