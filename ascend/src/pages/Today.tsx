import { AlertCircle, Calendar, Check, ChevronLeft, ChevronRight, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { IconTile } from '../components/Icon';
import { Card, Collapsible, Empty, IconButton, Money, ProgressBar, Ring, cx } from '../components/ui';
import { db } from '../db/db';
import type { DateKey, Tracker } from '../db/types';
import { addEntry, newEntry, setTaskDone, toggleCheck, toggleStep } from '../lib/actions';
import { addDays, greeting, longDate, relativeDay, startOfMonth, timeLabel, todayKey } from '../lib/date';
import {
  activeSteps, anytimeTasks, contributionsOn, dayScore, goalProgress, isFinanceTracker, manualProfitOn, moduleEnabledFor, occurrencesOn,
  overdueTasks, profitBetween, profitOn, trackerDay, trackerEligible, txOn, upcomingTasks, weekProgress, type Data, type Occurrence,
} from '../lib/metrics';
import { money } from '../lib/money';
import { versionOn } from '../lib/schedule';
import { fmtNum, waterLabel } from '../lib/units';
import { Bottle, formatValue, workoutTypeLabel } from '../sheets/LogSheets';
import { updateSettings, useData } from '../state/data';
import { useUI } from '../state/ui';

export default function Today() {
  const d = useData();
  const ui = useUI();
  const date = ui.date;
  const today = todayKey();
  const isToday = date === today;

  const cards = d.settings.dashboard.filter((c) => !c.hidden && cardEnabled(c.id, d));

  return (
    <div>
      <header className="flex items-start justify-between pb-2 pt-4">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-muted">{isToday ? `${greeting()}${d.settings.name ? ', ' + d.settings.name : ''}` : 'Viewing a past day'}</div>
          <button type="button" onClick={() => ui.openSheet('calendar')} className="mt-0.5 flex items-center gap-2 text-left">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight">{relativeDay(date)}</h1>
            <Calendar size={18} className="text-faint" />
          </button>
          <div className="text-[13px] text-faint">{longDate(date)}</div>
        </div>
        <div className="flex items-center">
          <IconButton label="Search" onClick={() => ui.openSheet('search')}><Search size={20} /></IconButton>
          <IconButton label="Previous day" onClick={() => ui.setDate(addDays(date, -1))}><ChevronLeft size={20} /></IconButton>
          <IconButton label="Next day" disabled={date >= today} onClick={() => ui.setDate(addDays(date, 1))}><ChevronRight size={20} /></IconButton>
        </div>
      </header>
      {!isToday && (
        <button type="button" onClick={() => ui.setDate(today)} className="mb-2 flex w-full items-center justify-between rounded-2xl bg-white/[0.05] px-4 py-3 text-[13px]">
          <span className="text-muted">You can view and edit everything recorded on this day.</span>
          <span className="shrink-0 pl-3 font-semibold text-accent">Today</span>
        </button>
      )}

      <div className="space-y-3">
        {cards.map((c) => (
          <DashCard key={c.id} id={c.id} date={date} />
        ))}
      </div>

      <div className="mt-6 flex justify-center">
        <button type="button" onClick={() => ui.go('profile', 'dashboard')} className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] text-faint">
          <SlidersHorizontal size={15} /> Customize dashboard
        </button>
      </div>
    </div>
  );
}

export function cardEnabled(id: string, d: Data): boolean {
  const m = d.settings.modules;
  switch (id) {
    case 'score':
      return m.score;
    case 'finance':
      return m.finance;
    case 'water':
      return m.water;
    case 'meals':
      return m.meals;
    case 'workout':
      return m.workouts;
    case 'reading':
      return m.reading;
    case 'skincare':
      return m.skincare;
    case 'journal':
      return m.journal;
    default:
      if (id.startsWith('tracker:')) {
        const t = d.idx.tracker.get(id.slice(8));
        return !!t && !t.archived && moduleEnabledFor(t, d.settings);
      }
      return true;
  }
}

export const CARD_LABELS: Record<string, string> = {
  score: 'Daily completion',
  finance: 'Money today',
  routine: 'Routine by category',
  water: 'Water',
  meals: 'Meals',
  workout: 'Workout',
  reading: 'Reading',
  skincare: 'Skincare',
  tasks: 'Tasks',
  goals: 'Goals',
  journal: 'Reflection',
};

function DashCard({ id, date }: { id: string; date: DateKey }) {
  switch (id) {
    case 'score':
      return <ScoreCard date={date} />;
    case 'finance':
      return <FinanceCard date={date} />;
    case 'routine':
      return <RoutineCard date={date} />;
    case 'water':
      return <WaterCard date={date} />;
    case 'meals':
      return <MealsCard date={date} />;
    case 'workout':
      return <WorkoutCard date={date} />;
    case 'reading':
      return <ReadingCard date={date} />;
    case 'skincare':
      return <SkincareCard date={date} />;
    case 'tasks':
      return <TasksCard date={date} />;
    case 'goals':
      return <GoalsCard />;
    case 'journal':
      return <JournalCard date={date} />;
    default:
      return id.startsWith('tracker:') ? <PinnedTracker id={id.slice(8)} date={date} /> : null;
  }
}

/* ---------------------------------------------------------------- score */

function ScoreCard({ date }: { date: DateKey }) {
  const d = useData();
  const [open, setOpen] = useState(false);
  const s = dayScore(d, date);
  const msg =
    s.reason === 'no-items' ? 'Nothing is scheduled for this day.' : s.reason === 'no-data' ? 'Nothing was recorded this day, so there’s no score.' : `${s.done} of ${s.total} scheduled items`;
  return (
    <Card className="p-4">
      <button type="button" className="flex w-full items-center gap-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Ring value={s.ratio} size={68} stroke={7} label={s.ratio === null ? 'No score' : `${Math.round(s.ratio * 100)} percent complete`}>
          <span className="num text-[17px] font-semibold">{s.ratio === null ? '—' : `${Math.round(s.ratio * 100)}%`}</span>
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-muted">Daily completion</div>
          <div className="mt-0.5 text-[15px]">{msg}</div>
          <div className="mt-0.5 text-[12px] text-faint">Habits and selected tasks. Money is tracked separately.</div>
        </div>
        <ChevronRight size={18} className={cx('text-faint transition', open && 'rotate-90')} />
      </button>
      {open && s.items.length > 0 && (
        <div className="mt-3 divide-y divide-line border-t border-line">
          {s.items.map((i) => (
            <div key={i.kind + i.id} className="flex min-h-[40px] items-center gap-2 text-[14px]">
              <span className={cx('flex h-5 w-5 items-center justify-center rounded-full', i.done ? 'bg-accent text-black' : 'border border-white/20')}>{i.done && <Check size={12} strokeWidth={3} />}</span>
              <span className={cx('flex-1', !i.done && 'text-muted')}>{i.name}</span>
              <span className="text-[11px] text-faint">{i.kind === 'task' ? 'Task' : ''}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------------------------------------------------------------- finance */

function FinanceCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const profit = profitOn(d, date);
  const income = txOn(d, date, 'income');
  const expense = txOn(d, date, 'expense');
  const inv = contributionsOn(d, date);
  const monthProfit = profitBetween(d, startOfMonth(date), date, d.settings.profitTargetBasis);
  const target = d.settings.profitTarget;
  const tile = (label: string, v: number | null, onClick: () => void, opts: { tone?: 'neg' } = {}) => (
    <button type="button" onClick={onClick} className="min-w-0 rounded-2xl bg-white/[0.04] p-3 text-left active:bg-white/[0.08]">
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cx('num mt-0.5 truncate text-[20px] font-semibold', v === null ? 'text-faint' : opts.tone === 'neg' && v > 0 ? 'text-ink' : v < 0 ? 'text-loss' : 'text-ink')}>
        {v === null ? '—' : money(v, { sign: label === 'Profit' })}
      </div>
    </button>
  );
  return (
    <Card className="p-3">
      <div className="flex items-center justify-between px-1 pb-2">
        <span className="text-[13px] font-medium text-muted">Money {relativeDay(date).toLowerCase() === 'today' ? 'today' : 'this day'}</span>
        <button type="button" className="text-[12px] text-faint" onClick={() => ui.go('finances')}>Details</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tile(d.settings.profitMode === 'calculated' ? 'Profit (calc.)' : 'Profit', profit, () => (d.settings.profitMode === 'manual' ? ui.openSheet('profit', { date }) : ui.go('finances', 'profit')))}
        {tile('Income', income, () => ui.openSheet('tx', { type: 'income', date }))}
        {tile('Expenses', expense, () => ui.openSheet('tx', { type: 'expense', date }), { tone: 'neg' })}
        {d.settings.modules.investments ? tile('Invested', inv, () => ui.openSheet('inv-event', { date })) : <div />}
      </div>
      {target > 0 && (
        <button type="button" className="mt-3 block w-full px-1 text-left" onClick={() => ui.go('finances', 'profit')}>
          <div className="mb-1.5 flex justify-between text-[12px]">
            <span className="text-muted">Monthly profit target</span>
            <span className="num text-muted"><Money cents={monthProfit} /> / {money(target, { whole: true })}</span>
          </div>
          <ProgressBar value={monthProfit / target} label="Monthly profit target" color={monthProfit < 0 ? 'rgb(var(--loss))' : undefined} />
        </button>
      )}
      {d.settings.profitMode === 'manual' && manualProfitOn(d, date) === null && date === todayKey() && (
        <p className="mt-2 px-1 text-[12px] text-faint">No profit recorded yet today.</p>
      )}
    </Card>
  );
}

/* ---------------------------------------------------------------- routine */

const SPECIAL = new Set(['water', 'meals', 'workout', 'reading', 'skincare-am', 'skincare-pm']);

function RoutineCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const collapsed = new Set(d.settings.collapsed);
  const groups = useMemo(() => {
    const out: { id: string; name: string; color: string; icon: string; trackers: Tracker[] }[] = [];
    for (const c of d.categories) {
      if (c.archived) continue;
      const ts = d.trackers.filter((t) => t.categoryId === c.id && !t.hidden && !isFinanceTracker(t) && !(t.system && SPECIAL.has(t.system) && d.settings.dashboard.some((x) => x.id === cardFor(t.system!) && !x.hidden)) && trackerEligible(t, date, d));
      if (!ts.length) continue;
      const parent = c.parentId ? d.idx.category.get(c.parentId) : null;
      out.push({ id: c.id, name: parent ? `${parent.name} › ${c.name}` : c.name, color: c.color, icon: c.icon, trackers: ts });
    }
    return out;
  }, [d, date]);
  const other = d.trackers.filter((t) => !t.archived && !t.hidden && !isFinanceTracker(t) && !trackerEligible(t, date, d) && moduleEnabledFor(t, d.settings) && !(t.system && SPECIAL.has(t.system)) && !d.idx.category.get(t.categoryId)?.archived);
  const toggle = (id: string) => updateSettings((s) => ({ collapsed: s.collapsed.includes(id) ? s.collapsed.filter((x) => x !== id) : [...s.collapsed, id] }));

  if (!groups.length && !other.length)
    return (
      <Card>
        <Empty title="No habits scheduled" body="Create trackers in any category and they’ll appear here on their scheduled days." action={<button type="button" className="text-[14px] font-semibold text-accent" onClick={() => ui.openSheet('tracker-edit')}>New tracker</button>} />
      </Card>
    );

  return (
    <div className="space-y-3">
      {groups.map((g) => {
        const done = g.trackers.filter((t) => trackerDay(d, t, date).status === 'done').length;
        return (
          <Collapsible
            key={g.id}
            title={g.name}
            open={!collapsed.has(g.id)}
            onToggle={() => toggle(g.id)}
            icon={<IconTile name={g.icon} color={g.color} size={30} />}
            right={<span className="num text-[13px] text-faint">{done}/{g.trackers.length}</span>}
          >
            <div className="divide-y divide-line">
              {g.trackers.map((t) => <TrackerRow key={t.id} t={t} date={date} />)}
            </div>
          </Collapsible>
        );
      })}
      {other.length > 0 && (
        <Collapsible title="Log any time" open={!collapsed.has('__other')} onToggle={() => toggle('__other')} right={<span className="text-[12px] text-faint">Not scheduled</span>}>
          <div className="divide-y divide-line">
            {other.map((t) => <TrackerRow key={t.id} t={t} date={date} />)}
          </div>
        </Collapsible>
      )}
    </div>
  );
}

function cardFor(sys: string) {
  return sys === 'skincare-am' || sys === 'skincare-pm' ? 'skincare' : sys === 'meals' ? 'meals' : sys;
}

/** One tracker with a one-tap action appropriate to its type. */
export function TrackerRow({ t, date }: { t: Tracker; date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const dv = trackerDay(d, t, date);
  const ver = versionOn(t, date);
  const wk = ver.targetPeriod === 'week' ? weekProgress(d, t, date) : null;
  const steps = activeSteps(t);
  const sub =
    dv.status === 'excused'
      ? 'Excused'
      : t.kind === 'checklist'
        ? `${dv.value ?? 0} of ${steps.length} steps`
        : t.kind === 'check'
          ? dv.status === 'done' ? 'Done' : 'Not done yet'
          : dv.value === null
            ? wk?.target ? `${formatValue(t, wk.value, date)} of ${formatValue(t, wk.target, date)} this week` : ver.target ? `Target ${formatValue(t, ver.target, date)}` : 'No entry'
            : `${formatValue(t, dv.value, date)}${ver.target && ver.targetPeriod === 'day' ? ` of ${formatValue(t, ver.target, date)}` : ''}`;

  const action = async () => {
    if (t.kind === 'check') {
      const r = await toggleCheck(t, date);
      ui.toast(r.done ? `${t.name} done` : `${t.name} unmarked`, { undo: r.undo });
    } else if (t.kind === 'count' && (t.quickValues?.[0] ?? 1)) {
      const v = t.quickValues?.[0] ?? 1;
      const undo = await addEntry(newEntry(t, date, v));
      if (undo) ui.toast(`${t.name} +${fmtNum(v)}`, { undo });
    } else ui.openSheet('tracker-log', { trackerId: t.id, date });
  };
  const done = dv.status === 'done';
  return (
    <div className="flex min-h-[60px] items-center gap-3 px-4 py-2">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => ui.openSheet('tracker-log', { trackerId: t.id, date })}>
        <IconTile name={t.icon} color={t.color} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{t.name}</span>
          <span className={cx('block truncate text-[12px]', dv.status === 'excused' ? 'text-faint italic' : 'text-muted')}>{sub}</span>
          {ver.target && ver.targetPeriod === 'day' && t.kind !== 'check' && t.kind !== 'checklist' && dv.value !== null && <ProgressBar className="mt-1.5 !h-1" value={dv.progress} color={t.color} />}
        </span>
      </button>
      <button
        type="button"
        onClick={action}
        aria-label={t.kind === 'check' ? (done ? `Unmark ${t.name}` : `Mark ${t.name} done`) : t.kind === 'count' ? `Add to ${t.name}` : `Log ${t.name}`}
        className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90', done ? 'border-transparent text-black' : 'border-white/15 text-muted')}
        style={done ? { background: t.color } : undefined}
      >
        {done ? <Check size={20} strokeWidth={3} /> : t.kind === 'check' ? null : <Plus size={18} />}
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- modules */

function ModuleCard({ title, right, children, onClick }: { title: string; right?: ReactNode; children: ReactNode; onClick?: () => void }) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="text-[13px] font-medium text-muted" onClick={onClick} disabled={!onClick}>{title}</button>
        {right}
      </div>
      {children}
    </Card>
  );
}

function WaterCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const t = d.trackers.find((x) => x.system === 'water');
  if (!t || t.archived) return null;
  const unit = d.settings.waterUnit;
  const dv = trackerDay(d, t, date);
  const target = versionOn(t, date).target ?? 0;
  const total = dv.value ?? 0;
  const presets = unit === 'oz' ? [8, 16] : [250, 500];
  const add = async (amt: number) => {
    const ml = unit === 'oz' ? amt * 29.5735295625 : amt;
    const undo = await addEntry(newEntry(t, date, Math.round(ml * 10) / 10));
    if (undo) ui.toast(`Added ${waterLabel(ml, unit)}`, { undo });
  };
  return (
    <ModuleCard title="Water" onClick={() => ui.openSheet('water', { date })}>
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => ui.openSheet('water', { date })} aria-label="Open water log"><Bottle fill={target ? total / target : 0} small /></button>
        <div className="min-w-0 flex-1">
          <div className="num text-[24px] font-semibold leading-none">{waterLabel(total, unit)}</div>
          <div className="mt-1 text-[12px] text-muted">{target ? `${Math.round((total / target) * 100)}% of ${waterLabel(target, unit)}` : 'No target'}</div>
        </div>
        <div className="flex gap-2">
          {presets.map((p) => (
            <button key={p} type="button" onClick={() => add(p)} className="num flex h-11 min-w-[56px] items-center justify-center rounded-2xl bg-[#60a5fa]/15 px-2 text-[13px] font-semibold text-[#93c5fd] active:scale-95">
              +{p}
            </button>
          ))}
        </div>
      </div>
    </ModuleCard>
  );
}

function MealsCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const t = d.trackers.find((x) => x.system === 'meals');
  if (!t || t.archived) return null;
  const entries = d.idx.entries.get(t.id)?.get(date) ?? [];
  const steps = activeSteps(t);
  return (
    <ModuleCard title="Meals" right={<span className="num text-[13px] text-faint">{steps.filter((s) => entries.some((e) => e.stepId === s.id && e.status === 'done')).length}/{steps.length}</span>}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s) => {
          const e = entries.find((x) => x.stepId === s.id && x.status === 'done');
          return (
            <button key={s.id} type="button" onClick={() => ui.openSheet('meal', { date, stepId: s.id })} className={cx('min-h-[60px] rounded-2xl px-3 py-2 text-left transition active:scale-[0.97]', e ? 'bg-[#fbbf24]/15' : 'bg-white/[0.04]')}>
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-medium">{s.name}</span>
                {e && <Check size={15} className="text-[#fbbf24]" strokeWidth={3} />}
              </div>
              <div className="truncate text-[12px] text-faint">{e ? e.note || new Date(e.ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : s.detail ? timeLabel(s.detail) : 'Tap to log'}</div>
            </button>
          );
        })}
      </div>
    </ModuleCard>
  );
}

function WorkoutCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const t = d.trackers.find((x) => x.system === 'workout');
  const ws = d.idx.workouts.get(date) ?? [];
  const scheduled = t ? trackerEligible(t, date, d) : false;
  return (
    <ModuleCard title="Workout" onClick={() => ui.go('habits', 'workouts')} right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('workout', { date })}>Log</button>}>
      {ws.length === 0 ? (
        <p className="text-[14px] text-muted">{scheduled ? 'Training is planned for this day.' : 'No training planned. Recovery counts.'}</p>
      ) : (
        <div className="space-y-2">
          {ws.map((w) => (
            <button key={w.id} type="button" onClick={() => ui.openSheet('workout', { id: w.id })} className="flex w-full items-center justify-between rounded-2xl bg-white/[0.04] px-3 py-2.5 text-left">
              <span>
                <span className="block text-[15px] font-medium">{w.title}</span>
                <span className="block text-[12px] text-faint">{workoutTypeLabel(w.type)}{w.minutes ? ` · ${w.minutes} min` : ''}{w.exercises.length ? ` · ${w.exercises.length} exercises` : ''}</span>
              </span>
              <Check size={18} className="text-accent" />
            </button>
          ))}
        </div>
      )}
    </ModuleCard>
  );
}

function ReadingCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const t = d.trackers.find((x) => x.system === 'reading');
  if (!t || t.archived) return null;
  const dv = trackerDay(d, t, date);
  const minutes = dv.entries.reduce((s, e) => s + (e.minutes ?? 0), 0);
  const book = d.books.find((b) => b.status === 'reading');
  const target = versionOn(t, date).target;
  return (
    <ModuleCard title="Reading" onClick={() => ui.go('habits', 'reading')} right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('reading', { date })}>Log</button>}>
      <div className="flex items-baseline gap-2">
        <span className="num text-[24px] font-semibold">{dv.value ?? 0}</span>
        <span className="text-[13px] text-muted">pages{target ? ` of ${target}` : ''}{minutes ? ` · ${minutes} min` : ''}</span>
      </div>
      {target ? <ProgressBar className="mt-2" value={(dv.value ?? 0) / target} color={t.color} label="Reading target" /> : null}
      {book ? (
        <button type="button" onClick={() => ui.openSheet('reading', { date, bookId: book.id })} className="mt-3 block w-full text-left">
          <div className="flex justify-between text-[13px]">
            <span className="truncate">{book.title}</span>
            <span className="num shrink-0 pl-2 text-faint">{book.totalPages ? `${Math.round((book.currentPage / book.totalPages) * 100)}%` : `p. ${book.currentPage}`}</span>
          </div>
          {book.totalPages > 0 && <ProgressBar className="mt-1.5 !h-1" value={book.currentPage / book.totalPages} color={t.color} />}
        </button>
      ) : (
        <button type="button" className="mt-2 text-[13px] text-faint" onClick={() => ui.openSheet('book')}>Add the book you’re reading</button>
      )}
    </ModuleCard>
  );
}

function SkincareCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const routines = d.trackers.filter((t) => (t.system === 'skincare-am' || t.system === 'skincare-pm') && !t.archived);
  if (!routines.length) return null;
  return (
    <ModuleCard title="Skincare" onClick={() => ui.go('habits', 'category', routines[0].categoryId)}>
      <div className="space-y-3">
        {routines.map((t) => {
          const dv = trackerDay(d, t, date);
          const scheduled = trackerEligible(t, date, d);
          return (
            <div key={t.id}>
              <div className="mb-1.5 flex justify-between text-[13px]">
                <button type="button" className="font-medium" onClick={() => ui.openSheet('tracker-log', { trackerId: t.id, date })}>{t.name}</button>
                <span className="num text-faint">{scheduled ? `${dv.value ?? 0}/${activeSteps(t).length}` : 'Off today'}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeSteps(t).map((s) => {
                  const on = dv.entries.some((e) => e.stepId === s.id && e.status === 'done');
                  return (
                    <button key={s.id} type="button" aria-pressed={on} onClick={() => toggleStep(t, s.id, date)} className={cx('inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[13px] transition active:scale-95', on ? 'text-black' : 'bg-white/[0.06] text-muted')} style={on ? { background: t.color } : undefined}>
                      {on && <Check size={13} strokeWidth={3} />}
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </ModuleCard>
  );
}

/* ---------------------------------------------------------------- tasks */

export function TaskRow({ o, onDone }: { o: Pick<Occurrence, 'task' | 'date' | 'shownOn' | 'status'>; onDone?: () => void }) {
  const d = useData();
  const ui = useUI();
  const t = o.task;
  const done = o.status === 'done';
  const subs = d.tasks.filter((x) => x.parentId === t.id && !x.archived);
  const cat = d.idx.category.get(t.categoryId);
  return (
    <div className="px-4 py-2">
      <div className="flex min-h-[48px] items-center gap-3">
        <button
          type="button"
          aria-label={done ? `Reopen ${t.title}` : `Complete ${t.title}`}
          onClick={async () => {
            await setTaskDone(t, o.date, o.shownOn, !done);
            if (!done) ui.toast(`Completed “${t.title}”`, { undo: () => setTaskDone(t, o.date, o.shownOn, false) });
            onDone?.();
          }}
          className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', done ? 'border-transparent bg-accent text-black' : t.priority === 3 ? 'border-loss/70' : t.priority === 2 ? 'border-warn/70' : 'border-white/25')}
        >
          {done && <Check size={15} strokeWidth={3} />}
        </button>
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.openSheet('task', { id: t.id })}>
          <span className={cx('block truncate text-[15px]', done && 'text-faint line-through')}>{t.title}</span>
          <span className="block truncate text-[12px] text-faint">
            {cat?.name}
            {t.kind === 'recurring' ? ' · repeats' : ''}
            {o.shownOn !== o.date ? ` · moved from ${relativeDay(o.date)}` : ''}
            {subs.length ? ` · ${subs.filter((s) => s.completedAt).length}/${subs.length} subtasks` : ''}
          </span>
        </button>
        {!done && (
          <button type="button" className="min-h-[40px] shrink-0 px-1 text-[12px] text-faint" onClick={() => ui.openSheet('reschedule', { taskId: t.id, date: o.date })}>
            Move
          </button>
        )}
      </div>
      {subs.length > 0 && !done && (
        <div className="ml-10 space-y-0.5">
          {subs.map((s) => (
            <button key={s.id} type="button" className="flex min-h-[36px] w-full items-center gap-2 text-left text-[13px]" onClick={() => db.tasks.update(s.id, { completedAt: s.completedAt ? null : new Date().toISOString() })}>
              <span className={cx('flex h-4 w-4 items-center justify-center rounded-full border', s.completedAt ? 'border-transparent bg-accent text-black' : 'border-white/25')}>{s.completedAt && <Check size={10} strokeWidth={3} />}</span>
              <span className={cx(s.completedAt && 'text-faint line-through')}>{s.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TasksCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const occ = occurrencesOn(d, date);
  const overdue = date === today ? overdueTasks(d, today) : [];
  const upcoming = date === today ? upcomingTasks(d, today, 7) : [];
  const anytime = date === today ? anytimeTasks(d) : [];
  const empty = !occ.length && !overdue.length && !upcoming.length && !anytime.length;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[13px] font-medium text-muted">Tasks</span>
        <button type="button" className="min-h-[36px] text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('task', { dueDate: date })}>Add</button>
      </div>
      {empty && <p className="px-4 pb-4 pt-1 text-[14px] text-faint">No tasks for this day.</p>}
      {overdue.length > 0 && (
        <>
          <div className="mt-2 flex items-center gap-1.5 px-4 text-[12px] font-semibold text-warn"><AlertCircle size={13} /> Overdue</div>
          <div className="divide-y divide-line">{overdue.map((t) => <TaskRow key={t.id} o={{ task: t, date: t.dueDate!, shownOn: t.dueDate!, status: 'open' }} />)}</div>
        </>
      )}
      {occ.length > 0 && (
        <>
          <div className="mt-2 px-4 text-[12px] font-semibold text-faint">{relativeDay(date)}</div>
          <div className="divide-y divide-line">{occ.map((o) => <TaskRow key={o.task.id + o.date} o={o} />)}</div>
        </>
      )}
      {anytime.length > 0 && (
        <>
          <div className="mt-2 px-4 text-[12px] font-semibold text-faint">Anytime</div>
          <div className="divide-y divide-line">{anytime.slice(0, 5).map((t) => <TaskRow key={t.id} o={{ task: t, date: today, shownOn: today, status: 'open' }} />)}</div>
        </>
      )}
      {upcoming.length > 0 && (
        <>
          <div className="mt-2 px-4 text-[12px] font-semibold text-faint">Upcoming</div>
          <div className="divide-y divide-line pb-1">
            {upcoming.slice(0, 5).map(({ task, date: dd }) => (
              <button key={task.id} type="button" className="flex min-h-[48px] w-full items-center justify-between px-4 text-left" onClick={() => ui.openSheet('task', { id: task.id })}>
                <span className="truncate text-[14px]">{task.title}</span>
                <span className="shrink-0 pl-2 text-[12px] text-faint">{relativeDay(dd)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="h-2" />
    </Card>
  );
}

function GoalsCard() {
  const d = useData();
  const ui = useUI();
  const goals = d.goals.filter((g) => !g.archived && !g.completedAt).slice(0, 4);
  return (
    <ModuleCard title="Goals" onClick={() => ui.go('habits', 'goals')} right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('goal')}>Add</button>}>
      {goals.length === 0 ? (
        <p className="text-[14px] text-faint">No active goals. Set a measurable target like a monthly profit figure or a book to finish.</p>
      ) : (
        <div className="space-y-3">
          {goals.map((g) => {
            const p = goalProgress(d, g);
            return (
              <button key={g.id} type="button" className="block w-full text-left" onClick={() => ui.openSheet('goal', { id: g.id })}>
                <div className="mb-1.5 flex justify-between gap-2 text-[13px]">
                  <span className="truncate">{g.title}</span>
                  <span className="num shrink-0 text-faint">{fmtGoal(g.isMoney, p.current, g.unit)} / {fmtGoal(g.isMoney, g.target, g.unit)}</span>
                </div>
                <ProgressBar value={p.ratio} color={d.idx.category.get(g.categoryId)?.color} label={g.title} />
              </button>
            );
          })}
        </div>
      )}
    </ModuleCard>
  );
}

export const fmtGoal = (isMoney: boolean, v: number, unit: string) => (isMoney ? money(v, { whole: Math.abs(v) >= 100000 }) : `${fmtNum(v)}${unit ? ' ' + unit : ''}`);

function JournalCard({ date }: { date: DateKey }) {
  const d = useData();
  const ui = useUI();
  const j = d.idx.journal.get(date);
  return (
    <ModuleCard title="Reflection" right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('journal', { date })}>{j ? 'Edit' : 'Write'}</button>}>
      {j ? (
        <button type="button" className="block w-full space-y-1.5 text-left text-[14px]" onClick={() => ui.openSheet('journal', { date })}>
          {j.wentWell && <p><span className="text-faint">Went well · </span>{j.wentWell}</p>}
          {j.learned && <p><span className="text-faint">Learned · </span>{j.learned}</p>}
          {j.improve && <p><span className="text-faint">Improve · </span>{j.improve}</p>}
        </button>
      ) : (
        <p className="text-[14px] text-faint">What went well, what you learned, what you’d improve.</p>
      )}
    </ModuleCard>
  );
}

function PinnedTracker({ id, date }: { id: string; date: DateKey }) {
  const d = useData();
  const t = d.idx.tracker.get(id);
  if (!t) return null;
  return (
    <Card className="overflow-hidden">
      <TrackerRow t={t} date={date} />
    </Card>
  );
}

