"use client";
import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import { TextInput, SelectInput, TextArea, Modal, Tag, Button, EmptyState, Toggle } from "@/components/ui";
import { ActionForm, ActionButton, ModalForm } from "@/components/ui/actions";
import { formatMoney } from "@/lib/money";
import { fmtDate } from "@/lib/format";
import { projectBalance } from "@/lib/finance";
import { TimeChart } from "@/components/charts";
import {
  upsertTransactionAction, deleteTransactionAction, upsertAccountAction, archiveAccountAction, recordBalanceAction,
  deleteBalanceAction, upsertBudgetAction, deleteBudgetAction, upsertRecurringAction, deleteRecurringAction,
  importTransactionsCsvAction, clearImportedAction,
} from "@/app/actions/finance";
import type { Tx } from "@/lib/types";

const TYPES = [
  { value: "expense", label: "Expense" }, { value: "income", label: "Income" }, { value: "refund", label: "Refund / reimbursement" },
  { value: "savings", label: "Savings contribution" }, { value: "transfer", label: "Transfer between own accounts" },
];
const typeTone = { income: "pos", expense: "alert", refund: "info", savings: "accent", transfer: "muted" } as const;

type Opt = { id: number; name: string };

export function TxFields({ tx, today, accounts, businesses }: { tx?: Partial<Tx>; today: string; accounts: Opt[]; businesses: Opt[] }) {
  const [scope, setScope] = useState(tx?.scope ?? "personal");
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {tx?.id && <input type="hidden" name="id" value={tx.id} />}
      <TextInput label="Date" name="date" type="date" required defaultValue={tx?.date ?? today} />
      <TextInput label="Amount" name="amount" type="number" step="0.01" min="0.01" required defaultValue={tx?.amountCents != null ? (tx.amountCents / 100).toFixed(2) : ""} hint="Always positive — the type sets the direction." />
      <SelectInput label="Type" name="type" defaultValue={tx?.type ?? "expense"} options={TYPES} />
      <TextInput label="Category" name="category" required defaultValue={tx?.category ?? ""} placeholder="food, rent, salary…" />
      <TextInput label="Description" name="description" defaultValue={tx?.description ?? ""} />
      <SelectInput label="Scope" name="scope" value={scope} onChange={(e) => setScope(e.target.value as "personal" | "business")} options={[{ value: "personal", label: "Personal" }, { value: "business", label: "Business" }]} />
      {scope === "business" && <SelectInput label="Business" name="businessId" defaultValue={tx?.businessId ?? businesses[0]?.id ?? ""} options={[{ value: "", label: "—" }, ...businesses.map((b) => ({ value: String(b.id), label: b.name }))]} />}
      <SelectInput label="Account (optional)" name="accountId" defaultValue={tx?.accountId ?? ""} options={[{ value: "", label: "—" }, ...accounts.map((a) => ({ value: String(a.id), label: a.name }))]} />
      <div className="sm:col-span-2"><TextArea label="Notes" name="notes" rows={2} defaultValue={tx?.notes ?? ""} /></div>
    </div>
  );
}

export function TxTable({ txs, today, accounts, businesses, currency, autoNew }: { txs: Tx[]; today: string; accounts: Opt[]; businesses: Opt[]; currency: string; autoNew?: boolean }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [scope, setScope] = useState("");
  const [limit, setLimit] = useState(50);
  const [edit, setEdit] = useState<Tx | null>(null);
  const [creating, setCreating] = useState(!!autoNew);
  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return txs.filter((t) => (!type || t.type === type) && (!scope || t.scope === scope) && (!s || `${t.category} ${t.description ?? ""} ${t.notes ?? ""} ${t.date}`.toLowerCase().includes(s))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  }, [txs, q, type, scope]);
  const bizName = new Map(businesses.map((b) => [b.id, b.name]));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-48"><TextInput label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="category, note, date" /></div>
        <div className="w-40"><SelectInput label="Type" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: "", label: "All types" }, ...TYPES]} /></div>
        <div className="w-36"><SelectInput label="Scope" value={scope} onChange={(e) => setScope(e.target.value)} options={[{ value: "", label: "All" }, { value: "personal", label: "Personal" }, { value: "business", label: "Business" }]} /></div>
        <div className="flex-1" />
        <Button variant="primary" size="sm" onClick={() => setCreating(true)}><Plus size={12} />Transaction</Button>
      </div>
      {filtered.length === 0 ? <EmptyState compact title="NO TRANSACTIONS" body="Nothing matches these filters." /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="micro text-left border-b border-line">{["Date", "Type", "Category", "Description", "Scope", "Amount", ""].map((h) => <th key={h} className="px-2 py-2 font-normal">{h}</th>)}</tr></thead>
            <tbody>
              {filtered.slice(0, limit).map((t) => (
                <tr key={t.id} className="border-b border-line/50 hover:bg-bg-3/50 group">
                  <td className="px-2 py-1.5 font-mono text-xs whitespace-nowrap">{fmtDate(t.date)}</td>
                  <td className="px-2"><Tag tone={typeTone[t.type]}>{t.type}</Tag></td>
                  <td className="px-2 capitalize">{t.category.replace(/_/g, " ")}</td>
                  <td className="px-2 text-ink-2 max-w-[260px] truncate">{t.description ?? "—"}{t.source !== "manual" && <span className="micro ml-2">{t.source}</span>}</td>
                  <td className="px-2 text-xs text-ink-3">{t.scope === "business" ? bizName.get(t.businessId ?? -1) ?? "business" : "personal"}</td>
                  <td className={`px-2 font-mono num text-right whitespace-nowrap ${t.type === "income" ? "text-pos" : t.type === "expense" ? "" : "text-ink-2"}`}>{t.type === "expense" ? "−" : t.type === "income" || t.type === "refund" ? "+" : ""}{formatMoney(t.amountCents, currency)}</td>
                  <td className="px-2 text-right whitespace-nowrap">
                    <button className="p-1 text-ink-3 hover:text-ink" aria-label="Edit transaction" onClick={() => setEdit(t)}><Pencil size={13} /></button>
                    <ActionButton variant="ghost" run={() => deleteTransactionAction(t.id)} confirm="Delete?"><Trash2 size={12} /></ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between mt-2 micro">
            <span>SHOWING {Math.min(limit, filtered.length)} OF {filtered.length}</span>
            {filtered.length > limit && <Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + 100)}>Show more</Button>}
          </div>
        </div>
      )}
      <Modal open={creating || !!edit} onClose={() => { setCreating(false); setEdit(null); }} title={edit ? "Edit transaction" : "New transaction"}>
        <ActionForm key={edit?.id ?? "new"} action={upsertTransactionAction} onDone={() => { setCreating(false); setEdit(null); }}>
          <TxFields tx={edit ?? undefined} today={today} accounts={accounts} businesses={businesses} />
        </ActionForm>
      </Modal>
    </div>
  );
}

export function CsvImport() {
  return (
    <div className="space-y-3">
      <ActionForm action={importTransactionsCsvAction} submitLabel="Import CSV" reset>
        <label className="block">
          <span className="label">CSV file</span>
          <input type="file" name="file" accept=".csv,text/csv" required className="input mt-1 w-full file:mr-3 file:border-0 file:bg-bg-3 file:text-ink file:px-2 file:py-1" />
        </label>
        <p className="text-xs text-ink-3">Header row required: <code className="font-mono">date,amount,type,category,description,scope</code>. Only <code>date</code> and <code>amount</code> are mandatory; dates must be YYYY-MM-DD. Negative amounts without a type become expenses. Every row is validated first — if any row fails, nothing is imported.</p>
      </ActionForm>
      <div className="flex flex-wrap gap-2">
        <a className="inline-flex items-center gap-2 font-mono uppercase tracking-[.12em] text-[10px] px-2.5 py-1.5 border border-line hover:bg-bg-3" href="/api/export?format=csv&table=transactions"><Upload size={12} className="rotate-180" />Export transactions CSV</a>
        <ActionButton run={clearImportedAction} variant="danger" confirm="Remove all imported rows?">Remove imported rows</ActionButton>
      </div>
    </div>
  );
}

export function AccountsPanel({ accounts, latest, today, currency }: { accounts: { id: number; name: string; kind: string; type: string; archived: boolean }[]; latest: Record<number, { date: string; balanceCents: number; id: number } | undefined>; today: string; currency: string }) {
  const [showArchived, setShowArchived] = useState(false);
  const shown = accounts.filter((a) => showArchived || !a.archived);
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-line/60">
        {shown.map((a) => {
          const l = latest[a.id];
          return (
            <li key={a.id} className="py-2 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{a.name} {a.archived && <Tag tone="muted">archived</Tag>}</div>
                <div className="micro">{a.kind} · {a.type} · {l ? `as of ${fmtDate(l.date)}` : "no balance recorded"}</div>
              </div>
              <div className={`font-mono num text-sm ${a.kind === "liability" ? "text-warn" : ""}`}>{l ? (a.kind === "liability" ? "−" : "") + formatMoney(l.balanceCents, currency) : "—"}</div>
              <ModalForm label="Balance" title={`Record balance — ${a.name}`} action={recordBalanceAction}>
                <input type="hidden" name="accountId" value={a.id} />
                <TextInput label="Date" name="date" type="date" defaultValue={today} required />
                <TextInput label={a.kind === "liability" ? "Amount owed" : "Balance"} name="balance" type="number" step="0.01" required hint="Recording a balance for an existing date replaces it." />
              </ModalForm>
              {l && <ActionButton variant="ghost" run={() => deleteBalanceAction(l.id)} confirm="Delete latest?" title="Delete latest balance"><Trash2 size={12} /></ActionButton>}
              <ActionButton variant="ghost" run={() => archiveAccountAction(a.id, !a.archived)}>{a.archived ? "Restore" : "Archive"}</ActionButton>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-3">
        <ModalForm label={<><Plus size={12} />Account</>} title="Add account" action={upsertAccountAction}>
          <TextInput label="Name" name="name" required />
          <SelectInput label="Kind" name="kind" options={[{ value: "asset", label: "Asset (cash, savings, investments)" }, { value: "liability", label: "Liability (credit card, loan)" }]} />
          <SelectInput label="Type" name="type" options={["checking", "savings", "cash", "investment", "credit_card", "loan", "other"].map((v) => ({ value: v, label: v.replace("_", " ") }))} />
        </ModalForm>
        {accounts.some((a) => a.archived) && <Toggle checked={showArchived} onChange={setShowArchived} label="Show archived" />}
      </div>
    </div>
  );
}

export function BudgetEditor({ rows, currency }: { rows: { id: number; category: string; limitCents: number; actualCents: number; discretionary: boolean }[]; currency: string }) {
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {rows.map((b) => {
          const r = b.limitCents ? b.actualCents / b.limitCents : 0;
          return (
            <li key={b.id}>
              <div className="flex justify-between text-xs mb-1">
                <span className="capitalize">{b.category.replace(/_/g, " ")} {b.discretionary && <span className="micro">discretionary</span>}</span>
                <span className="font-mono num">{formatMoney(b.actualCents, currency)} <span className="text-ink-3">/ {formatMoney(b.limitCents, currency)}</span>
                  <ActionButton variant="ghost" run={() => deleteBudgetAction(b.id)} confirm="Remove?"><Trash2 size={11} /></ActionButton></span>
              </div>
              <div className="h-[5px] bg-line/60 relative"><div className="h-full transition-all" style={{ width: `${Math.min(100, r * 100)}%`, background: r > 1 ? "#E8B85A" : "#6F9FFF" }} /></div>
            </li>
          );
        })}
      </ul>
      <ModalForm label={<><Plus size={12} />Budget</>} title="Set monthly budget" action={upsertBudgetAction}>
        <TextInput label="Category" name="category" required hint="Matches transaction categories (case-insensitive). Saving an existing category updates it." />
        <TextInput label="Monthly limit" name="limit" type="number" step="0.01" min="0.01" required />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="discretionary" /> Discretionary spending</label>
      </ModalForm>
    </div>
  );
}

export function RecurringEditor({ items, today, currency }: { items: { id: number; name: string; amountCents: number; cadence: string; nextDue: string; category: string; scope: string }[]; today: string; currency: string }) {
  return (
    <div className="space-y-3">
      {items.length === 0 ? <p className="text-sm text-ink-3">No recurring bills or subscriptions recorded.</p> : (
        <ul className="divide-y divide-line/60">
          {items.map((r) => (
            <li key={r.id} className="py-2 flex items-center gap-3 text-sm">
              <div className="flex-1 min-w-0"><div className="truncate">{r.name}</div><div className="micro">{r.cadence} · next {fmtDate(r.nextDue)} · {r.category}</div></div>
              <span className="font-mono num">{formatMoney(r.amountCents, currency)}</span>
              <ActionButton variant="ghost" run={() => deleteRecurringAction(r.id)} confirm="Delete?"><Trash2 size={12} /></ActionButton>
            </li>
          ))}
        </ul>
      )}
      <ModalForm label={<><Plus size={12} />Recurring item</>} title="Add bill or subscription" action={upsertRecurringAction}>
        <TextInput label="Name" name="name" required />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Amount" name="amount" type="number" step="0.01" min="0.01" required />
          <SelectInput label="Cadence" name="cadence" options={[{ value: "monthly", label: "Monthly" }, { value: "weekly", label: "Weekly" }, { value: "yearly", label: "Yearly" }]} />
          <TextInput label="Next due" name="nextDue" type="date" defaultValue={today} required />
          <TextInput label="Category" name="category" defaultValue="subscriptions" required />
        </div>
        <SelectInput label="Scope" name="scope" options={[{ value: "personal", label: "Personal" }, { value: "business", label: "Business" }]} />
      </ModalForm>
    </div>
  );
}

const HORIZONS = [{ m: 1, l: "1M" }, { m: 3, l: "3M" }, { m: 6, l: "6M" }, { m: 12, l: "1Y" }, { m: 24, l: "2Y" }, { m: 60, l: "5Y" }];

/** Savings projection on explicit, editable assumptions. Arithmetic, not a forecast. */
export function Projection({ startCents, incomeCents, spendCents, bizCents, savingsGoalCents, basis, currency }: { startCents: number; incomeCents: number; spendCents: number; bizCents: number; savingsGoalCents: number | null; basis: string; currency: string }) {
  const [a, setA] = useState({ start: startCents / 100, income: incomeCents / 100, spend: spendCents / 100, biz: bizCents / 100, ret: 0, purchase: 0, purchaseMonth: 6 });
  const res = useMemo(() => projectBalance({ startingCents: Math.round(a.start * 100), monthlyIncomeCents: Math.round(a.income * 100), monthlySpendingCents: Math.round(a.spend * 100), monthlyBusinessProfitCents: Math.round(a.biz * 100), plannedPurchases: a.purchase > 0 ? [{ month: a.purchaseMonth, cents: Math.round(a.purchase * 100), label: "Planned purchase" }] : [], annualReturnPct: a.ret }, 60), [a]);
  const set = (k: keyof typeof a) => (e: React.ChangeEvent<HTMLInputElement>) => setA((x) => ({ ...x, [k]: e.target.value === "" ? 0 : Number(e.target.value) }));
  const goalMonth = savingsGoalCents ? res.find((r) => r.balanceCents >= savingsGoalCents)?.month ?? null : null;
  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-4">
      <div className="space-y-2">
        <TextInput label="Starting balance" type="number" step="1" value={a.start} onChange={set("start")} />
        <TextInput label="Monthly income" type="number" step="1" value={a.income} onChange={set("income")} />
        <TextInput label="Monthly spending" type="number" step="1" value={a.spend} onChange={set("spend")} />
        <TextInput label="Monthly business profit" type="number" step="1" value={a.biz} onChange={set("biz")} />
        <TextInput label="Annual return %" type="number" step="0.1" value={a.ret} onChange={set("ret")} hint="0 = no growth assumed." />
        <div className="grid grid-cols-2 gap-2"><TextInput label="Planned purchase" type="number" value={a.purchase} onChange={set("purchase")} /><TextInput label="In month #" type="number" min={1} max={60} value={a.purchaseMonth} onChange={set("purchaseMonth")} /></div>
        <p className="text-[11px] text-ink-3">Defaults: {basis}</p>
      </div>
      <div>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-3">
          {HORIZONS.map((h) => <div key={h.m} className="border border-line px-2 py-1.5"><div className="micro">{h.l}</div><div className="font-mono num text-sm">{formatMoney(res[h.m].balanceCents, currency, { compact: true })}</div></div>)}
        </div>
        <TimeChart data={res.map((r) => ({ d: `M${r.month}`, bal: r.balanceCents / 100 }))} series={[{ key: "bal", label: "Projected balance", color: "#B89CFF", type: "area" }]} yDomain={["auto", "auto"]} fmt={(v) => formatMoney(v * 100, currency, { compact: true })} target={savingsGoalCents ? savingsGoalCents / 100 : null} targetLabel="SAVINGS GOAL" />
        <p className="text-xs text-ink-3 mt-2">PROJECTION · deterministic arithmetic on the assumptions at left (constant monthly amounts{a.ret ? `, ${a.ret}% annual return compounded monthly` : ", no investment growth"}). Real outcomes vary. {savingsGoalCents ? (goalMonth != null ? `Savings goal reached in month ${goalMonth} under these assumptions.` : "Savings goal not reached within 5 years under these assumptions.") : ""}</p>
      </div>
    </div>
  );
}
