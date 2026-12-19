import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PhotoInput } from '../components/pickers';
import { Button, Chip, ChipRow, Field, IconButton, Input, Segmented, Select, Sheet, TextArea, Toggle, useSubmit } from '../components/ui';
import { addOnce, db } from '../db/db';
import type { Investment, InvestmentEvent, ProfitEntry, RecurringTemplate, Transaction } from '../db/types';
import { nowTime, shortDate, todayKey } from '../lib/date';
import { nowIso } from '../lib/id';
import { centsToInput, money, parseCents } from '../lib/money';
import { bumpRecent, updateSettings, useData } from '../state/data';
import { useUI } from '../state/ui';
import { AmountPad, DateTimeRow, Suggest, useFormId } from './common';

interface Base {
  onClose: () => void;
}

/* ---------------------------------------------------------------- profit */

export function ProfitSheet({ onClose, id, date }: Base & { id?: string; date?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.profit.find((p) => p.id === id) : undefined;
  const formId = useFormId(id);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '');
  const [source, setSource] = useState(existing?.source ?? d.settings.recent.profitSources[0] ?? d.settings.profitSources[0] ?? '');
  const [day, setDay] = useState(existing?.date ?? date ?? ui.date);
  const [time, setTime] = useState(existing?.time ?? nowTime());
  const [basis, setBasis] = useState<ProfitEntry['taxBasis']>(existing?.taxBasis ?? 'pre');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const cents = parseCents(amount, true);
  const err = amount && cents === null ? 'Enter a valid amount' : null;
  const sources = [...new Set([...d.settings.recent.profitSources, ...d.settings.profitSources, ...d.profit.map((p) => p.source)])].filter(Boolean).slice(0, 8);

  const save = useSubmit(async () => {
    if (cents === null || !amount) return;
    const rec: ProfitEntry = { id: formId, amount: cents, source: source.trim() || 'Unspecified', date: day, time, taxBasis: basis, notes: notes.trim(), createdAt: existing?.createdAt ?? nowIso() };
    if (existing) {
      await db.profit.put(rec);
      ui.toast('Profit entry updated');
    } else {
      if (!(await addOnce(db.profit, rec))) return onClose();
      ui.toast(`${money(cents, { sign: true })} profit logged`, { undo: () => db.profit.delete(rec.id) });
    }
    if (rec.source !== 'Unspecified') {
      await bumpRecent('profitSources', rec.source);
      if (!d.settings.profitSources.includes(rec.source)) await updateSettings((s) => ({ profitSources: [...s.profitSources, rec.source] }));
    }
    onClose();
  });

  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit profit' : 'Log profit'}
      tall
      left={existing && <DeleteBtn onDelete={async () => { await db.profit.delete(existing.id); ui.toast('Profit entry deleted', { undo: () => db.profit.add(existing).then(() => undefined) }); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" disabled={!amount || cents === null || save.busy} onClick={save.run}>{existing ? 'Save' : 'Log profit'}</Button>}
    >
      <AmountPad value={amount} onChange={setAmount} allowNegative label="Amount (use ± for a loss)" />
      {err && <p className="mt-2 text-center text-[12px] text-loss">{err}</p>}
      <Field label="Tax basis" hint={basis === 'pre' ? 'Before taxes. ASCEND does not calculate taxes.' : 'You entered this amount after taxes yourself.'}>
        <Segmented value={basis} onChange={setBasis} options={[{ value: 'pre', label: 'Pre-tax' }, { value: 'post', label: 'After tax' }]} />
      </Field>
      <Field label="Business / source">
        <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. Online store" />
        <Suggest items={sources.filter((s) => s !== source)} onPick={setSource} />
      </Field>
      <DateTimeRow date={day} time={time} onDate={setDay} onTime={setTime} />
      <Field label="Notes">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
      </Field>
      <p className="mt-4 px-1 text-[12px] leading-relaxed text-faint">Manual profit is kept separate from income and expense records and is never added to them.</p>
    </Sheet>
  );
}

export function DeleteBtn({ onDelete, label = 'Delete' }: { onDelete: () => void; label?: string }) {
  const ui = useUI();
  return (
    <IconButton
      label={label}
      className="text-loss"
      onClick={async () => {
        if (await ui.confirm({ title: `${label}?`, message: 'You can undo this right after.', confirmLabel: label, danger: true })) onDelete();
      }}
    >
      <Trash2 size={18} />
    </IconButton>
  );
}

/* ---------------------------------------------------------------- income / expense */

export function TxSheet({ onClose, id, type: initialType = 'expense', date, recurringId, prefill }: Base & { id?: string; type?: 'income' | 'expense'; date?: string; recurringId?: string; prefill?: Partial<Transaction> }) {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const existing = id ? d.transactions.find((t) => t.id === id) : undefined;
  const formId = useFormId(id);
  const [type, setType] = useState<'income' | 'expense'>(existing?.type ?? prefill?.type ?? initialType);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : prefill?.amount ? centsToInput(prefill.amount) : '');
  const cats = type === 'expense' ? s.expenseCategories.filter((c) => !c.archived) : s.incomeCategories.filter((c) => !c.archived);
  const recentCats = type === 'expense' ? s.recent.expenseCategories : [];
  const [category, setCategory] = useState(existing?.category ?? prefill?.category ?? (type === 'expense' ? recentCats[0] ?? 'food' : 'paycheck'));
  const [party, setParty] = useState(existing?.party ?? prefill?.party ?? '');
  const [desc, setDesc] = useState(existing?.description ?? '');
  const [day, setDay] = useState(existing?.date ?? prefill?.date ?? date ?? ui.date);
  const [time, setTime] = useState(existing?.time ?? nowTime());
  const [method, setMethod] = useState(existing?.paymentMethod ?? prefill?.paymentMethod ?? s.paymentMethods[0] ?? '');
  const [scope, setScope] = useState<Transaction['scope']>(existing?.scope ?? prefill?.scope ?? (category === 'business' || category === 'advertising' ? 'business' : 'personal'));
  const [receipt, setReceipt] = useState<string | undefined>(existing?.receiptId);
  const [more, setMore] = useState(!!existing);
  const cents = parseCents(amount);
  const chipOrder = [...new Set([...recentCats, ...cats.map((c) => c.id)])].filter((idd) => cats.some((c) => c.id === idd));
  const parties = [...new Set(d.transactions.filter((t) => t.type === type && (!category || t.category === category)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map((t) => t.party))].filter(Boolean).slice(0, 6);

  const switchType = (t: 'income' | 'expense') => {
    setType(t);
    setCategory(t === 'expense' ? recentCats[0] ?? 'food' : 'paycheck');
  };

  const save = useSubmit(async () => {
    if (!cents || cents <= 0) return;
    const rec: Transaction = {
      id: formId, type, amount: cents, date: day, time, category, party: party.trim(), description: desc.trim(),
      paymentMethod: type === 'expense' ? method : '', scope, receiptId: receipt, recurringId: existing?.recurringId ?? recurringId,
      createdAt: existing?.createdAt ?? nowIso(),
    };
    if (existing) {
      await db.transactions.put(rec);
      ui.toast('Record updated');
    } else {
      if (!(await addOnce(db.transactions, rec))) return onClose();
      ui.toast(`${type === 'expense' ? 'Expense' : 'Income'} ${money(cents)} logged`, { undo: () => db.transactions.delete(rec.id) });
    }
    if (type === 'expense') await bumpRecent('expenseCategories', category);
    onClose();
  });

  return (
    <Sheet
      onClose={onClose}
      title={existing ? `Edit ${type}` : type === 'expense' ? 'Log expense' : 'Log income'}
      tall
      left={existing && <DeleteBtn onDelete={async () => {
        const links = await db.investmentEvents.where('linkedTxId').equals(existing.id).toArray();
        await db.transaction('rw', db.transactions, db.investmentEvents, async () => {
          await db.transactions.delete(existing.id);
          for (const l of links) await db.investmentEvents.update(l.id, { linkedTxId: undefined });
        });
        ui.toast('Record deleted', { undo: async () => { await db.transactions.add(existing); for (const l of links) await db.investmentEvents.update(l.id, { linkedTxId: existing.id }); } });
        onClose();
      }} />}
      footer={<Button variant="primary" block size="lg" disabled={!cents || save.busy} onClick={save.run}>{existing ? 'Save' : 'Log ' + type}</Button>}
    >
      {!existing && !recurringId && (
        <Segmented className="mt-1" value={type} onChange={switchType} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      )}
      <AmountPad value={amount} onChange={setAmount} />
      <div className="mt-4">
        <div className="mb-1.5 px-1 text-[13px] font-medium text-muted">Category</div>
        <ChipRow>
          {chipOrder.map((cid) => (
            <Chip key={cid} active={category === cid} onClick={() => { setCategory(cid); if (cid === 'business' || cid === 'advertising') setScope('business'); }}>
              {cats.find((c) => c.id === cid)?.name}
            </Chip>
          ))}
        </ChipRow>
      </div>
      <Field label={type === 'expense' ? 'Merchant' : 'Source'}>
        <Input value={party} onChange={(e) => setParty(e.target.value)} placeholder={type === 'expense' ? 'Where did you spend it?' : 'Who paid you?'} />
        <Suggest items={parties.filter((p) => p !== party)} onPick={setParty} />
      </Field>
      <DateTimeRow date={day} time={time} onDate={setDay} onTime={setTime} />
      {!more ? (
        <Button variant="ghost" className="mt-3" onClick={() => setMore(true)}>More details</Button>
      ) : (
        <>
          <Field label="Classification">
            <Segmented value={scope} onChange={setScope} options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }]} />
          </Field>
          {type === 'expense' && (
            <Field label="Payment method">
              <Select value={method} onChange={setMethod} options={[...new Set([...s.paymentMethods, method])].filter(Boolean).map((m) => ({ value: m, label: m }))} />
            </Field>
          )}
          <Field label={type === 'expense' ? 'Notes' : 'Description'}>
            <TextArea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Optional" />
          </Field>
          {type === 'expense' && (
            <Field label="Receipt">
              <PhotoInput value={receipt} onChange={setReceipt} label="Attach receipt" />
            </Field>
          )}
        </>
      )}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- recurring templates */

export function RecurringSheet({ onClose, id }: Base & { id?: string }) {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const existing = id ? d.recurring.find((r) => r.id === id) : undefined;
  const formId = useFormId(id);
  const [type, setType] = useState<'income' | 'expense'>(existing?.type ?? 'expense');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '');
  const [party, setParty] = useState(existing?.party ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'subscriptions');
  const [cadence, setCadence] = useState<RecurringTemplate['cadence']>(existing?.cadence ?? 'monthly');
  const [anchor, setAnchor] = useState(existing?.anchor ?? todayKey());
  const [active, setActive] = useState(existing?.active ?? true);
  const [scope, setScope] = useState<RecurringTemplate['scope']>(existing?.scope ?? 'personal');
  const cents = parseCents(amount);
  const cats = type === 'expense' ? s.expenseCategories : s.incomeCategories;
  const save = useSubmit(async () => {
    if (!cents || !party.trim()) return;
    const rec: RecurringTemplate = { id: formId, type, amount: cents, party: party.trim(), category, paymentMethod: s.paymentMethods[0] ?? '', scope, cadence, anchor, active, createdAt: existing?.createdAt ?? nowIso() };
    await db.recurring.put(rec);
    ui.toast(existing ? 'Template updated' : 'Recurring template added');
    onClose();
  });
  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit recurring' : 'New recurring'}
      left={existing && <DeleteBtn label="Delete template" onDelete={async () => { await db.recurring.delete(existing.id); ui.toast('Template deleted. Logged payments were kept.'); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" disabled={!cents || !party.trim() || save.busy} onClick={save.run}>Save</Button>}
    >
      <p className="mt-1 px-1 text-[13px] leading-relaxed text-muted">A template is a reminder, not a payment. It only counts once you confirm it as paid on a given date.</p>
      <Field label="Type">
        <Segmented value={type} onChange={(t) => { setType(t); setCategory(t === 'expense' ? 'subscriptions' : 'paycheck'); }} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      </Field>
      <Field label="Amount" error={amount && !cents ? 'Enter a valid amount' : null}>
        <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
      </Field>
      <Field label={type === 'expense' ? 'Merchant' : 'Source'}>
        <Input value={party} onChange={(e) => setParty(e.target.value)} placeholder="e.g. Rent, Spotify, Paycheck" />
      </Field>
      <Field label="Category">
        <Select value={category} onChange={setCategory} options={cats.map((c) => ({ value: c.id, label: c.name }))} />
      </Field>
      <Field label="Repeats">
        <Select value={cadence} onChange={(v) => setCadence(v as RecurringTemplate['cadence'])} options={[{ value: 'weekly', label: 'Weekly' }, { value: 'biweekly', label: 'Every 2 weeks' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
      </Field>
      <Field label="First / next due date">
        <Input type="date" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} />
      </Field>
      <Field label="Classification">
        <Segmented value={scope} onChange={setScope} options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Business' }]} />
      </Field>
      <div className="mt-2"><Toggle checked={active} onChange={setActive} label="Active" /></div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- investments */

export function InvestmentSheet({ onClose, id }: Base & { id?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.investments.find((i) => i.id === id) : undefined;
  const formId = useFormId(id);
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'business');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [closed, setClosed] = useState(existing?.closed ?? false);
  const save = useSubmit(async () => {
    if (!name.trim()) return;
    const rec: Investment = { id: formId, name: name.trim(), category, notes: notes.trim(), closed, createdAt: existing?.createdAt ?? nowIso() };
    if (existing) await db.investments.put(rec);
    else if (!(await addOnce(db.investments, rec))) return onClose();
    ui.toast(existing ? 'Investment updated' : 'Investment added');
    onClose();
    if (!existing) ui.openSheet('inv-event', { investmentId: rec.id, type: 'contribution' });
  });
  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit investment' : 'New investment'}
      left={existing && <DeleteBtn label="Delete investment" onDelete={async () => {
        const evs = d.investmentEvents.filter((e) => e.investmentId === existing.id);
        await db.transaction('rw', db.investments, db.investmentEvents, async () => {
          await db.investmentEvents.bulkDelete(evs.map((e) => e.id));
          await db.investments.delete(existing.id);
        });
        ui.toast('Investment deleted', { undo: async () => { await db.investments.add(existing); await db.investmentEvents.bulkAdd(evs); } });
        onClose();
      }} />}
      footer={<Button variant="primary" block size="lg" disabled={!name.trim() || save.busy} onClick={save.run}>Save</Button>}
    >
      <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Store ads, Camera, Index fund" /></Field>
      <Field label="Category">
        <Select value={category} onChange={setCategory} options={d.settings.investmentCategories.map((c) => ({ value: c.id, label: c.name }))} />
      </Field>
      <Field label="Notes"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" /></Field>
      {existing && <div className="mt-2"><Toggle checked={closed} onChange={setClosed} label="Closed" description="Fully withdrawn or sold. Realized results are calculated from your recorded withdrawals and returns." /></div>}
    </Sheet>
  );
}

const EVENT_LABEL: Record<InvestmentEvent['type'], string> = { contribution: 'Contribution', withdrawal: 'Withdrawal', return: 'Return received', valuation: 'Current value' };

export function InvEventSheet({ onClose, id, investmentId, type: initialType = 'contribution' }: Base & { id?: string; investmentId?: string; type?: InvestmentEvent['type'] }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.investmentEvents.find((e) => e.id === id) : undefined;
  const formId = useFormId(id);
  const [inv, setInv] = useState(existing?.investmentId ?? investmentId ?? d.investments.find((i) => !i.closed)?.id ?? '');
  const [type, setType] = useState<InvestmentEvent['type']>(existing?.type ?? initialType);
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '');
  const [day, setDay] = useState(existing?.date ?? ui.date);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [linked, setLinked] = useState<string>(existing?.linkedTxId ?? '');
  const cents = parseCents(amount);
  const candidates = d.transactions
    .filter((t) => t.type === 'expense' && (!linked || true))
    .filter((t) => t.id === linked || !d.investmentEvents.some((e) => e.linkedTxId === t.id))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 40);

  const save = useSubmit(async () => {
    if (cents === null || !inv || (type !== 'valuation' && !cents)) return;
    const rec: InvestmentEvent = { id: formId, investmentId: inv, type, amount: cents, date: day, notes: notes.trim(), linkedTxId: type === 'contribution' && linked ? linked : undefined, createdAt: existing?.createdAt ?? nowIso() };
    if (existing) await db.investmentEvents.put(rec);
    else if (!(await addOnce(db.investmentEvents, rec))) return onClose();
    ui.toast(`${EVENT_LABEL[type]} recorded`, existing ? undefined : { undo: () => db.investmentEvents.delete(rec.id) });
    onClose();
  });

  if (!d.investments.length)
    return (
      <Sheet onClose={onClose} title="Investments">
        <p className="py-6 text-center text-[14px] text-muted">Create an investment first, then record contributions, returns and values.</p>
        <Button variant="primary" block onClick={() => { onClose(); ui.openSheet('investment'); }}>New investment</Button>
      </Sheet>
    );

  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit record' : 'Investment record'}
      tall
      left={existing && <DeleteBtn onDelete={async () => { await db.investmentEvents.delete(existing.id); ui.toast('Record deleted', { undo: () => db.investmentEvents.add(existing).then(() => undefined) }); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" disabled={cents === null || !amount || (type !== 'valuation' && !cents) || save.busy} onClick={save.run}>Save</Button>}
    >
      <Field label="Investment">
        <Select value={inv} onChange={setInv} options={d.investments.map((i) => ({ value: i.id, label: i.name + (i.closed ? ' (closed)' : '') }))} />
      </Field>
      <Field label="Record type">
        <Select value={type} onChange={(v) => setType(v as InvestmentEvent['type'])} options={(Object.keys(EVENT_LABEL) as InvestmentEvent['type'][]).map((k) => ({ value: k, label: EVENT_LABEL[k] }))} />
      </Field>
      <AmountPad value={amount} onChange={setAmount} autoFocusKeys={false} />
      <DateTimeRow date={day} onDate={setDay} />
      {type === 'valuation' && <p className="mt-2 px-1 text-[12px] text-faint">Enter the value you observed on this date. ASCEND never looks up or estimates prices.</p>}
      {type === 'contribution' && (
        <Field label="Already logged as an expense?" hint="Link it so the same cash outflow is counted once. Unlinked contributions are treated as capital transfers, not spending.">
          <Select
            value={linked}
            onChange={(v) => {
              setLinked(v);
              const t = d.transactions.find((x) => x.id === v);
              if (t && !amount) setAmount(centsToInput(t.amount));
              if (t) setDay(t.date);
            }}
            options={[{ value: '', label: 'No — separate capital transfer' }, ...candidates.map((t) => ({ value: t.id, label: `${shortDate(t.date)} · ${money(t.amount)} · ${t.party || t.category}` }))]}
          />
        </Field>
      )}
      <Field label="Notes"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" /></Field>
    </Sheet>
  );
}
