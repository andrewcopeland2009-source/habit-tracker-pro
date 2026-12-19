import { ArrowDownLeft, ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Droplet, Dumbbell, LineChart, ListChecks, PenLine, Search, TrendingUp, Utensils } from 'lucide-react';
import { useMemo, useState } from 'react';
import { IconTile } from '../components/Icon';
import { Chip, ChipRow, Input, Sheet, cx } from '../components/ui';
import type { DateKey } from '../db/types';
import { addDays, addMonths, longDate, monthLabel, relativeDay, shortDate, startOfMonth, startOfWeek, todayKey } from '../lib/date';
import { dayScore, hasAnyRecord, moduleEnabledFor, occurrencesOn, trackerDay } from '../lib/metrics';
import { money } from '../lib/money';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { categoryTree } from '../components/pickers';
import { rescheduleOccurrence, setTaskDone } from '../lib/actions';
import { Button } from '../components/ui';

interface Base {
  onClose: () => void;
}

/* ---------------------------------------------------------------- quick log */

export function QuickLogSheet({ onClose }: Base) {
  const d = useData();
  const ui = useUI();
  const m = d.settings.modules;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const day = ui.date;
  const go = (name: string, props: Record<string, unknown> = {}) => {
    onClose();
    ui.openSheet(name, { date: day, ...props });
  };
  const actions = [
    m.finance && { k: 'profit', label: 'Profit', icon: LineChart, color: '#34d399', run: () => go('profit') },
    m.finance && { k: 'expense', label: 'Expense', icon: ArrowUpRight, color: '#f87171', run: () => go('tx', { type: 'expense' }) },
    m.finance && { k: 'income', label: 'Income', icon: ArrowDownLeft, color: '#34d399', run: () => go('tx', { type: 'income' }) },
    m.finance && m.investments && { k: 'inv', label: 'Investment', icon: TrendingUp, color: '#2dd4bf', run: () => go('inv-event') },
    m.water && { k: 'water', label: 'Water', icon: Droplet, color: '#60a5fa', run: () => go('water') },
    m.meals && { k: 'meal', label: 'Meal', icon: Utensils, color: '#fbbf24', run: () => go('meal') },
    m.workouts && { k: 'workout', label: 'Workout', icon: Dumbbell, color: '#60a5fa', run: () => go('workout') },
    m.reading && { k: 'reading', label: 'Reading', icon: BookOpen, color: '#a78bfa', run: () => go('reading') },
    { k: 'task', label: 'Task', icon: ListChecks, color: '#e5e7eb', run: () => go('task', { dueDate: day }) },
    m.journal && { k: 'journal', label: 'Journal', icon: PenLine, color: '#f0abfc', run: () => go('journal') },
  ].filter(Boolean) as { k: string; label: string; icon: typeof Check; color: string; run: () => void }[];

  const recent = d.settings.recent.trackers;
  const trackers = d.trackers
    .filter((t) => !t.archived && moduleEnabledFor(t, d.settings) && !['profit', 'income', 'expense', 'investment'].includes(t.system ?? ''))
    .filter((t) => !cat || t.categoryId === cat)
    .filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || d.idx.category.get(t.categoryId)?.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      const ra = recent.indexOf(a.id);
      const rb = recent.indexOf(b.id);
      return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb) || a.order - b.order;
    });
  const tasks = occurrencesOn(d, day).filter((o) => o.status === 'open' && (!cat || o.task.categoryId === cat) && (!q || o.task.title.toLowerCase().includes(q.toLowerCase())));

  return (
    <Sheet onClose={onClose} title={day === todayKey() ? 'Log' : `Log for ${shortDate(day)}`} tall>
      {!q && !cat && (
        <div className="mt-1 grid grid-cols-4 gap-2">
          {actions.map((a) => (
            <button key={a.k} type="button" onClick={a.run} className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/[0.05] active:bg-white/[0.1]">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: a.color + '22', color: a.color }}>
                <a.icon size={19} />
              </span>
              <span className="text-[12px] font-medium">{a.label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="relative mt-4">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
        <Input className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search trackers and tasks" aria-label="Search trackers and tasks" />
      </div>
      <div className="mt-2">
        <ChipRow>
          <Chip active={!cat} onClick={() => setCat(null)}>All</Chip>
          {categoryTree(d.categories).filter((x) => x.depth === 0 || d.trackers.some((t) => t.categoryId === x.cat.id)).map(({ cat: c }) => (
            <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.name}</Chip>
          ))}
        </ChipRow>
      </div>
      <div className="mt-2 divide-y divide-line">
        {trackers.map((t) => {
          const dv = trackerDay(d, t, day);
          return (
            <button key={t.id} type="button" className="flex min-h-[56px] w-full items-center gap-3 px-1 text-left" onClick={() => go('tracker-log', { trackerId: t.id })}>
              <IconTile name={t.icon} color={t.color} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{t.name}</span>
                <span className="block truncate text-[12px] text-faint">{d.idx.category.get(t.categoryId)?.name}</span>
              </span>
              {dv.status === 'done' && <Check size={18} className="text-accent" />}
            </button>
          );
        })}
        {tasks.map((o) => (
          <button key={o.task.id + o.date} type="button" className="flex min-h-[56px] w-full items-center gap-3 px-1 text-left" onClick={async () => { await setTaskDone(o.task, o.date, o.shownOn, true); ui.toast(`Completed “${o.task.title}”`, { undo: () => setTaskDone(o.task, o.date, o.shownOn, false) }); onClose(); }}>
            <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-white/[0.06] text-muted"><ListChecks size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{o.task.title}</span>
              <span className="block text-[12px] text-faint">Tap to complete</span>
            </span>
          </button>
        ))}
        {!trackers.length && !tasks.length && <p className="py-6 text-center text-[13px] text-faint">Nothing matches.</p>}
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- search */

interface Hit {
  key: string;
  title: string;
  sub: string;
  run: () => void;
}

export function SearchSheet({ onClose }: Base) {
  const d = useData();
  const ui = useUI();
  const [q, setQ] = useState('');
  const hits = useMemo<{ group: string; items: Hit[] }[]>(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const has = (...xs: (string | undefined)[]) => xs.some((x) => x?.toLowerCase().includes(s));
    const open = (name: string, props: Record<string, unknown>) => () => { onClose(); ui.openSheet(name, props); };
    const nav = (...path: string[]) => () => { onClose(); ui.go(path[0] as 'habits', ...path.slice(1)); };
    const catName = (id: string) => d.idx.category.get(id)?.name ?? '';
    const expName = (id: string) => [...d.settings.expenseCategories, ...d.settings.incomeCategories].find((c) => c.id === id)?.name ?? id;
    const out: { group: string; items: Hit[] }[] = [
      { group: 'Categories', items: d.categories.filter((c) => has(c.name)).map((c) => ({ key: c.id, title: c.name, sub: c.archived ? 'Archived' : 'Category', run: nav('habits', 'category', c.id) })) },
      { group: 'Trackers', items: d.trackers.filter((t) => has(t.name)).map((t) => ({ key: t.id, title: t.name, sub: catName(t.categoryId), run: nav('habits', 'tracker', t.id) })) },
      { group: 'Tasks', items: d.tasks.filter((t) => has(t.title, t.notes)).map((t) => ({ key: t.id, title: t.title, sub: `${catName(t.categoryId)}${t.dueDate ? ' · ' + shortDate(t.dueDate) : ''}${t.completedAt ? ' · done' : ''}`, run: open('task', { id: t.id }) })) },
      { group: 'Goals', items: d.goals.filter((g) => has(g.title)).map((g) => ({ key: g.id, title: g.title, sub: 'Goal', run: open('goal', { id: g.id }) })) },
      { group: 'Profit', items: d.profit.filter((p) => has(p.source, p.notes)).sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => ({ key: p.id, title: `${money(p.amount, { sign: true })} · ${p.source}`, sub: shortDate(p.date), run: open('profit', { id: p.id }) })) },
      { group: 'Income & expenses', items: d.transactions.filter((t) => has(t.party, t.description, expName(t.category), t.paymentMethod)).sort((a, b) => (a.date < b.date ? 1 : -1)).map((t) => ({ key: t.id, title: `${t.type === 'expense' ? '−' : '+'}${money(t.amount)} · ${t.party || expName(t.category)}`, sub: `${shortDate(t.date)} · ${expName(t.category)}`, run: open('tx', { id: t.id }) })) },
      { group: 'Investments', items: d.investments.filter((i) => has(i.name, i.notes)).map((i) => ({ key: i.id, title: i.name, sub: 'Investment', run: nav('finances', 'investments', i.id) })) },
      { group: 'Books', items: d.books.filter((b) => has(b.title, b.author)).map((b) => ({ key: b.id, title: b.title, sub: b.author, run: open('book', { id: b.id }) })) },
      { group: 'Workouts', items: d.workouts.filter((w) => has(w.title, w.notes, ...w.exercises.map((e) => e.name))).sort((a, b) => (a.date < b.date ? 1 : -1)).map((w) => ({ key: w.id, title: w.title, sub: shortDate(w.date), run: open('workout', { id: w.id }) })) },
      { group: 'Journal', items: d.journal.filter((j) => has(j.wentWell, j.learned, j.improve)).sort((a, b) => (a.date < b.date ? 1 : -1)).map((j) => ({ key: j.date, title: [j.wentWell, j.learned, j.improve].find((x) => x.toLowerCase().includes(s))?.slice(0, 80) ?? '', sub: longDate(j.date), run: open('journal', { date: j.date }) })) },
      { group: 'Notes', items: d.entries.filter((e) => e.note && e.status === 'done' && has(e.note)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 30).map((e) => ({ key: e.id, title: e.note!, sub: `${d.idx.tracker.get(e.trackerId)?.name ?? ''} · ${shortDate(e.date)}`, run: () => { onClose(); ui.setDate(e.date); ui.go('today'); } })) },
    ];
    return out.filter((g) => g.items.length).map((g) => ({ ...g, items: g.items.slice(0, 30) }));
  }, [q, d, ui, onClose]);

  return (
    <Sheet onClose={onClose} title="Search" tall>
      <div className="relative mt-1">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
        <Input autoFocus className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Records, tasks, categories, trackers" aria-label="Search" />
      </div>
      {q.trim().length >= 2 && !hits.length && <p className="py-8 text-center text-[13px] text-faint">No results for “{q}”.</p>}
      {q.trim().length < 2 && <p className="py-8 text-center text-[13px] text-faint">Type at least two characters.</p>}
      {hits.map((g) => (
        <div key={g.group} className="mt-4">
          <div className="px-1 text-[12px] font-semibold uppercase tracking-wider text-faint">{g.group}</div>
          <div className="mt-1 divide-y divide-line">
            {g.items.map((h) => (
              <button key={h.key} type="button" className="block min-h-[52px] w-full px-1 py-2 text-left" onClick={h.run}>
                <span className="block truncate text-[15px]">{h.title}</span>
                <span className="block truncate text-[12px] text-faint">{h.sub}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- calendar */

export function CalendarSheet({ onClose }: Base) {
  const d = useData();
  const ui = useUI();
  const [month, setMonth] = useState(startOfMonth(ui.date));
  const first = startOfWeek(month, d.settings.weekStart);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const today = todayKey();
  const labels = Array.from({ length: 7 }, (_, i) => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][(i + d.settings.weekStart) % 7]);
  const pick = (k: DateKey) => {
    ui.setDate(k);
    ui.go('today');
    onClose();
  };
  return (
    <Sheet onClose={onClose} title="Choose a day">
      <div className="mt-1 flex items-center justify-between">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={18} /></button>
        <span className="text-[15px] font-semibold">{monthLabel(month)}</span>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={18} /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] text-faint">
        {labels.map((l, i) => <span key={i}>{l}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((k) => {
          const inMonth = k.slice(0, 7) === month.slice(0, 7);
          const sc = k <= today ? dayScore(d, k) : null;
          const any = k <= today && hasAnyRecord(d, k);
          return (
            <button
              key={k}
              type="button"
              onClick={() => pick(k)}
              aria-label={`${longDate(k)}${sc?.ratio != null ? `, ${Math.round(sc.ratio * 100)}% complete` : any ? ', has records' : ''}`}
              className={cx('flex aspect-square flex-col items-center justify-center rounded-xl text-[14px]', !inMonth && 'opacity-30', k === ui.date ? 'bg-ink text-black' : 'bg-white/[0.03]', k === today && k !== ui.date && 'ring-1 ring-accent')}
            >
              <span className="num">{Number(k.slice(8))}</span>
              <span className="mt-0.5 h-1 w-4 overflow-hidden rounded-full bg-white/10">
                {sc?.ratio != null ? <span className="block h-full bg-accent" style={{ width: `${sc.ratio * 100}%` }} /> : any ? <span className="block h-full w-1 bg-white/40" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex justify-between px-1 text-[12px] text-faint">
        <span>Bars show completion. A dot means records without a score.</span>
        <button type="button" className="text-accent" onClick={() => pick(today)}>{relativeDay(today)}</button>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- reschedule */

export function RescheduleSheet({ onClose, taskId, date }: Base & { taskId: string; date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const t = d.idx.task.get(taskId);
  const today = todayKey();
  const [custom, setCustom] = useState(addDays(today, 1));
  if (!t) return null;
  const move = async (to: DateKey) => {
    await rescheduleOccurrence(t, date, to);
    ui.toast(`Moved to ${relativeDay(to)}`);
    onClose();
  };
  return (
    <Sheet onClose={onClose} title={`Move “${t.title}”`}>
      <p className="px-1 text-[13px] text-muted">{t.kind === 'recurring' ? 'Only this occurrence moves. The schedule and past history stay the same.' : 'Changes the due date.'}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => move(today)} disabled={date === today}>Today</Button>
        <Button onClick={() => move(addDays(today, 1))}>Tomorrow</Button>
        <Button onClick={() => move(addDays(today, 7))}>In a week</Button>
        <Button onClick={() => move(addDays(today, 2))}>In 2 days</Button>
      </div>
      <div className="mt-3 flex gap-2">
        <Input type="date" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom date" />
        <Button variant="primary" disabled={!custom} onClick={() => move(custom)}>Move</Button>
      </div>
    </Sheet>
  );
}
