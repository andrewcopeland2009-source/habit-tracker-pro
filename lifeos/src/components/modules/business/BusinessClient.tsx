"use client";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Plus, Trash2, Check } from "lucide-react";
import { TextInput, SelectInput, TextArea, Segmented, Tag } from "@/components/ui";
import { ModalForm, ActionButton } from "@/components/ui/actions";
import { upsertBusinessAction, deleteBusinessAction, upsertBizStatsAction, upsertBizMilestoneAction, toggleBizMilestoneAction, deleteBizMilestoneAction } from "@/app/actions/business";
import { fmtDate } from "@/lib/format";

export interface BizLite { id: number; name: string; description: string | null; startDate: string | null; businessType: string | null; status: string; operatingBudgetCents: number | null; goals: string | null; notes: string | null; customMetrics: { key: string; label: string }[] }

export function BusinessPicker({ items, value }: { items: { id: number; name: string }[]; value: number | null }) {
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  if (items.length < 2) return null;
  return <Segmented value={value == null ? "all" : String(value)} onChange={(v) => { const q = new URLSearchParams(sp.toString()); if (v === "all") q.delete("b"); else q.set("b", v); router.push(`${path}?${q}`, { scroll: false }); }} options={[{ value: "all", label: "All" }, ...items.map((b) => ({ value: String(b.id), label: b.name }))]} />;
}

export function BusinessFields({ b }: { b?: BizLite }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {b && <input type="hidden" name="id" value={b.id} />}
      <TextInput label="Name" name="name" required defaultValue={b?.name} />
      <TextInput label="Type" name="businessType" defaultValue={b?.businessType ?? ""} placeholder="e-commerce, service, content…" />
      <TextInput label="Start date" name="startDate" type="date" defaultValue={b?.startDate ?? ""} />
      <SelectInput label="Status" name="status" defaultValue={b?.status ?? "active"} options={["idea", "active", "paused", "closed"].map((v) => ({ value: v, label: v }))} />
      <TextInput label="Monthly operating budget" name="operatingBudget" type="number" step="0.01" min="0" defaultValue={b?.operatingBudgetCents != null ? b.operatingBudgetCents / 100 : ""} />
      <TextInput label="Custom metrics" name="customMetrics" defaultValue={b?.customMetrics.map((m) => m.label).join(", ") ?? ""} hint="Comma-separated, e.g. Email signups, Reviews" />
      <div className="sm:col-span-2"><TextArea label="Description" name="description" rows={2} defaultValue={b?.description ?? ""} /></div>
      <div className="sm:col-span-2"><TextArea label="Goals" name="goals" rows={2} defaultValue={b?.goals ?? ""} /></div>
      <div className="sm:col-span-2"><TextArea label="Notes" name="notes" rows={2} defaultValue={b?.notes ?? ""} /></div>
    </div>
  );
}

export function BusinessAdmin({ b, today, autoNew }: { b: BizLite | null; today: string; autoNew?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ModalForm label={<><Plus size={12} />Business</>} title="Add business" action={upsertBusinessAction} wide defaultOpen={autoNew}><BusinessFields /></ModalForm>
      {b && (
        <>
          <ModalForm label="Edit profile" title={`Edit — ${b.name}`} action={upsertBusinessAction} wide><BusinessFields b={b} /></ModalForm>
          <ModalForm label="Log daily metrics" variant="primary" title={`Daily metrics — ${b.name}`} action={upsertBizStatsAction}>
            <input type="hidden" name="businessId" value={b.id} />
            <TextInput label="Date" name="date" type="date" defaultValue={today} required />
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Orders" name="orders" type="number" min="0" />
              <TextInput label="Visitors / sessions" name="visitors" type="number" min="0" />
              <TextInput label="New customers" name="newCustomers" type="number" min="0" />
              <TextInput label="Ad-attributed revenue" name="attributedAdRevenue" type="number" step="0.01" min="0" />
              <TextInput label="Hours invested" name="hours" type="number" step="0.25" min="0" />
              {b.customMetrics.map((m) => <TextInput key={m.key} label={m.label} name={`custom_${m.key}`} type="number" step="any" />)}
            </div>
            <p className="text-xs text-ink-3">Blank fields are stored as not recorded. Revenue and costs are entered as business transactions in Financial Intelligence or the nightly check-in. Saving the same date again replaces that day.</p>
          </ModalForm>
          <ActionButton run={() => deleteBusinessAction(b.id)} variant="danger" confirm="Delete business + stats?">Delete</ActionButton>
        </>
      )}
    </div>
  );
}

export function BizMilestones({ items, businessId, today }: { items: { id: number; title: string; dueDate: string | null; completedAt: string | null; hoursSpent: number | null }[]; businessId: number; today: string }) {
  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {items.map((m) => (
          <li key={m.id} className="flex items-center gap-2 text-sm py-1 border-b border-line/50">
            <ActionButton variant="ghost" run={() => toggleBizMilestoneAction(m.id, today)} title="Toggle complete"><span className={`w-3.5 h-3.5 border flex items-center justify-center ${m.completedAt ? "bg-pos/20 border-pos" : "border-line-2"}`}>{m.completedAt && <Check size={10} className="text-pos" />}</span></ActionButton>
            <span className={`flex-1 ${m.completedAt ? "text-ink-3 line-through" : ""}`}>{m.title}</span>
            {m.hoursSpent != null && <span className="micro">{m.hoursSpent}h</span>}
            {m.completedAt ? <Tag tone="pos">{fmtDate(m.completedAt)}</Tag> : m.dueDate && <Tag tone={m.dueDate < today ? "warn" : "muted"}>due {fmtDate(m.dueDate)}</Tag>}
            <ActionButton variant="ghost" run={() => deleteBizMilestoneAction(m.id)} confirm="Delete?"><Trash2 size={11} /></ActionButton>
          </li>
        ))}
      </ul>
      <ModalForm label={<><Plus size={12} />Milestone</>} title="Business milestone" action={upsertBizMilestoneAction}>
        <input type="hidden" name="businessId" value={businessId} />
        <TextInput label="Title" name="title" required />
        <div className="grid grid-cols-2 gap-3"><TextInput label="Due date" name="dueDate" type="date" /><TextInput label="Hours spent" name="hoursSpent" type="number" step="0.5" min="0" /></div>
      </ModalForm>
    </div>
  );
}
