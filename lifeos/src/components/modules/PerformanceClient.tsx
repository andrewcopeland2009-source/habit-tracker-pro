"use client";
import { useState } from "react";
import { Plus, Trash2, Pencil, Copy } from "lucide-react";
import { TextInput, SelectInput, TextArea, Modal, Button, Tag } from "@/components/ui";
import { ActionButton, ModalForm, useAction } from "@/components/ui/actions";
import { saveSessionAction, deleteSessionAction, upsertExerciseAction, archiveExerciseAction } from "@/app/actions/misc";
import { fmtDate } from "@/lib/format";

export interface Lib { id: number; name: string; category: string | null; unit: string; archived: boolean }
export interface SetRow { exerciseId: number; reps: number | null; resistance: number | null; durationSec: number | null; restSec: number | null }
export interface Session { id: number; date: string; title: string | null; durationMin: number | null; exertion: number | null; recoveryFeedback: string | null; notes: string | null; milestone: string | null; sets: SetRow[] }

const n = (v: string) => (v.trim() === "" ? null : Number(v));

export function SessionEditor({ lib, today, session, label, autoOpen }: { lib: Lib[]; today: string; session?: Session; label?: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(!!autoOpen);
  const blank = { date: today, title: "", durationMin: "", exertion: "", recoveryFeedback: "", notes: "", milestone: "" };
  const [f, setF] = useState(() => session ? { date: session.date, title: session.title ?? "", durationMin: session.durationMin?.toString() ?? "", exertion: session.exertion?.toString() ?? "", recoveryFeedback: session.recoveryFeedback ?? "", notes: session.notes ?? "", milestone: session.milestone ?? "" } : blank);
  const [sets, setSets] = useState<Record<keyof SetRow, string>[]>(() => (session?.sets ?? []).map((s) => ({ exerciseId: String(s.exerciseId), reps: s.reps?.toString() ?? "", resistance: s.resistance?.toString() ?? "", durationSec: s.durationSec?.toString() ?? "", restSec: s.restSec?.toString() ?? "" })));
  const { exec, pending, error } = useAction();
  const active = lib.filter((l) => !l.archived);
  const addSet = () => setSets((xs) => [...xs, xs.length ? { ...xs[xs.length - 1] } : { exerciseId: String(active[0]?.id ?? ""), reps: "", resistance: "", durationSec: "", restSec: "" }]);
  const save = () => exec(() => saveSessionAction({
    id: session?.id, date: f.date, title: f.title || null, durationMin: n(f.durationMin), exertion: n(f.exertion), recoveryFeedback: f.recoveryFeedback || null, notes: f.notes || null, milestone: f.milestone || null,
    sets: sets.filter((s) => s.exerciseId).map((s) => ({ exerciseId: Number(s.exerciseId), reps: n(s.reps), resistance: n(s.resistance), durationSec: n(s.durationSec), restSec: n(s.restSec) })),
  }), { onOk: () => { setOpen(false); if (!session) { setF(blank); setSets([]); } } });
  const upd = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <>
      <Button size="sm" variant={session ? "ghost" : "primary"} onClick={() => setOpen(true)} aria-label={session ? "Edit session" : undefined}>{session ? <Pencil size={12} /> : <><Plus size={12} />{label ?? "Session"}</>}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={session ? "Edit session" : "Log exercise session"} wide>
        <div className="space-y-3">
          <div className="grid sm:grid-cols-4 gap-3">
            <TextInput label="Date" type="date" value={f.date} onChange={upd("date")} required />
            <TextInput label="Title" value={f.title} onChange={upd("title")} placeholder="Upper body, run…" />
            <TextInput label="Duration (min)" type="number" min={0} value={f.durationMin} onChange={upd("durationMin")} />
            <TextInput label="Exertion (RPE 1–10)" type="number" min={1} max={10} value={f.exertion} onChange={upd("exertion")} />
          </div>
          <div>
            <div className="label mb-1">Sets</div>
            {active.length === 0 ? <p className="text-xs text-ink-3">Add exercises to your library first.</p> : (
              <div className="space-y-1">
                <div className="hidden sm:grid grid-cols-[1fr_70px_80px_80px_70px_28px] gap-1 micro"><span>Exercise</span><span>Reps</span><span>Resistance</span><span>Time (s)</span><span>Rest (s)</span><span /></div>
                {sets.map((s, i) => (
                  <div key={i} className="grid grid-cols-2 sm:grid-cols-[1fr_70px_80px_80px_70px_28px] gap-1">
                    <select aria-label="Exercise" className="input py-1 text-xs col-span-2 sm:col-span-1" value={s.exerciseId} onChange={(e) => setSets((xs) => xs.map((x, j) => (j === i ? { ...x, exerciseId: e.target.value } : x)))}>{active.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                    {(["reps", "resistance", "durationSec", "restSec"] as const).map((k) => <input key={k} aria-label={k} className="input py-1 text-xs" type="number" step="any" min={0} value={s[k]} placeholder={k === "resistance" ? lib.find((l) => String(l.id) === s.exerciseId)?.unit : ""} onChange={(e) => setSets((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />)}
                    <button type="button" aria-label="Remove set" className="text-ink-3 hover:text-alert" onClick={() => setSets((xs) => xs.filter((_, j) => j !== i))}><Trash2 size={12} /></button>
                  </div>
                ))}
                <Button size="sm" variant="ghost" onClick={addSet}><Copy size={11} />{sets.length ? "Add set (copy last)" : "Add set"}</Button>
              </div>
            )}
          </div>
          <TextInput label="How did recovery feel afterwards?" value={f.recoveryFeedback} onChange={upd("recoveryFeedback")} />
          <TextInput label="Personal milestone (optional)" value={f.milestone} onChange={upd("milestone")} placeholder="First 5 km run, first pull-up…" />
          <TextArea label="Notes" rows={2} value={f.notes} onChange={upd("notes")} />
          {error && <p role="alert" className="text-xs text-alert">{error}</p>}
          <Button variant="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save session"}</Button>
        </div>
      </Modal>
    </>
  );
}

export function SessionList({ sessions, lib, today }: { sessions: Session[]; lib: Lib[]; today: string }) {
  const [n, setN] = useState(10);
  const name = new Map(lib.map((l) => [l.id, l]));
  return (
    <div className="space-y-2">
      {sessions.slice(0, n).map((s) => {
        const grouped = new Map<number, SetRow[]>();
        for (const st of s.sets) grouped.set(st.exerciseId, [...(grouped.get(st.exerciseId) ?? []), st]);
        return (
          <div key={s.id} className="border border-line p-3">
            <div className="flex items-center gap-2">
              <span className="micro">{fmtDate(s.date, "long")}</span><span className="text-sm flex-1">{s.title ?? "Session"}</span>
              {s.durationMin != null && <Tag>{s.durationMin} min</Tag>}{s.exertion != null && <Tag tone="info">RPE {s.exertion}</Tag>}{s.milestone && <Tag tone="accent">{s.milestone}</Tag>}
              <SessionEditor lib={lib} today={today} session={s} />
              <ActionButton variant="ghost" run={() => deleteSessionAction(s.id)} confirm="Delete?"><Trash2 size={12} /></ActionButton>
            </div>
            {grouped.size > 0 && <ul className="mt-1.5 text-xs text-ink-2 space-y-0.5">{[...grouped.entries()].map(([id, xs]) => <li key={id}><span className="text-ink">{name.get(id)?.name}</span> — {xs.map((x) => [x.reps != null && `${x.reps}`, x.resistance != null && `@${x.resistance}${name.get(id)?.unit ?? ""}`, x.durationSec != null && `${x.durationSec}s`].filter(Boolean).join(" ")).join(" · ")}</li>)}</ul>}
            {(s.recoveryFeedback || s.notes) && <p className="text-xs text-ink-3 mt-1">{[s.recoveryFeedback, s.notes].filter(Boolean).join(" — ")}</p>}
          </div>
        );
      })}
      {sessions.length > n && <Button size="sm" variant="ghost" onClick={() => setN(n + 20)}>Show more</Button>}
    </div>
  );
}

export function Library({ lib, units = "metric" }: { lib: Lib[]; units?: "metric" | "imperial" }) {
  return (
    <div className="space-y-2">
      <ul className="divide-y divide-line/60 text-sm">
        {lib.map((l) => <li key={l.id} className="py-1.5 flex items-center gap-2"><span className={`flex-1 ${l.archived ? "text-ink-3 line-through" : ""}`}>{l.name}</span><span className="micro">{l.category} · {l.unit}</span><ActionButton variant="ghost" run={() => archiveExerciseAction(l.id, !l.archived)}>{l.archived ? "Restore" : "Archive"}</ActionButton></li>)}
      </ul>
      <ModalForm label={<><Plus size={12} />Exercise</>} title="Add exercise" action={upsertExerciseAction}>
        <TextInput label="Name" name="name" required />
        <div className="grid grid-cols-2 gap-3">
          <SelectInput label="Category" name="category" options={["strength", "cardio", "mobility", "sport", "other"].map((v) => ({ value: v, label: v }))} />
          <SelectInput label="Resistance unit" name="unit" defaultValue={units === "imperial" ? "lb" : "kg"} options={["kg", "lb", "bodyweight", "level", "km", "mi"].map((v) => ({ value: v, label: v }))} />
        </div>
      </ModalForm>
    </div>
  );
}
