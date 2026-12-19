import { ChevronLeft, Paperclip, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarSeries, C, LineSeries, RankBars, type Point } from '../components/charts';
import { Heatmap } from '../components/Heatmap';
import { useAttachmentUrl } from '../components/pickers';
import { Button, Card, Chip, ChipRow, Empty, Field, IconButton, Input, List, Money, ProgressBar, Row, SectionTitle, Segmented, Select, Sheet, Stat, cx } from '../components/ui';
import type { DateKey, Settings, Transaction } from '../db/types';
import { addDays, addMonths, daysInMonth, diffDays, endOfMonth, monthShort, range, relativeDay, shortDate, startOfMonth, startOfWeek, startOfYear, todayKey } from '../lib/date';
import {
  contributionsBetween, holdingStats, plannedFundingBetween, profitBetween, profitOn, recurringDates, sum, txBetween, type Data,
} from '../lib/metrics';
import { centsToInput, fmtPct, money, parseCents } from '../lib/money';
import { updateSettings, useData } from '../state/data';
import { useUI } from '../state/ui';

const SUBS = [
  ['overview', 'Overview'],
  ['profit', 'Profit'],
  ['income', 'Income'],
  ['expenses', 'Expenses'],
  ['investments', 'Investments'],
  ['budgets', 'Budgets'],
] as const;

export default function Finances() {
  const d = useData();
  const ui = useUI();
  const sub = ui.route.path[0] ?? 'overview';
  if (!d.settings.modules.finance)
    return (
      <div className="pt-16">
        <Empty title="Finances are turned off" body="Turn the finance module on in Profile → Modules." action={<Button onClick={() => ui.go('profile')}>Open Profile</Button>} />
      </div>
    );
  return (
    <div>
      <header className="pb-2 pt-4">
        <h1 className="text-[28px] font-bold tracking-tight">Finances</h1>
      </header>
      <ChipRow>
        {SUBS.filter(([k]) => k !== 'investments' || d.settings.modules.investments).map(([k, l]) => (
          <Chip key={k} active={sub === k} onClick={() => ui.go('finances', ...(k === 'overview' ? [] : [k]))}>{l}</Chip>
        ))}
      </ChipRow>
      <div className="mt-3">
        {sub === 'overview' && <Overview />}
        {sub === 'profit' && <Profit />}
        {sub === 'income' && <TxPage type="income" />}
        {sub === 'expenses' && <TxPage type="expense" />}
        {sub === 'investments' && (ui.route.path[1] ? <Holding id={ui.route.path[1]} /> : <Investments />)}
        {sub === 'budgets' && <Budgets />}
      </div>
    </div>
  );
}

const catName = (s: Settings, type: 'income' | 'expense', id: string) => (type === 'expense' ? s.expenseCategories : s.incomeCategories).find((c) => c.id === id)?.name ?? id;

/* ---------------------------------------------------------------- overview */

function Overview() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const m0 = startOfMonth(today);
  const income = txBetween(d, m0, today, 'income');
  const expense = txBetween(d, m0, today, 'expense');
  const unlinked = contributionsBetween(d, m0, today, true);
  const profit = profitBetween(d, m0, today);
  const recent = useMemo(() => {
    const rows = [
      ...d.profit.map((p) => ({ id: p.id, date: p.date, time: p.time, kind: 'profit' as const, title: p.source, amount: p.amount })),
      ...d.transactions.map((t) => ({ id: t.id, date: t.date, time: t.time, kind: t.type, title: t.party || catName(d.settings, t.type, t.category), amount: t.type === 'expense' ? -t.amount : t.amount })),
      ...d.investmentEvents.map((e) => ({ id: e.id, date: e.date, time: '', kind: 'inv' as const, title: `${d.investments.find((i) => i.id === e.investmentId)?.name ?? 'Investment'} · ${e.type}`, amount: e.amount })),
    ];
    return rows.sort((a, b) => (a.date === b.date ? (a.time < b.time ? 1 : -1) : a.date < b.date ? 1 : -1)).slice(0, 12);
  }, [d]);
  const due = useMemo(() => dueRecurring(d, today), [d, today]);

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label={d.settings.profitMode === 'calculated' ? 'Profit (calculated)' : 'Profit this month'} value={<Money cents={profit} sign />} tone={profit < 0 ? 'neg' : undefined} onClick={() => ui.go('finances', 'profit')} />
        <Stat label="Net cash flow" value={<Money cents={income - expense} sign />} sub="Income − expenses" tone={income - expense < 0 ? 'neg' : undefined} />
        <Stat label="Income this month" value={money(income)} onClick={() => ui.go('finances', 'income')} />
        <Stat label="Spent this month" value={money(expense)} onClick={() => ui.go('finances', 'expenses')} />
      </div>
      {d.settings.modules.investments && (
        <Card className="mt-2 p-4" onClick={() => ui.go('finances', 'investments')}>
          <div className="flex justify-between text-[13px]">
            <span className="text-muted">Moved to investments this month</span>
            <span className="num">{money(contributionsBetween(d, m0, today))}</span>
          </div>
          <p className="mt-1 text-[12px] text-faint">
            {unlinked ? `${money(unlinked)} as capital transfers (not spending). ` : ''}Contributions linked to an expense are counted once, as that expense.
          </p>
        </Card>
      )}
      <p className="mt-3 px-1 text-[12px] leading-relaxed text-faint">
        Manual profit entries are a separate record from income and expenses. They are never added together.
      </p>

      <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('recurring')}>Add</button>}>Recurring</SectionTitle>
      {d.recurring.length === 0 ? (
        <Card><Empty title="No recurring templates" body="Add rent, subscriptions or paychecks. They’re reminders only and never count until you confirm a payment." /></Card>
      ) : (
        <List>
          {due.map(({ r, date, confirmed }) => (
            <Row key={r.id + date}>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.openSheet('recurring', { id: r.id })}>
                <span className="block truncate text-[15px]">{r.party}</span>
                <span className="block text-[12px] text-faint">{confirmed ? 'Confirmed' : date < today ? `Was due ${shortDate(date)}` : `Due ${relativeDay(date)}`} · {catName(d.settings, r.type, r.category)}</span>
              </button>
              <span className={cx('num text-[15px]', r.type === 'expense' ? 'text-ink' : 'text-accent')}>{money(r.amount)}</span>
              {!confirmed && (
                <Button size="sm" variant="secondary" onClick={() => ui.openSheet('tx', { type: r.type, recurringId: r.id, prefill: { type: r.type, amount: r.amount, party: r.party, category: r.category, scope: r.scope, paymentMethod: r.paymentMethod, date } })}>
                  Confirm
                </Button>
              )}
            </Row>
          ))}
          {d.recurring.filter((r) => !r.active).map((r) => (
            <Row key={r.id} onClick={() => ui.openSheet('recurring', { id: r.id })}>
              <span className="flex-1 text-[15px] text-faint">{r.party}</span>
              <span className="text-[12px] text-faint">Paused</span>
            </Row>
          ))}
        </List>
      )}

      <SectionTitle>Recent records</SectionTitle>
      {recent.length === 0 ? (
        <Card><Empty title="No financial records yet" body="Use the + button to log profit, income, expenses or investments." /></Card>
      ) : (
        <List>
          {recent.map((r) => (
            <Row key={r.kind + r.id} onClick={() => ui.openSheet(r.kind === 'profit' ? 'profit' : r.kind === 'inv' ? 'inv-event' : 'tx', { id: r.id })}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{r.title}</span>
                <span className="block text-[12px] text-faint">{relativeDay(r.date)} · {r.kind === 'profit' ? 'Profit entry' : r.kind === 'inv' ? 'Investment' : r.kind === 'income' ? 'Income' : 'Expense'}</span>
              </span>
              <Money cents={r.amount} sign={r.kind !== 'inv'} className={cx('text-[15px]', r.kind === 'income' && 'text-accent')} />
            </Row>
          ))}
        </List>
      )}
    </div>
  );
}

/** Recurring templates due in the last 14 days or next 14 days, with whether each was confirmed. */
function dueRecurring(d: Data, today: DateKey) {
  const out: { r: Data['recurring'][number]; date: DateKey; confirmed: boolean }[] = [];
  for (const r of d.recurring.filter((x) => x.active)) {
    const dates = recurringDates(r, addDays(today, -14), addDays(today, 14));
    for (const dt of dates) {
      const confirmed = d.transactions.some((t) => t.recurringId === r.id && Math.abs(diffDays(t.date, dt)) <= 3);
      if (confirmed && dt < addDays(today, -3)) continue;
      out.push({ r, date: dt, confirmed });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 10);
}

/* ---------------------------------------------------------------- profit */

function Profit() {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const today = todayKey();
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<'30' | '90' | '365'>('30');
  const calc = s.profitMode === 'calculated';
  const P = (from: DateKey, to: DateKey) => profitBetween(d, from, to);
  const allDates = calc ? d.transactions.filter((t) => t.scope === 'business').map((t) => t.date) : d.profit.map((p) => p.date);
  const first = allDates.length ? allDates.reduce((a, b) => (a < b ? a : b)) : today;
  const days = range(addDays(today, -(Number(view) - 1)), today);
  const series: Point[] = days.map((k) => ({ label: shortDate(k), full: shortDate(k), value: profitOn(d, k) }));
  let run = 0;
  const cumulative: Point[] = days.map((k) => ({ label: shortDate(k), value: (run += profitOn(d, k) ?? 0) }));
  const byDay = new Map<DateKey, number>();
  for (const k of new Set(allDates)) byDay.set(k, profitOn(d, k) ?? 0);
  let best: [DateKey, number] | null = null;
  for (const [k, v] of byDay) if (!best || v > best[1]) best = [k, v];
  const m0 = startOfMonth(today);
  const monthTotal = P(m0, today);
  const elapsed = Number(today.slice(8));
  const recordedDays = [...byDay.keys()].filter((k) => k >= m0).length;
  const t1 = profitBetween(d, m0, today, s.profitTargetBasis);
  const t2 = profitBetween(d, m0, today, s.profitTarget2Basis);
  const sources = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of d.profit) m.set(p.source, (m.get(p.source) ?? 0) + p.amount);
    return [...m].map(([k, v]) => ({ key: k, label: k, value: v })).sort((a, b) => b.value - a.value);
  }, [d.profit]);
  const [srcFilter, setSrcFilter] = useState<string | null>(null);
  const entries = [...d.profit].filter((p) => !srcFilter || p.source === srcFilter).sort((a, b) => (a.date === b.date ? (a.time < b.time ? 1 : -1) : a.date < b.date ? 1 : -1));
  const basisLabel = (b: 'all' | 'pre' | 'post') => (b === 'all' ? 'all entries' : b === 'pre' ? 'pre-tax entries' : 'after-tax entries');

  return (
    <div>
      <Segmented
        value={s.profitMode}
        onChange={(v) => updateSettings({ profitMode: v })}
        options={[{ value: 'manual', label: 'Manual entries' }, { value: 'calculated', label: 'Calculated' }]}
      />
      <p className="mt-2 px-1 text-[12px] leading-relaxed text-faint">
        {calc ? 'Business income minus business expenses from your cash-flow records. Shown instead of manual entries, never added to them.' : 'Profit you record yourself. Separate from income and expense records.'}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Today" value={<Money cents={profitOn(d, today)} sign />} />
        <Stat label="Yesterday" value={<Money cents={profitOn(d, addDays(today, -1))} sign />} />
        <Stat label="This week" value={<Money cents={P(startOfWeek(today, s.weekStart), today)} sign />} />
        <Stat label="This month" value={<Money cents={monthTotal} sign />} />
        <Stat label="This year" value={<Money cents={P(startOfYear(today), today)} sign />} />
        <Stat label="All time" value={<Money cents={P(first, today)} sign />} sub={allDates.length ? `since ${shortDate(first)}` : undefined} />
        <Stat label="Avg per day (month)" value={money(Math.round(monthTotal / elapsed))} sub={`${elapsed} calendar days · ${recordedDays} with entries`} />
        <Stat label="Best day" value={best ? <Money cents={best[1]} sign /> : '—'} sub={best ? shortDate(best[0]) : 'No entries yet'} />
      </div>

      <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => setEditing(true)}>Edit targets</button>}>Monthly targets</SectionTitle>
      <Card className="space-y-4 p-4">
        {[
          { label: 'Online profit target', target: s.profitTarget, v: t1, basis: s.profitTargetBasis },
          { label: 'Secondary target', target: s.profitTarget2, v: t2, basis: s.profitTarget2Basis },
        ].filter((x) => x.target > 0).map((x) => (
          <div key={x.label}>
            <div className="mb-1.5 flex justify-between text-[13px]">
              <span>{x.label}</span>
              <span className="num text-muted"><Money cents={x.v} /> / {money(x.target, { whole: true })}</span>
            </div>
            <ProgressBar value={x.v / x.target} label={x.label} color={x.v < 0 ? 'rgb(var(--loss))' : undefined} />
            <div className="mt-1 text-[11px] text-faint">
              Counts {calc ? 'calculated business profit' : basisLabel(x.basis)}. {x.basis === 'post' && !calc ? 'ASCEND doesn’t calculate taxes; only amounts you marked as after-tax count.' : ''}
              {x.v < x.target ? ` ${money(x.target - x.v)} to go · ${daysInMonth(today) - elapsed} days left.` : ' Reached.'}
            </div>
          </div>
        ))}
        {s.profitTarget <= 0 && s.profitTarget2 <= 0 && <p className="text-[13px] text-faint">No targets set.</p>}
      </Card>

      <SectionTitle right={<Segmented size="sm" className="w-44" value={view} onChange={setView} options={[{ value: '30', label: '30d' }, { value: '90', label: '90d' }, { value: '365', label: '1y' }]} />}>Daily profit</SectionTitle>
      <Card className="p-3">
        {byDay.size === 0 ? <Empty title="No profit recorded" body="Log your first entry with the + button." /> : <BarSeries data={series} fmt={(n) => money(n)} yFmt={(n) => money(n, { compact: true, whole: true })} />}
      </Card>
      {s.showCumulative && byDay.size > 0 && (
        <>
          <SectionTitle>Cumulative ({view} days)</SectionTitle>
          <Card className="p-3"><LineSeries area data={cumulative} fmt={(n) => money(n)} yFmt={(n) => money(n, { compact: true, whole: true })} /></Card>
        </>
      )}
      <SectionTitle>Calendar</SectionTitle>
      <Card className="p-4">
        <Heatmap
          weekStart={s.weekStart}
          weeks={20}
          onSelect={(k) => { ui.setDate(k); ui.go('today'); }}
          cell={(k) => {
            const v = profitOn(d, k);
            if (v === null) return { level: null };
            const max = Math.max(1, ...[...byDay.values()].map(Math.abs));
            return { level: Math.abs(v) / max, negative: v < 0, zero: v === 0, label: money(v, { sign: true }) };
          }}
        />
      </Card>

      {!calc && sources.length > 0 && (
        <>
          <SectionTitle>By source (all time)</SectionTitle>
          <Card className="p-4"><RankBars rows={sources} fmt={(n) => money(n)} onSelect={(k) => setSrcFilter(srcFilter === k ? null : k)} /></Card>
        </>
      )}

      {!calc && (
        <>
          <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('profit')}>Add</button>}>
            Entries{srcFilter ? ` · ${srcFilter}` : ''}
          </SectionTitle>
          {entries.length === 0 ? (
            <Card><Empty title="No entries" /></Card>
          ) : (
            <List>
              {entries.slice(0, 200).map((p) => (
                <Row key={p.id} onClick={() => ui.openSheet('profit', { id: p.id })}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{p.source}</span>
                    <span className="block truncate text-[12px] text-faint">{shortDate(p.date)} · {p.taxBasis === 'pre' ? 'Pre-tax' : 'After tax'}{p.notes ? ` · ${p.notes}` : ''}</span>
                  </span>
                  <Money cents={p.amount} sign className={cx('text-[15px]', p.amount > 0 && 'text-accent')} />
                </Row>
              ))}
            </List>
          )}
        </>
      )}
      {editing && <TargetsSheet onClose={() => setEditing(false)} />}
    </div>
  );
}

function TargetsSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const s = d.settings;
  const [a, setA] = useState(centsToInput(s.profitTarget));
  const [b, setB] = useState(centsToInput(s.profitTarget2));
  const [ab, setAb] = useState(s.profitTargetBasis);
  const [bb, setBb] = useState(s.profitTarget2Basis);
  const ac = parseCents(a || '0');
  const bc = parseCents(b || '0');
  const basisOpts = [{ value: 'all', label: 'All entries' }, { value: 'pre', label: 'Pre-tax only' }, { value: 'post', label: 'After-tax only' }];
  return (
    <Sheet onClose={onClose} title="Profit targets" footer={<Button variant="primary" block size="lg" disabled={ac === null || bc === null} onClick={async () => { await updateSettings({ profitTarget: ac!, profitTarget2: bc!, profitTargetBasis: ab, profitTarget2Basis: bb }); onClose(); }}>Save</Button>}>
      <Field label="Monthly online profit target"><Input inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} /></Field>
      <Field label="Counts"><Select value={ab} onChange={(v) => setAb(v as typeof ab)} options={basisOpts} /></Field>
      <Field label="Secondary monthly target"><Input inputMode="decimal" value={b} onChange={(e) => setB(e.target.value)} /></Field>
      <Field label="Counts" hint="After-tax only counts entries you marked as after tax. Taxes are never estimated."><Select value={bb} onChange={(v) => setBb(v as typeof bb)} options={basisOpts} /></Field>
      <p className="mt-3 px-1 text-[12px] text-faint">Set a target to 0 to hide it.</p>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- income & expenses */

type Period = 'today' | 'week' | 'month' | 'year' | 'all';
function periodFor(p: Period, today: DateKey, weekStart: 0 | 1, earliest: DateKey) {
  switch (p) {
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: startOfWeek(today, weekStart), to: today };
    case 'month':
      return { from: startOfMonth(today), to: today };
    case 'year':
      return { from: startOfYear(today), to: today };
    case 'all':
      return { from: earliest, to: today };
  }
}

function TxPage({ type }: { type: 'income' | 'expense' }) {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const today = todayKey();
  const [period, setPeriod] = useState<Period>('month');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [scope, setScope] = useState<'all' | 'personal' | 'business'>('all');
  const all = d.transactions.filter((t) => t.type === type);
  const earliest = all.reduce((m, t) => (t.date < m ? t.date : m), today);
  const r = periodFor(period, today, s.weekStart, earliest);
  const inPeriod = all.filter((t) => t.date >= r.from && t.date <= r.to && (scope === 'all' || t.scope === scope));
  const filtered = inPeriod
    .filter((t) => !cat || t.category === cat)
    .filter((t) => !q || [t.party, t.description, catName(s, type, t.category), t.paymentMethod].some((x) => x.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (a.date === b.date ? (a.time < b.time ? 1 : -1) : a.date < b.date ? 1 : -1));
  const total = sum(filtered.map((t) => t.amount));
  const nDays = diffDays(r.from, r.to) + 1;
  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of inPeriod) m.set(t.category, (m.get(t.category) ?? 0) + t.amount);
    return [...m].map(([k, v]) => ({ key: k, label: catName(s, type, k), value: v, sub: fmtPct(v / Math.max(1, sum([...m.values()]))) })).sort((a, b) => b.value - a.value);
  }, [inPeriod, s, type]);
  const bySource = useMemo(() => {
    if (type !== 'income') return [];
    const m = new Map<string, number>();
    for (const t of inPeriod) m.set(t.party || 'Unspecified', (m.get(t.party || 'Unspecified') ?? 0) + t.amount);
    return [...m].map(([k, v]) => ({ key: k, label: k, value: v })).sort((a, b) => b.value - a.value);
  }, [inPeriod, type]);
  const trendDays = range(addDays(today, -29), today);
  const trend: Point[] = trendDays.map((k) => ({ label: shortDate(k), value: sum(all.filter((t) => t.date === k && (!cat || t.category === cat)).map((t) => t.amount)) || null }));
  const largest = [...filtered].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const label = type === 'expense' ? 'Spent' : 'Received';

  return (
    <div>
      <Segmented size="sm" value={period} onChange={setPeriod} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }, { value: 'all', label: 'All' }]} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat big label={`${label}${cat ? ` · ${catName(s, type, cat)}` : ''}`} value={money(total)} sub={`${filtered.length} record${filtered.length === 1 ? '' : 's'}`} />
        <Stat label="Average per day" value={money(Math.round(total / nDays))} sub={`over ${nDays} day${nDays === 1 ? '' : 's'}`} />
      </div>
      {type === 'expense' && period === 'month' && <BudgetSummary />}

      <SectionTitle>Last 30 days</SectionTitle>
      <Card className="p-3">
        {trend.every((p) => p.value === null) ? <Empty title={`No ${type === 'expense' ? 'expenses' : 'income'} in the last 30 days`} /> : <BarSeries data={trend} fmt={(n) => money(n)} yFmt={(n) => money(n, { compact: true, whole: true })} color={type === 'expense' ? C.neutral : C.accent} />}
      </Card>

      {byCat.length > 0 && (
        <>
          <SectionTitle>By category</SectionTitle>
          <Card className="p-4"><RankBars rows={byCat} fmt={(n) => money(n)} color={type === 'expense' ? C.neutral : C.accent} onSelect={(k) => setCat(cat === k ? null : k)} /></Card>
        </>
      )}
      {bySource.length > 0 && (
        <>
          <SectionTitle>By source</SectionTitle>
          <Card className="p-4"><RankBars rows={bySource} fmt={(n) => money(n)} onSelect={(k) => setQ(k === 'Unspecified' ? '' : k)} /></Card>
        </>
      )}
      {type === 'expense' && largest.length > 0 && (
        <>
          <SectionTitle>Largest</SectionTitle>
          <List>
            {largest.map((t) => <TxRow key={t.id} t={t} />)}
          </List>
        </>
      )}

      <SectionTitle right={<button type="button" className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('tx', { type })}><Plus size={14} /> Add</button>}>Records</SectionTitle>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
        <Input className="pl-10" placeholder={`Search ${type === 'expense' ? 'merchant, notes, category' : 'source, description'}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search records" />
      </div>
      <div className="mt-2">
        <ChipRow>
          <Chip active={!cat} onClick={() => setCat(null)}>All</Chip>
          {(type === 'expense' ? s.expenseCategories : s.incomeCategories).filter((c) => !c.archived).map((c) => (
            <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.name}</Chip>
          ))}
        </ChipRow>
        <ChipRow>
          {(['all', 'personal', 'business'] as const).map((x) => (
            <Chip key={x} active={scope === x} onClick={() => setScope(x)}>{x === 'all' ? 'Personal + business' : x[0].toUpperCase() + x.slice(1)}</Chip>
          ))}
        </ChipRow>
      </div>
      <div className="mt-2">
        {filtered.length === 0 ? (
          <Card><Empty title="No records match" body={all.length ? 'Try another period or filter.' : `Log your first ${type} with the + button.`} /></Card>
        ) : (
          <List>{filtered.slice(0, 300).map((t) => <TxRow key={t.id} t={t} />)}</List>
        )}
      </div>
    </div>
  );
}

function TxRow({ t }: { t: Transaction }) {
  const d = useData();
  const ui = useUI();
  return (
    <Row onClick={() => ui.openSheet('tx', { id: t.id })}>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 truncate text-[15px]">
          {t.party || catName(d.settings, t.type, t.category)}
          {t.receiptId && <Paperclip size={12} className="text-faint" />}
        </span>
        <span className="block truncate text-[12px] text-faint">
          {shortDate(t.date)} · {catName(d.settings, t.type, t.category)}
          {t.scope === 'business' ? ' · Business' : ''}
          {t.recurringId ? ' · Recurring' : ''}
          {d.investmentEvents.some((e) => e.linkedTxId === t.id) ? ' · Linked investment' : ''}
        </span>
      </span>
      <span className={cx('num text-[15px]', t.type === 'income' && 'text-accent')}>{t.type === 'income' ? '+' : ''}{money(t.amount)}</span>
    </Row>
  );
}

/* ---------------------------------------------------------------- budgets */

function BudgetSummary() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const budgets = d.settings.expenseCategories.filter((c) => c.budget);
  if (!budgets.length) return null;
  const total = sum(budgets.map((b) => b.budget!));
  const spent = txBetween(d, startOfMonth(today), today, 'expense', (t) => budgets.some((b) => b.id === t.category));
  return (
    <Card className="mt-2 p-4" onClick={() => ui.go('finances', 'budgets')}>
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span className="text-muted">Budgeted categories</span>
        <span className="num">{money(spent)} / {money(total, { whole: true })}</span>
      </div>
      <ProgressBar value={spent / total} color={spent > total ? 'rgb(var(--loss))' : undefined} label="Budget used" />
    </Card>
  );
}

function Budgets() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const [editing, setEditing] = useState<string | null>(null);
  const [val, setVal] = useState('');
  const m0 = startOfMonth(today);
  const elapsed = Number(today.slice(8)) / daysInMonth(today);
  return (
    <div>
      <p className="px-1 text-[13px] text-muted">Monthly budgets per expense category. {monthShort(today)} is {Math.round(elapsed * 100)}% through.</p>
      <List className="mt-3">
        {d.settings.expenseCategories.filter((c) => !c.archived).map((c) => {
          const spent = txBetween(d, m0, today, 'expense', (t) => t.category === c.id);
          return (
            <div key={c.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <button type="button" className="text-[15px]" onClick={() => { ui.go('finances', 'expenses'); }}>{c.name}</button>
                {editing === c.id ? (
                  <div className="flex gap-2">
                    <Input className="!min-h-[40px] !w-28" inputMode="decimal" autoFocus value={val} onChange={(e) => setVal(e.target.value)} placeholder="No budget" aria-label={`${c.name} budget`} />
                    <Button size="sm" variant="primary" onClick={async () => {
                      const cents = val.trim() ? parseCents(val) : null;
                      if (val.trim() && (cents === null || cents <= 0)) return ui.toast('Enter a positive amount', { tone: 'error' });
                      await updateSettings((s) => ({ expenseCategories: s.expenseCategories.map((x) => (x.id === c.id ? { ...x, budget: cents } : x)) }));
                      setEditing(null);
                    }}>Save</Button>
                  </div>
                ) : (
                  <button type="button" className="num text-[13px] text-muted" onClick={() => { setEditing(c.id); setVal(c.budget ? centsToInput(c.budget) : ''); }}>
                    {money(spent)}{c.budget ? ` / ${money(c.budget, { whole: true })}` : ' · Set budget'}
                  </button>
                )}
              </div>
              {c.budget ? (
                <>
                  <ProgressBar className="mt-2" value={spent / c.budget} color={spent > c.budget ? 'rgb(var(--loss))' : spent / c.budget > elapsed + 0.1 ? 'rgb(var(--warn))' : undefined} label={`${c.name} budget`} />
                  <div className="mt-1 text-[11px] text-faint">{spent > c.budget ? `${money(spent - c.budget)} over` : `${money(c.budget - spent)} left`}</div>
                </>
              ) : null}
            </div>
          );
        })}
      </List>
      <p className="mt-3 px-1 text-[12px] text-faint">Edit category names in Profile → Finance settings.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- investments */

function Investments() {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const today = todayKey();
  const m0 = startOfMonth(today);
  const stats = d.investments.map((i) => ({ inv: i, st: holdingStats(i, d.investmentEvents) }));
  const contributed = sum(stats.map((x) => x.st.contributed));
  const valued = stats.filter((x) => x.st.valuation && !x.inv.closed);
  const open = stats.filter((x) => !x.inv.closed && x.st.contributed > 0);
  const currentValue = sum(valued.map((x) => x.st.valuation!.amount));
  const unrealized = sum(valued.map((x) => x.st.unrealized ?? 0));
  const realized = sum(stats.filter((x) => x.inv.closed).map((x) => x.st.realized ?? 0));
  const returns = sum(stats.map((x) => x.st.returns));
  const thisMonth = contributionsBetween(d, m0, today);
  const plannedMonth = plannedFundingBetween(s, m0, endOfMonth(today));
  const plannedSoFar = plannedFundingBetween(s, m0, today);
  const monthly: Point[] = Array.from({ length: 6 }, (_, i) => addMonths(m0, i - 5)).map((mm) => ({ label: monthShort(mm), value: contributionsBetween(d, mm, endOfMonth(mm)) || null }));
  const [editPlan, setEditPlan] = useState(false);

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Total contributed" value={money(contributed)} />
        <Stat label="This month" value={money(thisMonth)} sub={`Planned so far: ${money(plannedSoFar.total)}`} />
        <Stat label="Recorded value" value={valued.length ? money(currentValue) : '—'} sub={`${valued.length} of ${open.length} open holdings valued`} />
        <Stat label="Unrealized" value={valued.length ? <Money cents={unrealized} sign /> : '—'} sub="Valued holdings only" tone={unrealized < 0 ? 'neg' : undefined} />
        <Stat label="Realized (closed)" value={stats.some((x) => x.inv.closed) ? <Money cents={realized} sign /> : '—'} />
        <Stat label="Returns received" value={money(returns)} />
      </div>

      <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => setEditPlan(true)}>Edit</button>}>Planned business funding</SectionTitle>
      <Card className="p-4">
        <div className="flex justify-between text-[14px]">
          <span>{money(s.plannedFunding.amount)} every {s.plannedFunding.everyDays} days</span>
          <span className="num text-muted">{plannedMonth.count}× this month = {money(plannedMonth.total)}</span>
        </div>
        <ProgressBar className="mt-2" value={plannedMonth.total ? thisMonth / plannedMonth.total : 0} label="Actual vs planned" />
        <p className="mt-1.5 text-[12px] text-faint">Actual contributions this month: {money(thisMonth)}. The plan is a target, not a record.</p>
      </Card>

      <SectionTitle>Monthly contributions</SectionTitle>
      <Card className="p-3">
        {monthly.every((m) => m.value === null) ? <Empty title="No contributions recorded" /> : <BarSeries data={monthly} fmt={(n) => money(n)} yFmt={(n) => money(n, { compact: true, whole: true })} color="#2dd4bf" />}
      </Card>

      <SectionTitle right={<div className="flex gap-3"><button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('inv-event')}>Record</button><button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('investment')}>New</button></div>}>Holdings</SectionTitle>
      {stats.length === 0 ? (
        <Card><Empty title="No investments yet" body="Track business funding, ads, equipment, education, stocks or ETFs. Values are only what you record." action={<Button variant="primary" onClick={() => ui.openSheet('investment')}>New investment</Button>} /></Card>
      ) : (
        <List>
          {stats.map(({ inv, st }) => (
            <Row key={inv.id} onClick={() => ui.go('finances', 'investments', inv.id)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{inv.name}{inv.closed ? <span className="text-faint"> · closed</span> : ''}</span>
                <span className="block truncate text-[12px] text-faint">
                  {s.investmentCategories.find((c) => c.id === inv.category)?.name} · {st.valuation ? `valued ${shortDate(st.valuation.date)}` : inv.closed ? 'closed' : 'no valuation'}
                </span>
              </span>
              <span className="text-right">
                <span className="num block text-[15px]">{money(st.valuation && !inv.closed ? st.valuation.amount : st.netInvested)}</span>
                <span className={cx('num block text-[12px]', (st.roi ?? 0) < 0 ? 'text-loss' : 'text-faint')}>{st.roi === null ? 'ROI —' : `ROI ${fmtPct(st.roi, 1)}`}</span>
              </span>
            </Row>
          ))}
        </List>
      )}
      <p className="mt-3 px-1 text-[12px] leading-relaxed text-faint">
        ROI = (recorded value + withdrawals + returns − contributions) ÷ contributions, only when a valuation exists or the holding is closed. Nothing is fetched or estimated. This is recordkeeping, not trading.
      </p>
      {editPlan && <PlanSheet onClose={() => setEditPlan(false)} />}
    </div>
  );
}

function PlanSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const p = d.settings.plannedFunding;
  const [amt, setAmt] = useState(centsToInput(p.amount));
  const [every, setEvery] = useState(String(p.everyDays));
  const [anchor, setAnchor] = useState(p.anchor);
  const c = parseCents(amt || '0');
  return (
    <Sheet onClose={onClose} title="Planned funding" footer={<Button variant="primary" block size="lg" disabled={c === null || !(Number(every) >= 1)} onClick={async () => { await updateSettings({ plannedFunding: { amount: c!, everyDays: Math.round(Number(every)), anchor } }); onClose(); }}>Save</Button>}>
      <Field label="Amount"><Input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></Field>
      <Field label="Every (days)"><Input inputMode="numeric" value={every} onChange={(e) => setEvery(e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="Starting from"><Input type="date" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} /></Field>
    </Sheet>
  );
}

function Holding({ id }: { id: string }) {
  const d = useData();
  const ui = useUI();
  const inv = d.investments.find((i) => i.id === id);
  if (!inv) return <Empty title="Investment not found" action={<Button onClick={() => ui.go('finances', 'investments')}>Back</Button>} />;
  const st = holdingStats(inv, d.investmentEvents);
  const events = d.investmentEvents.filter((e) => e.investmentId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div>
      <div className="flex items-center gap-1">
        <IconButton label="Back" onClick={() => ui.go('finances', 'investments')}><ChevronLeft size={20} /></IconButton>
        <h2 className="flex-1 truncate text-[20px] font-semibold">{inv.name}</h2>
        <Button size="sm" onClick={() => ui.openSheet('investment', { id })}>Edit</Button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Contributed" value={money(st.contributed)} />
        <Stat label="Withdrawn" value={money(st.withdrawn)} />
        <Stat label="Recorded value" value={st.valuation ? money(st.valuation.amount) : '—'} sub={st.valuation ? `as of ${shortDate(st.valuation.date)}` : 'No valuation recorded'} />
        <Stat label="Returns received" value={money(st.returns)} />
        <Stat label={inv.closed ? 'Realized' : 'Unrealized'} value={inv.closed ? <Money cents={st.realized} sign /> : st.unrealized === null ? '—' : <Money cents={st.unrealized} sign />} />
        <Stat label="ROI" value={fmtPct(st.roi, 1)} tone={(st.roi ?? 0) < 0 ? 'neg' : undefined} sub={st.roi === null ? 'Needs a valuation' : undefined} />
      </div>
      {inv.notes && <p className="mt-3 px-1 text-[13px] text-muted">{inv.notes}</p>}
      <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('inv-event', { investmentId: id })}>Record</button>}>History</SectionTitle>
      {events.length === 0 ? (
        <Card><Empty title="No records" /></Card>
      ) : (
        <List>
          {events.map((e) => (
            <Row key={e.id} onClick={() => ui.openSheet('inv-event', { id: e.id })}>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] capitalize">{e.type === 'valuation' ? 'Valuation' : e.type}</span>
                <span className="block truncate text-[12px] text-faint">{shortDate(e.date)}{e.linkedTxId ? ' · linked to expense' : ''}{e.notes ? ` · ${e.notes}` : ''}</span>
              </span>
              <span className={cx('num text-[15px]', e.type === 'withdrawal' && 'text-muted')}>{e.type === 'withdrawal' ? '−' : ''}{money(e.amount)}</span>
            </Row>
          ))}
        </List>
      )}
    </div>
  );
}

export function ReceiptThumb({ id }: { id?: string }) {
  const url = useAttachmentUrl(id);
  return url ? <img src={url} alt="Receipt" className="h-10 w-10 rounded-lg object-cover" /> : null;
}

