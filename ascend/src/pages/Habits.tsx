import { Archive, ChevronLeft, ChevronRight, Eye, EyeOff, FolderInput, Pencil, Pin, PinOff, Plus, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarSeries, LineSeries, type Point } from '../components/charts';
import { Heatmap } from '../components/Heatmap';
import { IconTile } from '../components/Icon';
import { categoryTree, descendants } from '../components/pickers';
import { SortableList } from '../components/Sortable';
import { Button, Card, Chip, ChipRow, Empty, IconButton, List, ProgressBar, Row, SectionTitle, Segmented, Select, Stat, cx } from '../components/ui';
import { db } from '../db/db';
import type { DateKey, Tracker, Workout } from '../db/types';
import { reorder } from '../lib/actions';
import { addDays, addMonths, monthShort, range, relativeDay, shortDate, startOfMonth, endOfMonth, startOfYear, todayKey } from '../lib/date';
import { activeSteps, anytimeTasks, goalProgress, isFinanceTracker, occurrencesOn, overdueTasks, sum, trackerDay, trackerEligible, upcomingTasks, type Data } from '../lib/metrics';
import { fmtPct } from '../lib/money';
import { nextOccurrence, recurrenceLabel, ruleOn, scheduleLabel, versionOn } from '../lib/schedule';
import { fmtNum } from '../lib/units';
import { formatValue, workoutTypeLabel } from '../sheets/LogSheets';
import { updateSettings, useData } from '../state/data';
import { useUI } from '../state/ui';
import { TaskRow, TrackerRow, fmtGoal } from './Today';

export default function Habits() {
  const ui = useUI();
  const [section, id] = ui.route.path;
  if (section === 'category' && id) return <CategoryView id={id} />;
  if (section === 'tracker' && id) return <TrackerView id={id} />;
  if (section === 'workouts') return <Workouts />;
  if (section === 'reading') return <Reading />;
  const tab = (['tasks', 'goals', 'trackers'].includes(section) ? section : 'categories') as 'categories' | 'tasks' | 'goals' | 'trackers';
  return (
    <div>
      <header className="pb-3 pt-4"><h1 className="text-[28px] font-bold tracking-tight">Habits</h1></header>
      <Segmented value={tab} onChange={(v) => ui.go('habits', ...(v === 'categories' ? [] : [v]))} options={[{ value: 'categories', label: 'Categories' }, { value: 'tasks', label: 'Tasks' }, { value: 'goals', label: 'Goals' }, { value: 'trackers', label: 'Trackers' }]} />
      <div className="mt-4">
        {tab === 'categories' && <CategoryBrowser />}
        {tab === 'tasks' && <TasksView />}
        {tab === 'goals' && <GoalsView />}
        {tab === 'trackers' && <TrackersManage />}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- completion stats */

export interface Consistency {
  scheduled: number;
  done: number;
  noEntry: number;
  excused: number;
  rate: number | null;
}

/** Done ÷ scheduled days over a range. Days with no entry are counted separately, not as failures. */
export function consistency(d: Data, t: Tracker, from: DateKey, to: DateKey): Consistency {
  let scheduled = 0, done = 0, noEntry = 0, excused = 0;
  for (const k of range(from, to)) {
    if (!trackerEligible(t, k, d)) continue;
    const dv = trackerDay(d, t, k);
    if (dv.status === 'excused') { excused++; continue; }
    scheduled++;
    if (dv.status === 'done') done++;
    else if (dv.status === 'none') noEntry++;
  }
  return { scheduled, done, noEntry, excused, rate: scheduled ? done / scheduled : null };
}

/* ---------------------------------------------------------------- categories */

function CategoryBrowser() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const [showArchived, setShowArchived] = useState(false);
  const tree = categoryTree(d.categories, { includeArchived: showArchived });
  const top = tree.filter((x) => x.depth === 0).map((x) => x.cat);
  const counts = (id: string) => {
    const ids = new Set([id, ...descendants(d.categories, id)]);
    const ts = d.trackers.filter((t) => ids.has(t.categoryId) && !t.archived);
    const due = ts.filter((t) => trackerEligible(t, today, d) && !isFinanceTracker(t));
    const done = due.filter((t) => trackerDay(d, t, today).status === 'done').length;
    const tasks = d.tasks.filter((t) => ids.has(t.categoryId) && !t.archived && !t.parentId && !(t.kind === 'once' && t.completedAt)).length;
    return { trackers: ts.length, due: due.length, done, tasks };
  };
  return (
    <div>
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[13px] text-muted">Drag or use arrows to reorder</span>
        <Button size="sm" variant="primary" onClick={() => ui.openSheet('category-edit')}><Plus size={15} /> Category</Button>
      </div>
      <SortableList
        items={top}
        onReorder={(ids) => reorder('categories', ids)}
        render={(c) => {
          const n = counts(c.id);
          const subs = tree.filter((x) => x.depth > 0 && descendants(d.categories, c.id).has(x.cat.id));
          return (
            <div>
              <button type="button" className="flex min-h-[56px] w-full items-center gap-3 text-left" onClick={() => ui.go('habits', 'category', c.id)}>
                <IconTile name={c.icon} color={c.color} size={36} />
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate text-[15px] font-medium', c.archived && 'text-faint')}>{c.name}{c.archived ? ' · archived' : ''}</span>
                  <span className="block truncate text-[12px] text-faint">{n.trackers} trackers · {n.tasks} open tasks{n.due ? ` · today ${n.done}/${n.due}` : ''}</span>
                </span>
              </button>
              {subs.length > 0 && (
                <div className="-mt-1 mb-2 ml-12 flex flex-wrap gap-1.5">
                  {subs.map(({ cat: s }) => (
                    <button key={s.id} type="button" onClick={() => ui.go('habits', 'category', s.id)} className="min-h-[32px] rounded-full bg-white/[0.05] px-3 text-[12px] text-muted">{s.name}</button>
                  ))}
                </div>
              )}
            </div>
          );
        }}
      />
      <button type="button" className="mt-3 min-h-[44px] px-1 text-[13px] text-faint" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Hide archived' : 'Show archived'}</button>
    </div>
  );
}

function CategoryView({ id }: { id: string }) {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const cat = d.idx.category.get(id);
  const [range30, setRange30] = useState<'30' | '90'>('30');
  if (!cat) return <div className="pt-16"><Empty title="Category not found" action={<Button onClick={() => ui.go('habits')}>Back</Button>} /></div>;
  const parent = cat.parentId ? d.idx.category.get(cat.parentId) : null;
  const subs = d.categories.filter((c) => c.parentId === id).sort((a, b) => a.order - b.order);
  const trackers = d.trackers.filter((t) => t.categoryId === id && !t.archived);
  const archivedTrackers = d.trackers.filter((t) => t.categoryId === id && t.archived);
  const ids = new Set([id, ...descendants(d.categories, id)]);
  const allTrackers = d.trackers.filter((t) => ids.has(t.categoryId) && !t.archived && !isFinanceTracker(t));
  const tasks = d.tasks.filter((t) => ids.has(t.categoryId) && !t.archived && !t.parentId);
  const openOnce = tasks.filter((t) => t.kind === 'once' && !t.completedAt);
  const recurring = tasks.filter((t) => t.kind === 'recurring');
  const completed = tasks.filter((t) => t.kind === 'once' && t.completedAt).sort((a, b) => (a.completedAt! < b.completedAt! ? 1 : -1));
  const recurringDone = d.taskEvents.filter((e) => e.status === 'done' && tasks.some((t) => t.id === e.taskId)).length;
  const goals = d.goals.filter((g) => ids.has(g.categoryId) && !g.archived);
  const n = Number(range30);
  const days = range(addDays(today, -(n - 1)), today);
  const daily: Point[] = days.map((k) => {
    let s = 0, dn = 0;
    for (const t of allTrackers) {
      if (!trackerEligible(t, k, d)) continue;
      const dv = trackerDay(d, t, k);
      if (dv.status === 'excused') continue;
      s++;
      if (dv.status === 'done') dn++;
    }
    return { label: shortDate(k), value: s ? Math.round((dn / s) * 100) : null };
  });
  const totals = allTrackers.map((t) => consistency(d, t, days[0], today));
  const sched = sum(totals.map((c) => c.scheduled));
  const done = sum(totals.map((c) => c.done));

  return (
    <div>
      <div className="flex items-center gap-1 pt-3">
        <IconButton label="Back" onClick={() => (parent ? ui.go('habits', 'category', parent.id) : ui.go('habits'))}><ChevronLeft size={22} /></IconButton>
        <span className="truncate text-[13px] text-faint">{parent ? parent.name : 'Categories'}</span>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <IconTile name={cat.icon} color={cat.color} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[24px] font-bold tracking-tight">{cat.name}</h1>
          {cat.archived && <span className="text-[12px] text-warn">Archived</span>}
        </div>
        <IconButton label="Edit category" onClick={() => ui.openSheet('category-edit', { id })}><Pencil size={18} /></IconButton>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat label="Completion" value={fmtPct(sched ? done / sched : null)} sub={`${done} of ${sched} scheduled`} />
        <Stat label="Tasks done" value={completed.length + recurringDone} sub="all time" />
        <Stat label="Open tasks" value={openOnce.length} />
      </div>

      {allTrackers.length > 0 && (
        <>
          <SectionTitle right={<Segmented size="sm" className="w-32" value={range30} onChange={setRange30} options={[{ value: '30', label: '30d' }, { value: '90', label: '90d' }]} />}>Daily completion %</SectionTitle>
          <Card className="p-3">
            {daily.every((p) => p.value === null) ? <Empty title="Nothing scheduled in this range" /> : <BarSeries data={daily} fmt={(v) => `${v}%`} color={cat.color} />}
          </Card>
        </>
      )}

      {subs.length > 0 && (
        <>
          <SectionTitle>Subcategories</SectionTitle>
          <SortableList items={subs} onReorder={(ids2) => reorder('categories', ids2)} render={(s) => (
            <button type="button" className="flex min-h-[52px] w-full items-center gap-3 text-left" onClick={() => ui.go('habits', 'category', s.id)}>
              <IconTile name={s.icon} color={s.color} size={32} />
              <span className={cx('flex-1 truncate text-[15px]', s.archived && 'text-faint')}>{s.name}</span>
              <ChevronRight size={16} className="text-faint" />
            </button>
          )} />
        </>
      )}

      <SectionTitle right={<div className="flex gap-3"><button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('category-edit', { parentId: id })}>+ Sub</button><button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('tracker-edit', { categoryId: id })}>+ Tracker</button></div>}>
        Trackers
      </SectionTitle>
      {trackers.length === 0 ? (
        <Card><Empty title="No trackers here" body="Any tracker type can live in any category." /></Card>
      ) : (
        <List>
          {trackers.map((t) => (
            <div key={t.id}>
              <TrackerRow t={t} date={ui.date} />
              <div className="flex gap-1 px-4 pb-2 pl-[64px] text-[12px]">
                <button type="button" className="min-h-[32px] text-faint" onClick={() => ui.go('habits', 'tracker', t.id)}>History</button>
                <span className="text-faint">·</span>
                <button type="button" className="min-h-[32px] text-faint" onClick={() => ui.openSheet('move', { kind: 'tracker', id: t.id })}>Move</button>
                <span className="text-faint">·</span>
                <span className="min-h-[32px] leading-[32px] text-faint">{scheduleLabel(versionOn(t, today).schedule)}</span>
              </div>
            </div>
          ))}
        </List>
      )}
      {archivedTrackers.length > 0 && <p className="mt-2 px-1 text-[12px] text-faint">{archivedTrackers.length} archived tracker(s). See Habits → Trackers.</p>}

      <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('task', { categoryId: id })}>+ Task</button>}>Tasks</SectionTitle>
      {openOnce.length + recurring.length === 0 ? (
        <Card><Empty title="No open tasks" /></Card>
      ) : (
        <List>
          {openOnce.map((t) => <TaskRow key={t.id} o={{ task: t, date: t.dueDate ?? today, shownOn: t.dueDate ?? today, status: 'open' }} />)}
          {recurring.map((t) => {
            const r = ruleOn(t, today);
            const next = nextOccurrence(t, addDays(today, -1));
            return (
              <Row key={t.id} onClick={() => ui.openSheet('task', { id: t.id })}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{t.title}</span>
                  <span className="block text-[12px] text-faint">{r ? recurrenceLabel(r.rule) : 'Ended'}{next ? ` · next ${relativeDay(next)}` : ''}</span>
                </span>
                <span className="text-[12px] text-faint">{d.taskEvents.filter((e) => e.taskId === t.id && e.status === 'done').length}× done</span>
              </Row>
            );
          })}
        </List>
      )}
      {completed.length > 0 && (
        <details className="mt-2">
          <summary className="min-h-[44px] cursor-pointer px-1 py-3 text-[13px] text-faint">Completed ({completed.length})</summary>
          <List>{completed.slice(0, 50).map((t) => <TaskRow key={t.id} o={{ task: t, date: t.dueDate ?? today, shownOn: t.dueDate ?? today, status: 'done' }} />)}</List>
        </details>
      )}

      <SectionTitle right={<button type="button" className="text-[13px] font-semibold text-accent" onClick={() => ui.openSheet('goal', { categoryId: id })}>+ Goal</button>}>Goals</SectionTitle>
      {goals.length === 0 ? <Card><Empty title="No goals" /></Card> : <GoalList goals={goals} />}
    </div>
  );
}

/* ---------------------------------------------------------------- tracker detail */

function TrackerView({ id }: { id: string }) {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const t = d.idx.tracker.get(id);
  const [span, setSpan] = useState<'30' | '90' | '365'>('30');
  const entries = useMemo(() => d.entries.filter((e) => e.trackerId === id).sort((a, b) => (a.ts < b.ts ? 1 : -1)), [d.entries, id]);
  if (!t) return <div className="pt-16"><Empty title="Tracker not found" action={<Button onClick={() => ui.go('habits')}>Back</Button>} /></div>;
  const cat = d.idx.category.get(t.categoryId);
  const ver = versionOn(t, today);
  const finance = isFinanceTracker(t);
  const n = Number(span);
  const days = range(addDays(today, -(n - 1)), today);
  const c = consistency(d, t, days[0], today);
  const series: Point[] = days.map((k) => {
    const dv = trackerDay(d, t, k);
    return { label: shortDate(k), value: dv.value === null ? null : t.kind === 'checklist' ? Math.round(dv.progress * 100) : dv.value };
  });
  const values = series.map((p) => p.value).filter((v): v is number => v !== null);
  const fmt = (v: number) => (t.kind === 'checklist' ? `${v}%` : t.kind === 'check' ? (v ? 'Done' : 'No') : formatValue(t, v));
  const pinned = d.settings.dashboard.some((x) => x.id === `tracker:${id}`);
  const maxVal = Math.max(1, ...values.map(Math.abs));
  const special: Record<string, () => void> = {
    workout: () => ui.go('habits', 'workouts'),
    reading: () => ui.go('habits', 'reading'),
    profit: () => ui.go('finances', 'profit'),
    income: () => ui.go('finances', 'income'),
    expense: () => ui.go('finances', 'expenses'),
    investment: () => ui.go('finances', 'investments'),
  };

  return (
    <div>
      <div className="flex items-center gap-1 pt-3">
        <IconButton label="Back" onClick={() => ui.back()}><ChevronLeft size={22} /></IconButton>
        <button type="button" className="truncate text-[13px] text-faint" onClick={() => cat && ui.go('habits', 'category', cat.id)}>{cat?.name}</button>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <IconTile name={t.icon} color={t.color} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[24px] font-bold tracking-tight">{t.name}</h1>
          <div className="text-[12px] text-faint">{scheduleLabel(ver.schedule)}{ver.target ? ` · target ${formatValue(t, ver.target)} / ${ver.targetPeriod}` : ''}{t.archived ? ' · archived' : t.hidden ? ' · hidden' : ''}</div>
        </div>
        <Button size="sm" variant="primary" onClick={() => ui.openSheet('tracker-log', { trackerId: id, date: ui.date })}>Log</Button>
      </div>

      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        <Button size="sm" onClick={() => ui.openSheet('tracker-edit', { id })}><Pencil size={14} /> Edit</Button>
        <Button size="sm" onClick={() => ui.openSheet('move', { kind: 'tracker', id })}><FolderInput size={14} /> Move</Button>
        <Button size="sm" onClick={() => updateSettings((s) => ({ dashboard: pinned ? s.dashboard.filter((x) => x.id !== `tracker:${id}`) : [...s.dashboard, { id: `tracker:${id}`, hidden: false }] }))}>
          {pinned ? <PinOff size={14} /> : <Pin size={14} />} {pinned ? 'Unpin' : 'Pin to Today'}
        </Button>
        <Button size="sm" onClick={() => db.trackers.update(id, { hidden: !t.hidden })}>{t.hidden ? <Eye size={14} /> : <EyeOff size={14} />} {t.hidden ? 'Show' : 'Hide'}</Button>
        <Button size="sm" onClick={async () => { await db.trackers.update(id, { archived: !t.archived }); ui.toast(t.archived ? 'Tracker restored' : 'Tracker archived. Its history is kept.'); }}><Archive size={14} /> {t.archived ? 'Restore' : 'Archive'}</Button>
        {t.system && special[t.system] && <Button size="sm" onClick={special[t.system]}>Open {t.name}</Button>}
      </div>

      <div className="mt-4">
        <Segmented size="sm" value={span} onChange={setSpan} options={[{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '1 year' }]} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {!finance && <Stat label="Consistency" value={fmtPct(c.rate)} sub={c.scheduled ? `${c.done} of ${c.scheduled} scheduled days` : 'Nothing scheduled'} />}
        {!finance && <Stat label="No entry" value={c.noEntry} sub={`days · ${c.excused} excused`} tone="muted" />}
        {t.kind !== 'check' && t.kind !== 'checklist' && values.length > 0 && (
          <>
            <Stat label={t.aggregation === 'sum' ? 'Total' : 'Average'} value={fmt(t.aggregation === 'sum' ? sum(values) : sum(values) / values.length)} sub={`${values.length} day${values.length === 1 ? '' : 's'} with entries`} />
            <Stat label="Best day" value={fmt(Math.max(...values))} />
          </>
        )}
      </div>

      <SectionTitle>Calendar</SectionTitle>
      <Card className="p-4">
        <Heatmap
          weekStart={d.settings.weekStart}
          weeks={20}
          color={t.color}
          onSelect={(k) => { ui.setDate(k); ui.go('today'); }}
          cell={(k) => {
            const dv = trackerDay(d, t, k);
            if (dv.status === 'excused') return { level: 0, excused: true, label: 'Excused' };
            if (dv.value === null) return { level: null };
            const lvl = t.kind === 'check' || t.kind === 'checklist' || ver.target ? dv.progress : Math.abs(dv.value) / maxVal;
            return { level: lvl, zero: dv.value === 0, negative: dv.value < 0, label: t.kind === 'checklist' ? `${dv.value}/${activeSteps(t).length} steps` : fmt(dv.value) };
          }}
        />
      </Card>

      {t.kind !== 'check' && values.length > 1 && (
        <>
          <SectionTitle>Trend</SectionTitle>
          <Card className="p-3">
            {d.settings.chartStyle === 'line' ? <LineSeries data={series} fmt={fmt} color={t.color} /> : <BarSeries data={series} fmt={fmt} color={t.color} target={ver.targetPeriod === 'day' ? ver.target : null} />}
          </Card>
        </>
      )}

      {t.versions.length > 1 && (
        <>
          <SectionTitle>Definition history</SectionTitle>
          <List>
            {[...t.versions].reverse().map((v) => (
              <Row key={v.from}>
                <span className="flex-1 text-[13px]">From {shortDate(v.from)}</span>
                <span className="text-[12px] text-faint">{scheduleLabel(v.schedule)}{v.target !== null ? ` · ${fmtNum(v.target)} ${v.unit} / ${v.targetPeriod}` : v.unit ? ` · ${v.unit}` : ''}</span>
              </Row>
            ))}
          </List>
        </>
      )}

      {!t.system || ['water', 'meals', 'skincare-am', 'skincare-pm', 'reading'].includes(t.system) ? (
        <>
          <SectionTitle>Entries</SectionTitle>
          {entries.length === 0 ? (
            <Card><Empty title="No entries yet" /></Card>
          ) : (
            <List>
              {entries.slice(0, 150).map((e) => (
                <Row key={e.id}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { ui.setDate(e.date); ui.openSheet('tracker-log', { trackerId: id, date: e.date }); }}>
                    <span className="block truncate text-[15px]">
                      {e.status === 'excused' ? 'Excused' : e.stepId ? activeSteps(t).concat(t.steps ?? []).find((s) => s.id === e.stepId)?.name ?? 'Step' : t.kind === 'check' ? 'Done' : formatValue(t, e.value, e.date)}
                      {e.minutes ? ` · ${e.minutes} min` : ''}
                    </span>
                    <span className="block truncate text-[12px] text-faint">{shortDate(e.date)} · {new Date(e.ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}{e.note ? ` · ${e.note}` : ''}</span>
                  </button>
                  <button type="button" className="min-h-[40px] px-2 text-[12px] text-loss" onClick={async () => { await db.entries.delete(e.id); ui.toast('Entry deleted', { undo: () => db.entries.add(e).then(() => undefined) }); }}>Delete</button>
                </Row>
              ))}
            </List>
          )}
        </>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- tasks */

function TasksView() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const [cat, setCat] = useState<string | null>(null);
  const inCat = (cid: string) => !cat || cid === cat || descendants(d.categories, cat).has(cid);
  const overdue = overdueTasks(d, today).filter((t) => inCat(t.categoryId));
  const todays = occurrencesOn(d, today).filter((o) => inCat(o.task.categoryId));
  const upcoming = upcomingTasks(d, today, 30).filter((x) => inCat(x.task.categoryId));
  const anytime = anytimeTasks(d).filter((t) => inCat(t.categoryId));
  const recurring = d.tasks.filter((t) => t.kind === 'recurring' && !t.archived && !t.parentId && inCat(t.categoryId));
  const completed = d.tasks.filter((t) => t.kind === 'once' && t.completedAt && !t.parentId && inCat(t.categoryId)).sort((a, b) => (a.completedAt! < b.completedAt! ? 1 : -1));
  const block = (title: string, children: React.ReactNode, tone?: string) => (
    <>
      <SectionTitle className={tone}>{title}</SectionTitle>
      <List>{children}</List>
    </>
  );
  return (
    <div>
      <div className="flex items-center justify-between">
        <Select className="flex-1" ariaLabel="Filter by category" value={cat ?? ''} onChange={(v) => setCat(v || null)} options={[{ value: '', label: 'All categories' }, ...categoryTree(d.categories).map((x) => ({ value: x.cat.id, label: '\u2003'.repeat(x.depth) + x.cat.name }))]} />
        <Button className="ml-2" variant="primary" onClick={() => ui.openSheet('task', { categoryId: cat ?? undefined })}><Plus size={16} /> Task</Button>
      </div>
      {overdue.length > 0 && block('Overdue', overdue.map((t) => <TaskRow key={t.id} o={{ task: t, date: t.dueDate!, shownOn: t.dueDate!, status: 'open' }} />))}
      {block('Today', todays.length ? todays.map((o) => <TaskRow key={o.task.id + o.date} o={o} />) : <p className="px-4 py-4 text-[14px] text-faint">Nothing due today.</p>)}
      {upcoming.length > 0 && block('Upcoming', upcoming.map(({ task, date }) => (
        <Row key={task.id} onClick={() => ui.openSheet('task', { id: task.id })}>
          <span className="flex-1 truncate text-[15px]">{task.title}</span>
          <span className="text-[12px] text-faint">{relativeDay(date)}</span>
        </Row>
      )))}
      {anytime.length > 0 && block('Anytime', anytime.map((t) => <TaskRow key={t.id} o={{ task: t, date: today, shownOn: today, status: 'open' }} />))}
      {recurring.length > 0 && block('Recurring', recurring.map((t) => {
        const r = ruleOn(t, today);
        const next = nextOccurrence(t, addDays(today, -1));
        return (
          <Row key={t.id} onClick={() => ui.openSheet('task', { id: t.id })}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{t.title}</span>
              <span className="block text-[12px] text-faint">{r ? recurrenceLabel(r.rule) : 'Ended'}{next ? ` · next ${relativeDay(next)}` : ''}</span>
            </span>
            <span className="text-[12px] text-faint">{d.taskEvents.filter((e) => e.taskId === t.id && e.status === 'done').length}× done</span>
          </Row>
        );
      }))}
      {completed.length > 0 && (
        <details className="mt-4">
          <summary className="min-h-[44px] cursor-pointer px-1 py-3 text-[13px] text-faint">Completed ({completed.length})</summary>
          <List>{completed.slice(0, 100).map((t) => <TaskRow key={t.id} o={{ task: t, date: t.dueDate ?? today, shownOn: t.dueDate ?? today, status: 'done' }} />)}</List>
        </details>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- goals */

function GoalList({ goals }: { goals: Data['goals'] }) {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  return (
    <div className="space-y-2">
      {goals.map((g) => {
        const p = goalProgress(d, g);
        const color = d.idx.category.get(g.categoryId)?.color;
        const left = g.deadline ? Math.ceil((new Date(g.deadline).getTime() - new Date(today).getTime()) / 86400000) : null;
        return (
          <Card key={g.id} className="p-4" onClick={() => ui.openSheet('goal', { id: g.id })}>
            <div className="flex items-start justify-between gap-2">
              <span className="text-[15px] font-medium">{g.title}</span>
              {g.completedAt ? <Trophy size={16} className="text-accent" /> : <span className="num text-[13px] text-muted">{Math.round(p.ratio * 100)}%</span>}
            </div>
            <div className="num mt-1 text-[12px] text-faint">
              {fmtGoal(g.isMoney, p.current, g.unit)} of {fmtGoal(g.isMoney, g.target, g.unit)}
              {left !== null ? (left >= 0 ? ` · ${left} days left` : ` · deadline passed`) : ''}
              {g.link.type !== 'manual' ? ' · linked' : ''}
            </div>
            <ProgressBar className="mt-2" value={p.ratio} color={color} label={g.title} />
            {g.milestones.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {g.milestones.map((m) => {
                  const hit = g.target >= g.startValue ? p.current >= m.value : p.current <= m.value;
                  return <span key={m.id} className={cx('rounded-full px-2.5 py-1 text-[11px]', hit ? 'bg-accent/20 text-accent' : 'bg-white/[0.05] text-faint')}>{m.label}</span>;
                })}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function GoalsView() {
  const d = useData();
  const ui = useUI();
  const [show, setShow] = useState<'active' | 'done' | 'archived'>('active');
  const goals = d.goals.filter((g) => (show === 'active' ? !g.archived && !g.completedAt : show === 'done' ? !!g.completedAt && !g.archived : g.archived));
  return (
    <div>
      <div className="flex gap-2">
        <Segmented className="flex-1" size="sm" value={show} onChange={setShow} options={[{ value: 'active', label: 'Active' }, { value: 'done', label: 'Achieved' }, { value: 'archived', label: 'Archived' }]} />
        <Button variant="primary" size="sm" onClick={() => ui.openSheet('goal')}><Plus size={15} /> Goal</Button>
      </div>
      <div className="mt-3">{goals.length ? <GoalList goals={goals} /> : <Card><Empty title={show === 'active' ? 'No active goals' : 'Nothing here'} body={show === 'active' ? 'Examples: monthly profit target, savings target, finish a book, finish a business task.' : undefined} /></Card>}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- tracker management */

function TrackersManage() {
  const d = useData();
  const ui = useUI();
  const [cat, setCat] = useState<string>('');
  const [archived, setArchived] = useState(false);
  const list = d.trackers.filter((t) => t.archived === archived && (!cat || t.categoryId === cat));
  return (
    <div>
      <div className="flex gap-2">
        <Select className="flex-1" ariaLabel="Filter by category" value={cat} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...categoryTree(d.categories, { includeArchived: true }).map((x) => ({ value: x.cat.id, label: '\u2003'.repeat(x.depth) + x.cat.name }))]} />
        <Button variant="primary" onClick={() => ui.openSheet('tracker-edit', { categoryId: cat || undefined })}><Plus size={16} /> New</Button>
      </div>
      <ChipRow>
        <Chip active={!archived} onClick={() => setArchived(false)}>Active</Chip>
        <Chip active={archived} onClick={() => setArchived(true)}>Archived</Chip>
        <Chip onClick={() => ui.go('habits', 'workouts')}>Workouts</Chip>
        <Chip onClick={() => ui.go('habits', 'reading')}>Reading</Chip>
      </ChipRow>
      <div className="mt-2">
        {list.length === 0 ? (
          <Card><Empty title={archived ? 'No archived trackers' : 'No trackers'} /></Card>
        ) : (
          <SortableList
            items={list}
            onReorder={(ids) => reorder('trackers', [...ids, ...d.trackers.filter((t) => !ids.includes(t.id)).map((t) => t.id)])}
            render={(t) => (
              <div className="flex items-center gap-3">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left" onClick={() => ui.go('habits', 'tracker', t.id)}>
                  <IconTile name={t.icon} color={t.color} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate text-[15px]', t.hidden && 'text-faint')}>{t.name}</span>
                    <span className="block truncate text-[12px] text-faint">{d.idx.category.get(t.categoryId)?.name} · {t.system ? 'Built-in' : t.kind}{t.hidden ? ' · hidden' : ''}{t.inScore && !isFinanceTracker(t) ? ' · in score' : ''}</span>
                  </span>
                </button>
                <button type="button" aria-label={t.hidden ? `Show ${t.name}` : `Hide ${t.name}`} className="icon-btn !h-10 !w-10" onClick={() => db.trackers.update(t.id, { hidden: !t.hidden })}>{t.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
            )}
          />
        )}
      </div>
      <p className="mt-3 px-1 text-[12px] text-faint">Hidden trackers stay in history and scores but leave Today. Archived trackers stop being scheduled; their history is kept.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- workouts */

function bestSet(w: Workout, name: string) {
  let best: { weight: number; reps: number } | null = null;
  for (const e of w.exercises) if (e.name.toLowerCase() === name.toLowerCase())
    for (const s of e.sets) if (s.weight !== undefined && (!best || s.weight > best.weight || (s.weight === best.weight && (s.reps ?? 0) > best.reps))) best = { weight: s.weight, reps: s.reps ?? 0 };
  return best;
}

function Workouts() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const ws = [...d.workouts].sort((a, b) => (a.date === b.date ? (a.time < b.time ? 1 : -1) : a.date < b.date ? 1 : -1));
  const training = ws.filter((w) => w.type !== 'rest');
  const names = useMemo(() => [...new Set(d.workouts.flatMap((w) => w.exercises.map((e) => e.name)))].sort(), [d.workouts]);
  const [ex, setEx] = useState(names[0] ?? '');
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(today, -7 * (11 - i)));
  const freq: Point[] = weeks.map((end) => ({ label: shortDate(addDays(end, -6)), value: training.filter((w) => w.date > addDays(end, -7) && w.date <= end).length }));
  const prog: Point[] = training.filter((w) => bestSet(w, ex)).reverse().map((w) => ({ label: shortDate(w.date), value: bestSet(w, ex)!.weight }));
  const prs = names.map((n) => {
    let best: { weight: number; reps: number; date: DateKey; unit: string } | null = null;
    for (const w of d.workouts) {
      const b = bestSet(w, n);
      const kg = (x: number, u: string) => (u === 'kg' ? x : x * 0.45359237);
      if (b && (!best || kg(b.weight, w.weightUnit) > kg(best.weight, best.unit))) best = { ...b, date: w.date, unit: w.weightUnit };
    }
    return { name: n, best };
  }).filter((x) => x.best && x.best.weight > 0);
  const t = d.trackers.find((x) => x.system === 'workout');
  const c30 = t ? consistency(d, t, addDays(today, -29), today) : null;
  const unitOf = training.find((w) => bestSet(w, ex))?.weightUnit ?? d.settings.weightUnit;

  return (
    <div>
      <div className="flex items-center gap-1 pt-3">
        <IconButton label="Back" onClick={() => ui.back()}><ChevronLeft size={22} /></IconButton>
        <h1 className="flex-1 text-[24px] font-bold tracking-tight">Workouts</h1>
        <Button size="sm" variant="primary" onClick={() => ui.openSheet('workout')}>Log</Button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Last 7 days" value={training.filter((w) => w.date > addDays(today, -7)).length} sub="sessions" />
        <Stat label="Last 30 days" value={training.filter((w) => w.date > addDays(today, -30)).length} sub="sessions" />
        <Stat label="Plan kept" value={fmtPct(c30?.rate ?? null)} sub={c30 ? `${c30.done}/${c30.scheduled} planned days` : ''} />
      </div>
      <p className="mt-2 px-1 text-[12px] text-faint">Logged recovery days count as keeping the plan. Edit training days on the Workout tracker.</p>
      <SectionTitle>Sessions per week</SectionTitle>
      <Card className="p-3">{training.length ? <BarSeries data={freq} fmt={(n) => `${n}`} color="#60a5fa" /> : <Empty title="No workouts yet" />}</Card>

      {names.length > 0 && (
        <>
          <SectionTitle>Exercise progression</SectionTitle>
          <Card className="p-3">
            <Select ariaLabel="Exercise" value={ex} onChange={setEx} options={names.map((n) => ({ value: n, label: n }))} />
            <div className="mt-3">{prog.length > 1 ? <LineSeries data={prog} fmt={(n) => `${fmtNum(n)} ${unitOf}`} color="#60a5fa" /> : <p className="py-6 text-center text-[13px] text-faint">Log this exercise with weight at least twice to see a trend.</p>}</div>
          </Card>
        </>
      )}
      {prs.length > 0 && (
        <>
          <SectionTitle>Personal records</SectionTitle>
          <List>
            {prs.map((p) => (
              <Row key={p.name}>
                <span className="flex-1 truncate text-[15px]">{p.name}</span>
                <span className="num text-[14px]">{fmtNum(p.best!.weight)} {p.best!.unit} × {p.best!.reps}</span>
                <span className="w-16 text-right text-[12px] text-faint">{shortDate(p.best!.date)}</span>
              </Row>
            ))}
          </List>
        </>
      )}
      <SectionTitle>History</SectionTitle>
      {ws.length === 0 ? (
        <Card><Empty title="No sessions" /></Card>
      ) : (
        <List>
          {ws.slice(0, 120).map((w) => (
            <Row key={w.id} onClick={() => ui.openSheet('workout', { id: w.id })}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{w.title}</span>
                <span className="block truncate text-[12px] text-faint">{shortDate(w.date)} · {workoutTypeLabel(w.type)}{w.minutes ? ` · ${w.minutes} min` : ''}{w.exercises.length ? ` · ${w.exercises.map((e) => e.name).join(', ')}` : ''}</span>
              </span>
            </Row>
          ))}
        </List>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- reading */

function Reading() {
  const d = useData();
  const ui = useUI();
  const today = todayKey();
  const t = d.trackers.find((x) => x.system === 'reading');
  const sessions = t ? d.entries.filter((e) => e.trackerId === t.id && e.status === 'done') : [];
  const month0 = startOfMonth(today);
  const monthPages = sum(sessions.filter((e) => e.date >= month0).map((e) => e.value));
  const monthMin = sum(sessions.filter((e) => e.date >= month0).map((e) => e.minutes ?? 0));
  const finishedYear = d.books.filter((b) => b.status === 'finished' && (b.finishDate ?? '') >= startOfYear(today)).length;
  const goal = d.settings.readingGoal;
  const months: Point[] = Array.from({ length: 6 }, (_, i) => addMonths(month0, i - 5)).map((m) => ({ label: monthShort(m), value: sum(sessions.filter((e) => e.date >= m && e.date <= endOfMonth(m)).map((e) => e.value)) || null }));
  const groups: [string, Data['books']][] = [
    ['Reading', d.books.filter((b) => b.status === 'reading')],
    ['Want to read', d.books.filter((b) => b.status === 'queued')],
    ['Paused', d.books.filter((b) => b.status === 'paused')],
    ['Finished', d.books.filter((b) => b.status === 'finished').sort((a, b) => ((a.finishDate ?? '') < (b.finishDate ?? '') ? 1 : -1))],
  ];
  return (
    <div>
      <div className="flex items-center gap-1 pt-3">
        <IconButton label="Back" onClick={() => ui.back()}><ChevronLeft size={22} /></IconButton>
        <h1 className="flex-1 text-[24px] font-bold tracking-tight">Reading</h1>
        <Button size="sm" onClick={() => ui.openSheet('book')}>Add book</Button>
        <Button size="sm" variant="primary" className="ml-2" onClick={() => ui.openSheet('reading')}>Log</Button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Pages this month" value={monthPages} sub={monthMin ? `${monthMin} min` : undefined} />
        <Stat label="Books this year" value={finishedYear} sub={goal.booksPerYear ? `goal ${goal.booksPerYear}` : undefined} />
        <Stat label="Today" value={sum(sessions.filter((e) => e.date === today).map((e) => e.value))} sub="pages" />
      </div>
      {goal.booksPerYear ? <ProgressBar className="mt-3" value={finishedYear / goal.booksPerYear} color="#a78bfa" label="Yearly book goal" /> : null}
      <p className="mt-2 px-1 text-[12px] text-faint">Daily page target lives on the Reading tracker; yearly book goal in Profile → Targets.</p>
      <SectionTitle>Pages by month</SectionTitle>
      <Card className="p-3">{months.some((m) => m.value) ? <BarSeries data={months} fmt={(n) => `${n} pages`} yFmt={(n) => `${n}`} color="#a78bfa" /> : <Empty title="No reading logged yet" />}</Card>
      {groups.map(([label, books]) =>
        books.length ? (
          <div key={label}>
            <SectionTitle>{label}</SectionTitle>
            <List>
              {books.map((b) => {
                const bs = sessions.filter((e) => e.bookId === b.id);
                return (
                  <Row key={b.id} onClick={() => ui.openSheet('book', { id: b.id })}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{b.title}</span>
                      <span className="block truncate text-[12px] text-faint">{b.author}{b.totalPages ? ` · p. ${b.currentPage}/${b.totalPages}` : ''} · {bs.length} sessions{b.finishDate ? ` · finished ${shortDate(b.finishDate)}` : ''}</span>
                      {b.totalPages > 0 && b.status !== 'finished' && <ProgressBar className="mt-1.5 !h-1" value={b.currentPage / b.totalPages} color="#a78bfa" />}
                    </span>
                  </Row>
                );
              })}
            </List>
          </div>
        ) : null,
      )}
      {d.books.length === 0 && <Card className="mt-4"><Empty title="Your library is empty" body="Add a book with its page count to track progress." action={<Button variant="primary" onClick={() => ui.openSheet('book')}>Add book</Button>} /></Card>}
    </div>
  );
}
