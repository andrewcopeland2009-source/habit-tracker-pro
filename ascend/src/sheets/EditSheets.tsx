import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { IconTile } from '../components/Icon';
import { CategorySelect, ColorPicker, IconPicker, descendants } from '../components/pickers';
import { Button, Chip, Field, Input, Segmented, Select, Sheet, TextArea, Toggle, cx, useSubmit } from '../components/ui';
import { addOnce, db } from '../db/db';
import type { Aggregation, Category, Goal, Recurrence, Schedule, Task, Tracker, TrackerKind } from '../db/types';
import { deleteCategoryMoving, saveTracker } from '../lib/actions';
import { WEEKDAYS, todayKey } from '../lib/date';
import { nowIso, uid } from '../lib/id';
import { centsToInput, parseCents } from '../lib/money';
import { currentVersion } from '../lib/schedule';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { DeleteBtn } from './FinanceSheets';
import { useFormId } from './common';

interface Base {
  onClose: () => void;
}

const KINDS: { value: TrackerKind; label: string; hint: string }[] = [
  { value: 'check', label: 'Yes / no', hint: 'Done or not done' },
  { value: 'count', label: 'Counter', hint: 'Times per day' },
  { value: 'quantity', label: 'Quantity', hint: 'An amount with a unit' },
  { value: 'duration', label: 'Duration', hint: 'Minutes and hours' },
  { value: 'currency', label: 'Currency', hint: 'Money amounts' },
  { value: 'rating', label: 'Rating', hint: '1 to 5' },
  { value: 'checklist', label: 'Checklist', hint: 'Multiple steps' },
];

const DEFAULT_AGG: Record<TrackerKind, Aggregation> = { check: 'count', count: 'sum', quantity: 'sum', duration: 'sum', currency: 'sum', rating: 'average', checklist: 'count' };

function WeekdayPicker({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {WEEKDAYS.map((w, i) => (
        <button key={w} type="button" aria-pressed={days.includes(i)} onClick={() => onChange(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())} className={cx('h-11 rounded-xl text-[12px] font-semibold', days.includes(i) ? 'bg-accent text-black' : 'bg-white/[0.06] text-muted')}>
          {w.slice(0, 2)}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- tracker builder */

export function TrackerEditSheet({ onClose, id, categoryId }: Base & { id?: string; categoryId?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.idx.tracker.get(id) : undefined;
  const cv = existing ? currentVersion(existing) : null;
  const formId = useFormId(id);
  const [name, setName] = useState(existing?.name ?? '');
  const [cat, setCat] = useState<string | null>(existing?.categoryId ?? categoryId ?? d.categories[0]?.id ?? null);
  const [icon, setIcon] = useState(existing?.icon ?? 'check');
  const [color, setColor] = useState(existing?.color ?? '#34d399');
  const [kind, setKind] = useState<TrackerKind>(existing?.kind ?? 'check');
  const [agg, setAgg] = useState<Aggregation>(existing?.aggregation ?? 'count');
  const [unit, setUnit] = useState(cv?.unit ?? '');
  const [target, setTarget] = useState(cv?.target != null ? (existing?.kind === 'currency' ? centsToInput(cv.target) : String(cv.target)) : '');
  const [period, setPeriod] = useState<'day' | 'week'>(cv?.targetPeriod ?? 'day');
  const [sched, setSched] = useState<Schedule>(cv?.schedule ?? { type: 'daily' });
  const [steps, setSteps] = useState(existing?.steps ?? [{ id: uid(), name: '' }]);
  const [reminder, setReminder] = useState(existing?.reminder ?? null);
  const [inScore, setInScore] = useState(existing?.inScore ?? true);
  const [quick, setQuick] = useState((existing?.quickValues ?? []).join(', '));
  const [effective, setEffective] = useState(todayKey());
  const [migrate, setMigrate] = useState('');
  const [showIcons, setShowIcons] = useState(!existing);
  const sys = existing?.system;
  const unitChanged = !!existing && cv?.unit !== unit;
  const targetNum = target === '' ? null : kind === 'currency' ? parseCents(target) : Number(target);
  const targetErr = target !== '' && (targetNum === null || !isFinite(targetNum) || targetNum <= 0) ? 'Enter a positive number' : null;
  const stepsErr = kind === 'checklist' && !steps.some((s) => s.name.trim() && !s.archived) ? 'Add at least one step' : null;
  const finance = sys === 'profit' || sys === 'income' || sys === 'expense' || sys === 'investment';

  const save = useSubmit(async () => {
    if (!name.trim() || !cat || targetErr || stepsErr) return;
    const maxOrder = Math.max(0, ...d.trackers.map((t) => t.order));
    const rec: Tracker = {
      id: formId,
      name: name.trim(),
      categoryId: cat,
      icon,
      color,
      kind,
      aggregation: kind === 'check' || kind === 'checklist' ? 'count' : agg,
      versions: existing?.versions ?? [],
      steps: kind === 'checklist' ? steps.filter((s) => s.name.trim()).map((s) => ({ ...s, name: s.name.trim() })) : existing?.steps,
      reminder,
      inScore: finance ? false : inScore,
      quickValues: quick.split(/[,\s]+/).map(Number).filter((n) => isFinite(n) && n > 0).slice(0, 6),
      order: existing?.order ?? maxOrder + 1,
      hidden: existing?.hidden ?? false,
      archived: existing?.archived ?? false,
      system: sys,
      createdAt: existing?.createdAt ?? nowIso(),
    };
    if (kind === 'duration' && rec.quickValues?.length === 0) rec.quickValues = [15, 30, 60];
    const factor = unitChanged && migrate ? Number(migrate) : null;
    await saveTracker(rec, { unit: kind === 'duration' ? 'min' : kind === 'currency' ? d.settings.currency : unit.trim(), target: targetNum, targetPeriod: period, schedule: sched }, existing ? effective : todayKey(), factor ? { factor } : null);
    ui.toast(existing ? 'Tracker saved' : 'Tracker created');
    onClose();
  });

  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit tracker' : 'New tracker'}
      tall
      footer={<Button variant="primary" block size="lg" disabled={!name.trim() || !cat || !!targetErr || !!stepsErr || save.busy} onClick={save.run}>Save tracker</Button>}
    >
      <div className="mt-1 flex items-center gap-3">
        <button type="button" aria-label="Choose icon" onClick={() => setShowIcons(!showIcons)}><IconTile name={icon} color={color} size={48} /></button>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tracker name" aria-label="Name" />
      </div>
      {showIcons && (
        <div className="mt-3 space-y-3 rounded-2xl bg-white/[0.03] p-3">
          <ColorPicker value={color} onChange={setColor} />
          <IconPicker value={icon} onChange={setIcon} color={color} />
        </div>
      )}
      <Field label="Category"><CategorySelect value={cat} onChange={setCat} /></Field>
      {!sys && (
        <Field label="Type" hint={KINDS.find((k) => k.value === kind)?.hint}>
          <Select value={kind} onChange={(v) => { setKind(v as TrackerKind); setAgg(DEFAULT_AGG[v as TrackerKind]); }} options={KINDS.map((k) => ({ value: k.value, label: k.label }))} />
        </Field>
      )}
      {existing && !sys && kind !== existing.kind && <p className="mt-2 px-1 text-[12px] text-warn">Changing the type keeps every past entry, but past values will be read as the new type.</p>}

      {kind === 'checklist' && (
        <Field label="Steps" error={stepsErr}>
          <div className="space-y-2">
            {steps.filter((s) => !s.archived).map((s) => (
              <div key={s.id} className="flex gap-2">
                <Input value={s.name} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))} placeholder="Step" aria-label="Step name" />
                <Input className="!w-32" value={s.detail ?? ''} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, detail: e.target.value } : x)))} placeholder={sys === 'meals' ? 'HH:MM' : 'Product'} aria-label="Detail" />
                <button type="button" aria-label="Remove step" className="icon-btn" onClick={() => setSteps(existing?.steps?.some((x) => x.id === s.id) ? steps.map((x) => (x.id === s.id ? { ...x, archived: true } : x)) : steps.filter((x) => x.id !== s.id))}>
                  <X size={16} />
                </button>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSteps([...steps, { id: uid(), name: '' }])}><Plus size={14} /> Add step</Button>
          </div>
        </Field>
      )}

      {(kind === 'count' || kind === 'quantity') && !sys && (
        <Field label="Unit"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. times, pages, km, glasses" /></Field>
      )}
      {unitChanged && (
        <Field label="Convert existing entries?" hint="Leave empty to keep old entries as recorded in the old unit. Enter a factor (e.g. 60 for hours → minutes) to rescale all past entries and targets.">
          <Input inputMode="decimal" value={migrate} onChange={(e) => setMigrate(e.target.value)} placeholder="Keep as recorded" />
        </Field>
      )}

      {(kind === 'count' || kind === 'quantity' || kind === 'duration' || kind === 'rating' || kind === 'currency') && (
        <Field label="How the day is summarized">
          <Select value={agg} onChange={(v) => setAgg(v as Aggregation)} options={[{ value: 'sum', label: 'Sum of entries' }, { value: 'latest', label: 'Latest value' }, { value: 'average', label: 'Average' }, { value: 'count', label: 'Number of entries' }]} />
        </Field>
      )}

      {!finance && (
        <>
          <Field label={`Target${kind === 'duration' ? ' (minutes)' : sys === 'water' ? ' (ml)' : ''}`} error={targetErr} hint={kind === 'check' || kind === 'checklist' ? 'Completion is the target.' : 'Optional.'}>
            {kind !== 'check' && kind !== 'checklist' && (
              <div className="flex gap-2">
                <Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="No target" />
                <Segmented className="w-44 shrink-0" value={period} onChange={setPeriod} options={[{ value: 'day', label: '/ day' }, { value: 'week', label: '/ week' }]} />
              </div>
            )}
          </Field>
          {period === 'week' && <p className="mt-1 px-1 text-[12px] text-faint">Weekly targets are shown as week progress and don’t count toward the daily score.</p>}
          <Field label="Schedule">
            <Select
              value={sched.type}
              onChange={(v) => setSched(v === 'weekdays' ? { type: 'weekdays', days: [1, 2, 3, 4, 5] } : v === 'interval' ? { type: 'interval', every: 2, anchor: todayKey() } : ({ type: v } as Schedule))}
              options={[{ value: 'daily', label: 'Every day' }, { value: 'weekdays', label: 'Selected weekdays' }, { value: 'interval', label: 'Every N days' }, { value: 'none', label: 'No schedule (log any time)' }]}
            />
          </Field>
          {sched.type === 'weekdays' && <div className="mt-2"><WeekdayPicker days={sched.days} onChange={(days) => setSched({ type: 'weekdays', days })} /></div>}
          {sched.type === 'interval' && (
            <div className="mt-2 flex items-center gap-2 text-[14px]">
              Every <Input className="!w-20" inputMode="numeric" value={sched.every} onChange={(e) => setSched({ ...sched, every: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} /> days from
              <Input type="date" value={sched.anchor} onChange={(e) => e.target.value && setSched({ ...sched, anchor: e.target.value })} />
            </div>
          )}
          <div className="mt-3"><Toggle checked={inScore} onChange={setInScore} label="Counts toward daily score" description="Only on scheduled days. Excused days are left out." /></div>
        </>
      )}

      {(kind === 'count' || kind === 'quantity' || kind === 'duration') && sys !== 'water' && (
        <Field label="Quick-add values" hint="Comma separated, shown as one-tap buttons.">
          <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder={kind === 'duration' ? '15, 30, 60' : '1, 5, 10'} />
        </Field>
      )}

      <div className="mt-3">
        <Toggle checked={!!reminder?.enabled} onChange={(v) => setReminder(v ? { enabled: true, time: reminder?.time ?? '20:00' } : null)} label="Reminder" description="Shown while ASCEND is open or recently used. See Profile → Reminders." />
        {reminder?.enabled && <Input type="time" value={reminder.time} onChange={(e) => setReminder({ enabled: true, time: e.target.value })} aria-label="Reminder time" />}
      </div>

      {existing && (
        <Field label="Changes to target, unit or schedule apply from" hint="Earlier days keep the definition they were recorded under.">
          <Input type="date" value={effective} onChange={(e) => e.target.value && setEffective(e.target.value)} />
        </Field>
      )}
      {sys && <p className="mt-4 px-1 text-[12px] text-faint">This is a built-in module. It can be renamed, moved and restyled; its logging screen stays specialized.</p>}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- category */

export function CategoryEditSheet({ onClose, id, parentId }: Base & { id?: string; parentId?: string | null }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.idx.category.get(id) : undefined;
  const formId = useFormId(id);
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? 'circle');
  const [color, setColor] = useState(existing?.color ?? '#34d399');
  const [parent, setParent] = useState<string | null>(existing ? existing.parentId : parentId ?? null);
  const blocked = existing ? new Set([existing.id, ...descendants(d.categories, existing.id)]) : new Set<string>();
  const save = useSubmit(async () => {
    if (!name.trim()) return;
    if (parent && blocked.has(parent)) return ui.toast('A category can’t be placed inside itself', { tone: 'error' });
    const siblings = d.categories.filter((c) => c.parentId === parent);
    const rec: Category = { id: formId, name: name.trim(), icon, color, parentId: parent, order: existing && existing.parentId === parent ? existing.order : Math.max(-1, ...siblings.map((c) => c.order)) + 1, archived: existing?.archived ?? false, createdAt: existing?.createdAt ?? nowIso() };
    if (existing) await db.categories.put(rec);
    else if (!(await addOnce(db.categories, rec))) return onClose();
    ui.toast(existing ? 'Category saved' : 'Category created');
    onClose();
  });
  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit category' : parentId ? 'New subcategory' : 'New category'}
      tall
      left={existing && <Button size="sm" variant="ghost" className="text-loss" onClick={() => { onClose(); ui.openSheet('category-delete', { id: existing.id }); }}>Delete</Button>}
      footer={<Button variant="primary" block size="lg" disabled={!name.trim() || save.busy} onClick={save.run}>Save</Button>}
    >
      <div className="mt-1 flex items-center gap-3">
        <IconTile name={icon} color={color} size={48} />
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" />
      </div>
      <Field label="Inside"><CategorySelect value={parent} onChange={setParent} exclude={blocked} allowNone /></Field>
      <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
      <Field label="Icon"><IconPicker value={icon} onChange={setIcon} color={color} /></Field>
      {existing && (
        <div className="mt-4">
          <Toggle checked={existing.archived} onChange={async (v) => { await db.categories.update(existing.id, { archived: v }); ui.toast(v ? 'Category archived. Its history is kept.' : 'Category restored'); onClose(); }} label="Archived" description="Hidden from Today and pickers. Nothing inside is deleted." />
        </div>
      )}
    </Sheet>
  );
}

export function CategoryDeleteSheet({ onClose, id }: Base & { id: string }) {
  const d = useData();
  const ui = useUI();
  const cat = d.idx.category.get(id);
  const blocked = new Set([id, ...descendants(d.categories, id)]);
  const firstOther = d.categories.find((c) => !blocked.has(c.id) && !c.archived);
  const [target, setTarget] = useState<string | null>(cat?.parentId ?? firstOther?.id ?? null);
  if (!cat) return null;
  const counts = {
    subs: d.categories.filter((c) => c.parentId === id).length,
    trackers: d.trackers.filter((t) => t.categoryId === id).length,
    tasks: d.tasks.filter((t) => t.categoryId === id).length,
    goals: d.goals.filter((g) => g.categoryId === id).length,
  };
  const hasContent = counts.subs + counts.trackers + counts.tasks + counts.goals > 0;
  return (
    <Sheet onClose={onClose} title={`Delete “${cat.name}”`}>
      <p className="mt-1 px-1 text-[14px] leading-relaxed text-muted">
        {hasContent
          ? `It holds ${counts.subs} subcategories, ${counts.trackers} trackers, ${counts.tasks} tasks and ${counts.goals} goals. Choose where they go. No records are deleted.`
          : 'This category is empty.'}
      </p>
      {hasContent && <Field label="Move contents to"><CategorySelect value={target} onChange={setTarget} exclude={blocked} /></Field>}
      <div className="mt-5 space-y-2">
        <Button block variant="danger" disabled={hasContent && !target} onClick={async () => {
          await deleteCategoryMoving(cat, target ?? cat.parentId ?? '');
          ui.toast(`“${cat.name}” deleted${hasContent ? ', contents moved' : ''}`);
          onClose();
          if (ui.route.path[1] === id) ui.go('habits');
        }}>
          {hasContent ? 'Move contents and delete' : 'Delete category'}
        </Button>
        <Button block onClick={async () => { await db.categories.update(cat.id, { archived: true }); ui.toast('Archived instead. Everything is kept.'); onClose(); }}>Archive instead</Button>
        <Button block variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- tasks */

export function TaskSheet({ onClose, id, categoryId, parentId, dueDate }: Base & { id?: string; categoryId?: string; parentId?: string; dueDate?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.idx.task.get(id) : undefined;
  const parent = parentId ? d.idx.task.get(parentId) : existing?.parentId ? d.idx.task.get(existing.parentId) : undefined;
  const formId = useFormId(id);
  const curRule = existing?.rules[existing.rules.length - 1];
  const [title, setTitle] = useState(existing?.title ?? '');
  const [cat, setCat] = useState<string | null>(existing?.categoryId ?? parent?.categoryId ?? categoryId ?? d.categories[0]?.id ?? null);
  const [kind, setKind] = useState<Task['kind']>(existing?.kind ?? 'once');
  const [due, setDue] = useState(existing?.dueDate ?? dueDate ?? '');
  const [rule, setRule] = useState<Recurrence>(curRule?.rule ?? { type: 'daily' });
  const [start, setStart] = useState(curRule?.from ?? todayKey());
  const [priority, setPriority] = useState<Task['priority']>(existing?.priority ?? 0);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [inScore, setInScore] = useState(existing?.inScore ?? false);
  const [subs, setSubs] = useState<string>('');
  const isSub = !!parent;

  const save = useSubmit(async () => {
    if (!title.trim() || !cat) return;
    let rules = existing?.rules ?? [];
    if (kind === 'recurring') {
      const changed = !curRule || JSON.stringify(curRule.rule) !== JSON.stringify(rule) || curRule.from !== start;
      if (changed) {
        // Keep earlier rules so past occurrences stay as they were; the new rule applies from its start date.
        const kept = rules.filter((r) => r.from < start).map((r, i, a) => (i === a.length - 1 ? { ...r, until: null } : r));
        rules = [...kept, { from: start, rule, until: null }];
      }
    }
    const rec: Task = {
      id: formId, title: title.trim(), categoryId: cat, parentId: parent?.id ?? null, notes: notes.trim(), priority, kind: isSub ? 'once' : kind,
      dueDate: kind === 'once' || isSub ? due || null : null, rules: kind === 'recurring' && !isSub ? rules : [], inScore: isSub ? false : inScore,
      order: existing?.order ?? Date.now() / 1e10, archived: existing?.archived ?? false, completedAt: existing?.completedAt ?? null, createdAt: existing?.createdAt ?? nowIso(),
    };
    if (existing) await db.tasks.put(rec);
    else if (!(await addOnce(db.tasks, rec))) return onClose();
    const subTitles = subs.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const [i, st] of subTitles.entries())
      await db.tasks.add({ ...rec, id: uid(), title: st, parentId: rec.id, kind: 'once', rules: [], inScore: false, notes: '', priority: 0, order: i, completedAt: null, dueDate: rec.dueDate, createdAt: nowIso() });
    ui.toast(existing ? 'Task saved' : 'Task added');
    onClose();
  });

  const subtasks = existing ? d.tasks.filter((t) => t.parentId === existing.id) : [];

  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit task' : isSub ? 'New subtask' : 'New task'}
      tall
      left={existing && <DeleteBtn label="Delete task" onDelete={async () => {
        const kids = d.tasks.filter((t) => t.parentId === existing.id);
        const evs = d.taskEvents.filter((e) => e.taskId === existing.id);
        await db.transaction('rw', db.tasks, db.taskEvents, async () => {
          await db.tasks.bulkDelete([existing.id, ...kids.map((k) => k.id)]);
          await db.taskEvents.bulkDelete(evs.map((e) => e.id));
        });
        ui.toast('Task deleted', { undo: async () => { await db.tasks.bulkAdd([existing, ...kids]); await db.taskEvents.bulkAdd(evs); } });
        onClose();
      }} />}
      footer={<Button variant="primary" block size="lg" disabled={!title.trim() || !cat || save.busy} onClick={save.run}>Save</Button>}
    >
      {isSub && <p className="px-1 text-[13px] text-muted">Subtask of “{parent!.title}”</p>}
      <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs doing?" autoFocus={!existing} /></Field>
      {!isSub && <Field label="Category"><CategorySelect value={cat} onChange={setCat} /></Field>}
      {!isSub && (
        <Field label="Type">
          <Segmented value={kind} onChange={setKind} options={[{ value: 'once', label: 'One-time' }, { value: 'recurring', label: 'Recurring' }]} />
        </Field>
      )}
      {(kind === 'once' || isSub) && (
        <Field label="Due date" hint="Optional. Tasks without a date show under Anytime.">
          <div className="flex gap-2">
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            {due && <Button variant="ghost" onClick={() => setDue('')}>Clear</Button>}
          </div>
        </Field>
      )}
      {kind === 'recurring' && !isSub && (
        <>
          <Field label="Repeats">
            <Select
              value={rule.type}
              onChange={(v) => setRule(v === 'weekdays' ? { type: 'weekdays', days: [1, 3, 5] } : v === 'weekly' ? { type: 'weekly', day: new Date().getDay() } : v === 'interval' ? { type: 'interval', every: 2, unit: 'week' } : { type: 'daily' })}
              options={[{ value: 'daily', label: 'Daily' }, { value: 'weekdays', label: 'Selected weekdays' }, { value: 'weekly', label: 'Weekly' }, { value: 'interval', label: 'Custom interval' }]}
            />
          </Field>
          {rule.type === 'weekdays' && <div className="mt-2"><WeekdayPicker days={rule.days} onChange={(days) => setRule({ type: 'weekdays', days })} /></div>}
          {rule.type === 'weekly' && <div className="mt-2"><Select value={String(rule.day)} onChange={(v) => setRule({ type: 'weekly', day: Number(v) })} options={WEEKDAYS.map((w, i) => ({ value: String(i), label: w }))} /></div>}
          {rule.type === 'interval' && (
            <div className="mt-2 flex items-center gap-2 text-[14px]">
              Every <Input className="!w-20" inputMode="numeric" value={rule.every} onChange={(e) => setRule({ ...rule, every: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} />
              <Select className="flex-1" value={rule.unit} onChange={(v) => setRule({ ...rule, unit: v as 'day' })} options={[{ value: 'day', label: 'days' }, { value: 'week', label: 'weeks' }, { value: 'month', label: 'months' }]} />
            </div>
          )}
          <Field label={existing ? 'New schedule applies from' : 'Starting'} hint={existing ? 'Past occurrences and their history stay as they were.' : undefined}>
            <Input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
          </Field>
        </>
      )}
      <Field label="Priority">
        <div className="flex gap-2">
          {(['None', 'Low', 'Medium', 'High'] as const).map((p, i) => (
            <Chip key={p} active={priority === i} onClick={() => setPriority(i as Task['priority'])}>{p}</Chip>
          ))}
        </div>
      </Field>
      <Field label="Notes"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" /></Field>
      {!isSub && <div className="mt-3"><Toggle checked={inScore} onChange={setInScore} label="Include in daily score" description="On the days it’s scheduled." /></div>}
      {!isSub && (
        <Field label={existing ? `Add subtasks (${subtasks.length} existing)` : 'Subtasks'} hint="One per line.">
          <TextArea value={subs} onChange={(e) => setSubs(e.target.value)} placeholder={'Draft outline\nSend for review'} />
        </Field>
      )}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- goals */

export function GoalSheet({ onClose, id, categoryId }: Base & { id?: string; categoryId?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.goals.find((g) => g.id === id) : undefined;
  const formId = useFormId(id);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [cat, setCat] = useState<string | null>(existing?.categoryId ?? categoryId ?? d.categories[0]?.id ?? null);
  const [linkType, setLinkType] = useState<Goal['link']['type']>(existing?.link.type ?? 'manual');
  const [trackerId, setTrackerId] = useState(existing?.link.type === 'tracker' ? existing.link.trackerId : d.trackers[0]?.id ?? '');
  const [bookId, setBookId] = useState(existing?.link.type === 'book' ? existing.link.bookId : d.books[0]?.id ?? '');
  const linkedTracker = linkType === 'tracker' ? d.idx.tracker.get(trackerId) : undefined;
  const isMoney = linkType === 'profit' || linkType === 'savings' || linkedTracker?.kind === 'currency' || (linkType === 'manual' && (existing?.isMoney ?? false));
  const [money, setMoney] = useState(existing?.isMoney ?? false);
  const moneyMode = linkType === 'manual' ? money : isMoney;
  const fmtIn = (v: number) => (moneyMode ? centsToInput(v) : String(v));
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [startV, setStartV] = useState(existing ? fmtIn(existing.startValue) : '0');
  const [target, setTarget] = useState(existing ? fmtIn(existing.target) : '');
  const [current, setCurrent] = useState(existing ? fmtIn(existing.current) : '0');
  const [startDate, setStartDate] = useState(existing?.startDate ?? todayKey());
  const [deadline, setDeadline] = useState(existing?.deadline ?? '');
  const [milestones, setMilestones] = useState(existing?.milestones.map((m) => ({ ...m, raw: fmtIn(m.value) })) ?? []);
  const parse = (s: string) => (moneyMode ? parseCents(s, true) : s.trim() === '' ? null : isFinite(Number(s)) ? Number(s) : null);
  const tv = parse(target);
  const sv = parse(startV) ?? 0;
  const book = d.books.find((b) => b.id === bookId);

  const save = useSubmit(async () => {
    const tgt = linkType === 'book' ? book?.totalPages ?? 0 : tv;
    if (!title.trim() || !cat || tgt === null || tgt === sv) return;
    const link: Goal['link'] = linkType === 'tracker' ? { type: 'tracker', trackerId } : linkType === 'book' ? { type: 'book', bookId } : { type: linkType } as Goal['link'];
    const rec: Goal = {
      id: formId, title: title.trim(), categoryId: cat, unit: linkType === 'book' ? 'pages' : unit.trim(), isMoney: moneyMode, startValue: linkType === 'book' ? 0 : sv, target: tgt,
      current: parse(current) ?? 0, startDate, deadline: deadline || null,
      milestones: milestones.map((m) => ({ id: m.id, label: m.label.trim(), value: parse(m.raw) ?? 0 })).filter((m) => m.label),
      link, archived: existing?.archived ?? false, completedAt: existing?.completedAt ?? null, createdAt: existing?.createdAt ?? nowIso(),
    };
    if (existing) await db.goals.put(rec);
    else if (!(await addOnce(db.goals, rec))) return onClose();
    ui.toast(existing ? 'Goal saved' : 'Goal created');
    onClose();
  });

  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit goal' : 'New goal'}
      tall
      left={existing && <DeleteBtn label="Delete goal" onDelete={async () => { await db.goals.delete(existing.id); ui.toast('Goal deleted', { undo: () => db.goals.add(existing).then(() => undefined) }); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" disabled={!title.trim() || !cat || (linkType !== 'book' && (tv === null || tv === sv)) || (linkType === 'book' && !book?.totalPages) || save.busy} onClick={save.run}>Save goal</Button>}
    >
      <Field label="Goal"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Save $5,000" /></Field>
      <Field label="Category"><CategorySelect value={cat} onChange={setCat} /></Field>
      <Field label="Progress comes from">
        <Select
          value={linkType}
          onChange={(v) => setLinkType(v as Goal['link']['type'])}
          options={[
            { value: 'manual', label: 'I update it manually' },
            { value: 'tracker', label: 'A tracker (total since start date)' },
            { value: 'profit', label: 'Recorded profit since start date' },
            { value: 'savings', label: 'Net cash flow since start date' },
            { value: 'book', label: 'A book’s current page' },
          ]}
        />
      </Field>
      {linkType === 'tracker' && <Field label="Tracker"><Select value={trackerId} onChange={setTrackerId} options={d.trackers.filter((t) => !t.archived && t.kind !== 'check' && t.kind !== 'checklist').map((t) => ({ value: t.id, label: t.name }))} /></Field>}
      {linkType === 'book' && (d.books.length ? <Field label="Book"><Select value={bookId} onChange={setBookId} options={d.books.map((b) => ({ value: b.id, label: b.title }))} /></Field> : <p className="mt-2 px-1 text-[13px] text-muted">Add a book first in Habits → Reading.</p>)}
      {linkType === 'savings' && <p className="mt-2 px-1 text-[12px] text-faint">Income minus expenses minus unlinked investment contributions, from the records you log.</p>}
      {linkType === 'manual' && <div className="mt-2"><Toggle checked={money} onChange={setMoney} label="Money goal" /></div>}
      {linkType !== 'book' && (
        <>
          {!moneyMode && linkType === 'manual' && <Field label="Unit"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. lb, km, clients" /></Field>}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Starting value"><Input inputMode="decimal" value={startV} onChange={(e) => setStartV(e.target.value)} /></Field>
            <Field label="Target" error={target && tv === null ? 'Invalid' : tv !== null && tv === sv ? 'Must differ from start' : null}><Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
          </div>
          {linkType === 'manual' && <Field label="Current progress"><Input inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>}
        </>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start date"><Input type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} /></Field>
        <Field label="Deadline"><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
      </div>
      <Field label="Milestones">
        <div className="space-y-2">
          {milestones.map((m, i) => (
            <div key={m.id} className="flex gap-2">
              <Input value={m.label} onChange={(e) => setMilestones(milestones.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" aria-label="Milestone label" />
              <Input className="!w-28" inputMode="decimal" value={m.raw} onChange={(e) => setMilestones(milestones.map((x, j) => (j === i ? { ...x, raw: e.target.value } : x)))} placeholder="Value" aria-label="Milestone value" />
              <button type="button" aria-label="Remove milestone" className="icon-btn" onClick={() => setMilestones(milestones.filter((_, j) => j !== i))}><X size={16} /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setMilestones([...milestones, { id: uid(), label: '', value: 0, raw: '' }])}><Plus size={14} /> Add milestone</Button>
        </div>
      </Field>
      {existing && (
        <div className="mt-3">
          <Toggle checked={!!existing.completedAt} onChange={async (v) => { await db.goals.update(existing.id, { completedAt: v ? nowIso() : null }); onClose(); }} label="Mark achieved" />
          <Toggle checked={existing.archived} onChange={async (v) => { await db.goals.update(existing.id, { archived: v }); onClose(); }} label="Archived" />
        </div>
      )}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- move */

export function MoveSheet({ onClose, kind, id }: Base & { kind: 'tracker' | 'task' | 'goal'; id: string }) {
  const d = useData();
  const ui = useUI();
  const item = kind === 'tracker' ? d.idx.tracker.get(id) : kind === 'task' ? d.idx.task.get(id) : d.goals.find((g) => g.id === id);
  const [target, setTarget] = useState<string | null>(item?.categoryId ?? null);
  if (!item) return null;
  const label = 'name' in item ? item.name : item.title;
  return (
    <Sheet onClose={onClose} title={`Move “${label}”`} footer={<Button variant="primary" block size="lg" disabled={!target || target === item.categoryId} onClick={async () => {
      const table = kind === 'tracker' ? db.trackers : kind === 'task' ? db.tasks : db.goals;
      const from = item.categoryId;
      await (table as typeof db.trackers).update(id, { categoryId: target! });
      if (kind === 'task') await db.tasks.where('parentId').equals(id).modify({ categoryId: target! });
      ui.toast(`Moved to ${d.idx.category.get(target!)?.name}`, { undo: () => (table as typeof db.trackers).update(id, { categoryId: from }).then(() => undefined) });
      onClose();
    }}>Move</Button>}>
      <p className="px-1 text-[13px] text-muted">All history moves with it.</p>
      <Field label="Destination category"><CategorySelect value={target} onChange={setTarget} /></Field>
    </Sheet>
  );
}
