"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { TextInput, SelectInput, TextArea, Modal, Button } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/ui/actions";
import { upsertEventAction, deleteEventAction } from "@/app/actions/misc";

import { EVENT_CATS } from "@/lib/events";
export interface EventRow { id: number; date: string; category: string; title: string; detail: string | null; link: string | null; auto: boolean }

export function EventEditor({ ev, today, autoOpen, label }: { ev?: EventRow; today: string; autoOpen?: boolean; label?: string }) {
  const [open, setOpen] = useState(!!autoOpen);
  return (
    <>
      <Button size="sm" variant={ev ? "ghost" : "primary"} onClick={() => setOpen(true)} aria-label={ev ? "Edit event" : undefined}>{ev ? <Pencil size={11} /> : <><Plus size={12} />{label ?? "Event"}</>}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={ev ? "Edit event" : "Add timeline event"}>
        <ActionForm action={upsertEventAction} onDone={() => setOpen(false)}>
          {ev && <input type="hidden" name="id" value={ev.id} />}
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Date" name="date" type="date" required defaultValue={ev?.date ?? today} />
            <SelectInput label="Category" name="category" defaultValue={ev?.category ?? "custom"} options={EVENT_CATS.map((c) => ({ value: c, label: c }))} />
          </div>
          <TextInput label="Title" name="title" required defaultValue={ev?.title} placeholder="Exams week, started new job, holiday…" />
          <TextArea label="Detail" name="detail" rows={3} defaultValue={ev?.detail ?? ""} />
        </ActionForm>
      </Modal>
    </>
  );
}

export function EventActions({ ev, today }: { ev: EventRow; today: string }) {
  return <span className="inline-flex items-center"><EventEditor ev={ev} today={today} /><ActionButton variant="ghost" run={() => deleteEventAction(ev.id)} confirm="Delete?"><Trash2 size={11} /></ActionButton></span>;
}
