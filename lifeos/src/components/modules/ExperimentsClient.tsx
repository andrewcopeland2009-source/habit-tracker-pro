"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { TextInput, SelectInput, TextArea, Modal, Button } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/ui/actions";
import { upsertExperimentAction, deleteExperimentAction } from "@/app/actions/misc";

export interface ExperimentRow { id: number; name: string; hypothesis: string; startDate: string; endDate: string; baselineDays: number; variables: string[]; targetBehavior: string; notes: string | null; results: string | null; limitations: string | null; status: string }

export function ExperimentEditor({ e, variables, today, autoOpen }: { e?: ExperimentRow; variables: { key: string; label: string }[]; today: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(!!autoOpen);
  return (
    <>
      <Button size="sm" variant={e ? "ghost" : "primary"} onClick={() => setOpen(true)} aria-label={e ? "Edit experiment" : undefined}>{e ? <Pencil size={12} /> : <><Plus size={12} />Experiment</>}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={e ? `Edit — ${e.name}` : "New personal experiment"} wide>
        <ActionForm action={upsertExperimentAction} onDone={() => setOpen(false)}>
          {e && <input type="hidden" name="id" value={e.id} />}
          <p className="text-xs text-ink-3">Only low-risk routine changes (bedtime routines, phone placement, task lists, study timing…). Experiments involving restricted eating, sleep deprivation, substances or extreme exercise are not supported.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <TextInput label="Name" name="name" required defaultValue={e?.name} />
            <SelectInput label="Status" name="status" defaultValue={e?.status ?? "active"} options={["planned", "active", "completed", "abandoned"].map((v) => ({ value: v, label: v }))} />
            <div className="sm:col-span-2"><TextArea label="Hypothesis" name="hypothesis" rows={2} required defaultValue={e?.hypothesis} placeholder="If I keep my phone outside the bedroom, I will fall asleep earlier." /></div>
            <div className="sm:col-span-2"><TextInput label="What you'll do differently" name="targetBehavior" required defaultValue={e?.targetBehavior} /></div>
            <TextInput label="Start" name="startDate" type="date" required defaultValue={e?.startDate ?? today} />
            <TextInput label="End" name="endDate" type="date" required defaultValue={e?.endDate} />
            <TextInput label="Baseline days before start" name="baselineDays" type="number" min={3} max={90} defaultValue={e?.baselineDays ?? 14} />
          </div>
          <fieldset><legend className="label mb-1">Variables to observe</legend>
            <div className="grid sm:grid-cols-2 gap-1 max-h-48 overflow-y-auto scroll-thin border border-line p-2">{variables.map((v) => <label key={v.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="variables[]" value={v.key} defaultChecked={e?.variables.includes(v.key)} />{v.label}</label>)}</div>
          </fieldset>
          <TextArea label="Notes" name="notes" rows={2} defaultValue={e?.notes ?? ""} />
          <TextArea label="Your conclusions" name="results" rows={2} defaultValue={e?.results ?? ""} />
          <TextArea label="Limitations you noticed" name="limitations" rows={2} defaultValue={e?.limitations ?? ""} />
        </ActionForm>
      </Modal>
    </>
  );
}

export function DeleteExperiment({ id }: { id: number }) {
  return <ActionButton variant="ghost" run={() => deleteExperimentAction(id)} confirm="Delete?"><Trash2 size={12} /></ActionButton>;
}
