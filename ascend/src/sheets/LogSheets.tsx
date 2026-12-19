import { Check, Minus, Plus, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { IconTile } from '../components/Icon';
import { PhotoInput } from '../components/pickers';
import { Button, Chip, ChipRow, Field, Input, ProgressBar, Segmented, Select, Sheet, TextArea, cx, useSubmit } from '../components/ui';
import { addOnce, db } from '../db/db';
import type { Book, Entry, Exercise, Journal, Tracker, Workout, WorkoutSet } from '../db/types';
import { addEntry, newEntry, setExcused, toggleCheck, toggleStep, tsFor } from '../lib/actions';
import { longDate, nowTime, relativeDay, timeLabel, todayKey } from '../lib/date';
import { nowIso, uid } from '../lib/id';
import { activeSteps, trackerDay, weekProgress } from '../lib/metrics';
import { money, parseCents } from '../lib/money';
import { versionOn } from '../lib/schedule';
import { fmtDuration, fmtNum, getWaterUnit, ozToMl, waterLabel } from '../lib/units';
import { bumpRecent, useData } from '../state/data';
import { useUI } from '../state/ui';
import { DeleteBtn, InvEventSheet, ProfitSheet, TxSheet } from './FinanceSheets';
import { DateTimeRow, useFormId } from './common';

interface Base {
  onClose: () => void;
  date?: string;
}

export function formatValue(t: Tracker, v: number, date?: string): string {
  const unit = (date ? versionOn(t, date) : t.versions[t.versions.length - 1]).unit;
  if (t.kind === 'currency') return money(Math.round(v));
  if (t.kind === 'duration') return fmtDuration(v);
  if (t.kind === 'rating') return `${fmtNum(v)} / 5`;
  if (t.system === 'water') return waterLabel(v, getWaterUnit());
  return `${fmtNum(v)}${unit ? ' ' + unit : ''}`;
}

/* ---------------------------------------------------------------- water */

export function WaterSheet({ onClose, date }: Base) {
  const d = useData();
  const ui = useUI();
  const day = date ?? ui.date;
  const t = d.trackers.find((x) => x.system === 'water');
  const unit = d.settings.waterUnit;
  const [custom, setCustom] = useState('');
  if (!t) return null;
  const dv = trackerDay(d, t, day);
  const target = versionOn(t, day).target ?? 0;
  const total = dv.value ?? 0;
  const presets = unit === 'oz' ? [8, 12, 16, 20] : [150, 250, 350, 500];
  const log = async (amount: number) => {
    const ml = unit === 'oz' ? ozToMl(amount) : amount;
    if (!(ml > 0) || ml > 5000) return ui.toast('Enter an amount between 1 and 5000 ml', { tone: 'error' });
    const e = newEntry(t, day, Math.round(ml * 10) / 10);
    const undo = await addEntry(e);
    await bumpRecent('water', amount);
    if (undo) ui.toast(`Added ${waterLabel(ml, unit)}`, { undo });
  };
  const entries = [...dv.entries].filter((e) => e.status === 'done').sort((a, b) => (a.ts < b.ts ? 1 : -1));
  const fill = target ? Math.min(1, total / target) : 0;
  return (
    <Sheet onClose={onClose} title="Water" tall>
      <div className="mt-2 flex items-center gap-6 px-2">
        <Bottle fill={fill} />
        <div>
          <div className="num text-[34px] font-semibold tracking-tight">{waterLabel(total, unit, false)}<span className="ml-1 text-[16px] text-muted">{unit === 'oz' ? 'oz' : 'ml'}</span></div>
          <div className="text-[13px] text-muted">{target ? `of ${waterLabel(target, unit)} target` : 'No target set'}</div>
          <div className="mt-1 text-[12px] text-faint">{relativeDay(day)}</div>
        </div>
      </div>
      {total > 4000 && <p className="mt-3 rounded-xl bg-white/[0.05] p-3 text-[12px] text-muted">You've logged a lot of water today. More isn't better past your needs — drink to thirst.</p>}
      <div className="mt-5 grid grid-cols-4 gap-2">
        {presets.map((p) => (
          <button key={p} type="button" onClick={() => log(p)} className="flex h-16 flex-col items-center justify-center rounded-2xl bg-white/[0.06] active:bg-white/[0.12]">
            <span className="num text-[17px] font-semibold">+{p}</span>
            <span className="text-[11px] text-faint">{unit}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input inputMode="decimal" placeholder={`Custom amount (${unit})`} value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom amount" />
        <Button variant="primary" disabled={!(Number(custom) > 0)} onClick={() => { log(Number(custom)); setCustom(''); }}>Add</Button>
      </div>
      <div className="mt-6 px-1 text-[13px] font-semibold text-muted">Logged</div>
      {entries.length === 0 ? (
        <p className="px-1 py-3 text-[13px] text-faint">Nothing logged on this day.</p>
      ) : (
        <div className="mt-1 divide-y divide-line">
          {entries.map((e) => (
            <div key={e.id} className="flex min-h-[48px] items-center gap-3 px-1">
              <span className="num flex-1 text-[15px]">{waterLabel(e.value, unit)}</span>
              <span className="text-[12px] text-faint">{new Date(e.ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
              <button type="button" aria-label="Remove" className="icon-btn" onClick={async () => { await db.entries.delete(e.id); ui.toast('Removed', { undo: () => db.entries.add(e).then(() => undefined) }); }}>
                <Undo2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 px-1 text-[12px] text-faint">Stored in millilitres; 1 fl oz = 29.57 ml. Change units in Profile.</p>
    </Sheet>
  );
}

export function Bottle({ fill, small }: { fill: number; small?: boolean }) {
  const h = small ? 56 : 120;
  const w = small ? 30 : 64;
  return (
    <svg width={w} height={h} viewBox="0 0 64 120" aria-hidden className="shrink-0">
      <defs>
        <clipPath id={small ? 'bclip-s' : 'bclip'}>
          <path d="M22 4h20v14c0 4 12 8 12 20v72a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V38c0-12 12-16 12-20z" />
        </clipPath>
      </defs>
      <path d="M22 4h20v14c0 4 12 8 12 20v72a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V38c0-12 12-16 12-20z" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
      <g clipPath={`url(#${small ? 'bclip-s' : 'bclip'})`}>
        <rect x="0" y={120 - 104 * fill} width="64" height="120" fill="#60a5fa" opacity="0.9" style={{ transition: 'y 600ms cubic-bezier(.2,.8,.2,1)' }} />
      </g>
    </svg>
  );
}

/* ---------------------------------------------------------------- meals */

export function MealSheet({ onClose, date, stepId }: Base & { stepId?: string }) {
  const d = useData();
  const ui = useUI();
  const day = date ?? ui.date;
  const t = d.trackers.find((x) => x.system === 'meals');
  const steps = t ? activeSteps(t) : [];
  const [slot, setSlot] = useState(stepId ?? guessSlot(steps.map((s) => ({ id: s.id, time: s.detail ?? '' }))) ?? steps[0]?.id ?? '');
  const existing = t ? (d.idx.entries.get(t.id)?.get(day) ?? []).find((e) => e.stepId === slot && e.status === 'done') : undefined;
  const [desc, setDesc] = useState(existing?.note ?? '');
  const [time, setTime] = useState(existing ? new Date(existing.ts).toTimeString().slice(0, 5) : nowTime());
  const [photo, setPhoto] = useState<string | undefined>(existing?.photoId);
  const formId = useFormId(existing?.id);
  const pick = (id: string) => {
    setSlot(id);
    const e = t ? (d.idx.entries.get(t.id)?.get(day) ?? []).find((x) => x.stepId === id && x.status === 'done') : undefined;
    setDesc(e?.note ?? '');
    setPhoto(e?.photoId);
  };
  const save = useSubmit(async () => {
    if (!t || !slot) return;
    const rec: Entry = { ...(existing ?? newEntry(t, day, 1, { id: formId })), id: existing?.id ?? formId, stepId: slot, note: desc.trim(), photoId: photo, ts: tsFor(day, time) };
    if (existing) await db.entries.put(rec);
    else if (!(await addOnce(db.entries, rec))) return onClose();
    ui.toast(`${steps.find((s) => s.id === slot)?.name ?? 'Meal'} logged`, existing ? undefined : { undo: () => db.entries.delete(rec.id) });
    onClose();
  });
  if (!t) return null;
  return (
    <Sheet
      onClose={onClose}
      title="Log meal"
      left={existing && <DeleteBtn label="Remove meal" onDelete={async () => { await db.entries.delete(existing.id); ui.toast('Meal removed', { undo: () => db.entries.add(existing).then(() => undefined) }); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" onClick={save.run} disabled={save.busy}>{existing ? 'Save' : 'Mark eaten'}</Button>}
    >
      <ChipRow>
        {steps.map((s) => (
          <Chip key={s.id} active={slot === s.id} onClick={() => pick(s.id)}>{s.name}</Chip>
        ))}
      </ChipRow>
      <Field label="What did you eat?"><TextArea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Optional description" /></Field>
      <DateTimeRow date={day} time={time} onDate={() => undefined} onTime={setTime} />
      <Field label="Photo"><PhotoInput value={photo} onChange={setPhoto} /></Field>
      <p className="mt-4 px-1 text-[12px] text-faint">Meal tracking here is about regular nourishment. There are no calorie counts or judgments.</p>
    </Sheet>
  );
}

function guessSlot(slots: { id: string; time: string }[]): string | null {
  const now = nowTime();
  const timed = slots.filter((s) => s.time).sort((a, b) => (a.time < b.time ? -1 : 1));
  let best: string | null = null;
  for (const s of timed) if (s.time <= addMinutes(now, 90)) best = s.id;
  return best;
}
const addMinutes = (t: string, m: number) => {
  const [h, mm] = t.split(':').map(Number);
  const x = Math.min(23 * 60 + 59, h * 60 + mm + m);
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};

/* ---------------------------------------------------------------- generic tracker */

export function TrackerLogSheet(props: Base & { trackerId: string }) {
  const d = useData();
  const t = d.idx.tracker.get(props.trackerId);
  if (!t) return null;
  if (t.system === 'water') return <WaterSheet onClose={props.onClose} date={props.date} />;
  if (t.system === 'meals') return <MealSheet onClose={props.onClose} date={props.date} />;
  if (t.system === 'reading') return <ReadingSheet onClose={props.onClose} date={props.date} />;
  if (t.system === 'workout') return <WorkoutSheet onClose={props.onClose} date={props.date} />;
  if (t.system === 'profit') return <ProfitSheet onClose={props.onClose} date={props.date} />;
  if (t.system === 'income' || t.system === 'expense') return <TxSheet onClose={props.onClose} date={props.date} type={t.system} />;
  if (t.system === 'investment') return <InvEventSheet onClose={props.onClose} />;
  return <GenericLogSheet {...props} t={t} />;
}

function GenericLogSheet({ onClose, date, t }: Base & { t: Tracker }) {
  const d = useData();
  const ui = useUI();
  const [day, setDay] = useState(date ?? ui.date);
  const [time, setTime] = useState(nowTime());
  const [raw, setRaw] = useState('');
  const [hours, setHours] = useState('');
  const [note, setNote] = useState('');
  const formId = useFormId();
  const ver = versionOn(t, day);
  const dv = trackerDay(d, t, day);
  const wk = ver.targetPeriod === 'week' ? weekProgress(d, t, day) : null;

  const value = (() => {
    if (t.kind === 'currency') return parseCents(raw);
    if (t.kind === 'duration') {
      const m = (Number(hours || 0) * 60 + Number(raw || 0));
      return hours === '' && raw === '' ? null : isFinite(m) && m >= 0 ? m : null;
    }
    if (raw === '') return null;
    const n = Number(raw);
    return isFinite(n) ? n : null;
  })();

  const submit = async (v: number) => {
    const e = newEntry(t, day, v, { id: formId, ts: tsFor(day, day === todayKey() ? undefined : time), note: note.trim() || undefined });
    const undo = await addEntry(e);
    await bumpRecent('trackers', t.id);
    if (undo) ui.toast(`${t.name}: ${formatValue(t, v, day)}`, { undo });
    onClose();
  };
  const save = useSubmit(async () => {
    if (value === null) return;
    await submit(value);
  });

  const quick = t.quickValues?.length ? t.quickValues : t.kind === 'count' ? [1] : [];
  const entries = dv.entries.filter((e) => e.status === 'done').sort((a, b) => (a.ts < b.ts ? 1 : -1));

  return (
    <Sheet onClose={onClose} title={t.name} tall>
      <div className="mt-1 flex items-center gap-3">
        <IconTile name={t.icon} color={t.color} size={44} />
        <div className="min-w-0 flex-1">
          <div className="num text-[24px] font-semibold">
            {dv.value === null ? <span className="text-faint">No entry</span> : t.kind === 'checklist' ? `${dv.value} / ${activeSteps(t).length}` : t.kind === 'check' ? (dv.value ? 'Done' : 'Not done') : formatValue(t, dv.value, day)}
          </div>
          <div className="text-[12px] text-muted">
            {relativeDay(day)}
            {ver.target ? ` · target ${formatValue(t, ver.target, day)} / ${ver.targetPeriod}` : ''}
            {wk && wk.target ? ` · this week ${formatValue(t, wk.value, day)}` : ''}
          </div>
        </div>
      </div>
      {ver.target && ver.targetPeriod === 'day' && t.kind !== 'check' && t.kind !== 'checklist' && <ProgressBar className="mt-3" value={dv.progress} color={t.color} />}

      <DateTimeRow date={day} time={time} onDate={setDay} onTime={day === todayKey() ? undefined : setTime} />

      {t.kind === 'check' && (
        <Button className="mt-5" block size="lg" variant={dv.status === 'done' ? 'secondary' : 'primary'} onClick={async () => { const r = await toggleCheck(t, day); ui.toast(r.done ? `${t.name} done` : `${t.name} unmarked`, { undo: r.undo }); }}>
          <Check size={18} /> {dv.status === 'done' ? 'Mark not done' : 'Mark done'}
        </Button>
      )}

      {t.kind === 'checklist' && (
        <div className="mt-4 divide-y divide-line rounded-2xl bg-white/[0.03]">
          {activeSteps(t).map((s) => {
            const on = dv.entries.some((e) => e.stepId === s.id && e.status === 'done' && e.value > 0);
            return (
              <button key={s.id} type="button" className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left" onClick={() => toggleStep(t, s.id, day)} aria-pressed={on}>
                <span className={cx('flex h-7 w-7 items-center justify-center rounded-full border-2', on ? 'border-transparent' : 'border-white/20')} style={on ? { background: t.color } : undefined}>
                  {on && <Check size={16} className="text-black" strokeWidth={3} />}
                </span>
                <span className="flex-1">
                  <span className={cx('block text-[15px]', on && 'text-muted line-through decoration-white/30')}>{s.name}</span>
                  {s.detail && <span className="block text-[12px] text-faint">{/^\d\d:\d\d$/.test(s.detail) ? timeLabel(s.detail) : s.detail}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {t.kind === 'rating' && (
        <div className="mt-5 grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => submit(n)} className="flex h-14 items-center justify-center rounded-2xl bg-white/[0.06] text-[20px] font-semibold active:bg-white/[0.14]">{n}</button>
          ))}
        </div>
      )}

      {(t.kind === 'count' || t.kind === 'quantity' || t.kind === 'duration' || t.kind === 'currency') && (
        <>
          {quick.length > 0 && (
            <div className="mt-5 grid grid-cols-3 gap-2">
              {quick.map((q) => (
                <button key={q} type="button" onClick={() => submit(q)} className="flex h-14 items-center justify-center rounded-2xl bg-white/[0.06] text-[16px] font-semibold active:bg-white/[0.14]">
                  +{formatValue(t, q, day)}
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 flex items-end gap-2">
            {t.kind === 'duration' ? (
              <>
                <label className="flex-1"><span className="mb-1.5 block px-1 text-[13px] text-muted">Hours</span><Input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" /></label>
                <label className="flex-1"><span className="mb-1.5 block px-1 text-[13px] text-muted">Minutes</span><Input inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="0" /></label>
              </>
            ) : (
              <label className="flex-1">
                <span className="mb-1.5 block px-1 text-[13px] text-muted">Amount{ver.unit && t.kind !== 'currency' ? ` (${ver.unit})` : ''}</span>
                <Input inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="0" />
              </label>
            )}
            <Button variant="primary" disabled={value === null || save.busy} onClick={save.run}>Log</Button>
          </div>
          <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
          {t.aggregation !== 'sum' && <p className="mt-2 px-1 text-[12px] text-faint">This tracker shows the {t.aggregation === 'latest' ? 'latest value' : t.aggregation === 'average' ? 'average' : 'number of entries'} for the day.</p>}
        </>
      )}

      {entries.length > 0 && t.kind !== 'checklist' && t.kind !== 'check' && (
        <>
          <div className="mt-6 px-1 text-[13px] font-semibold text-muted">Entries on {relativeDay(day).toLowerCase()}</div>
          <div className="divide-y divide-line">
            {entries.map((e) => (
              <div key={e.id} className="flex min-h-[48px] items-center gap-3 px-1">
                <span className="num flex-1 text-[15px]">{formatValue(t, e.value, day)}{e.note && <span className="ml-2 text-[12px] text-faint">{e.note}</span>}</span>
                <span className="text-[12px] text-faint">{new Date(e.ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
                <button type="button" aria-label="Delete entry" className="icon-btn" onClick={async () => { await db.entries.delete(e.id); ui.toast('Entry removed', { undo: () => db.entries.add(e).then(() => undefined) }); }}>
                  <Undo2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-6 border-t border-line pt-3">
        <Button variant="ghost" size="sm" onClick={() => setExcused(t, day, dv.status !== 'excused').then(() => ui.toast(dv.status === 'excused' ? 'No longer excused' : 'Excused for this day. It won’t count toward the score.'))}>
          {dv.status === 'excused' ? 'Remove excuse for this day' : 'Excuse for this day'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { onClose(); ui.go('habits', 'tracker', t.id); }}>History & settings</Button>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- reading */

export function ReadingSheet({ onClose, date, bookId }: Base & { bookId?: string }) {
  const d = useData();
  const ui = useUI();
  const t = d.trackers.find((x) => x.system === 'reading');
  const reading = d.books.filter((b) => b.status === 'reading');
  const [book, setBook] = useState(bookId ?? reading[0]?.id ?? '');
  const b = d.books.find((x) => x.id === book);
  const [day, setDay] = useState(date ?? ui.date);
  const [mode, setMode] = useState<'pages' | 'to'>('to');
  const [pages, setPages] = useState('');
  const [toPage, setToPage] = useState('');
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const formId = useFormId();
  const pagesRead = mode === 'to' && b ? Number(toPage) - b.currentPage : Number(pages);
  const valid = (pagesRead > 0 && isFinite(pagesRead)) || Number(minutes) > 0;
  const save = useSubmit(async () => {
    if (!t || !valid) return;
    const p = Math.max(0, isFinite(pagesRead) ? pagesRead : 0);
    const e = newEntry(t, day, p, { id: formId, bookId: b?.id, minutes: Number(minutes) || undefined, note: note.trim() || undefined });
    const ok = await addOnce(db.entries, e);
    if (!ok) return onClose();
    let prevBook: Book | undefined;
    if (b && p > 0) {
      prevBook = b;
      const cur = Math.min(b.totalPages || Infinity, b.currentPage + p);
      const finished = b.totalPages > 0 && cur >= b.totalPages;
      await db.books.update(b.id, { currentPage: cur, ...(finished ? { status: 'finished', finishDate: day } : {}), ...(!b.startDate ? { startDate: day } : {}) });
      if (finished) ui.toast(`Finished “${b.title}”`);
    }
    ui.toast(`Logged ${p ? p + ' pages' : ''}${p && minutes ? ', ' : ''}${Number(minutes) ? minutes + ' min' : ''}`, {
      undo: async () => {
        await db.entries.delete(e.id);
        if (prevBook) await db.books.put(prevBook);
      },
    });
    onClose();
  });
  if (!t) return null;
  return (
    <Sheet onClose={onClose} title="Log reading" footer={<Button variant="primary" block size="lg" disabled={!valid || save.busy} onClick={save.run}>Log reading</Button>}>
      <Field label="Book">
        <Select value={book} onChange={setBook} options={[{ value: '', label: 'No specific book' }, ...d.books.filter((x) => x.status !== 'finished' || x.id === book).map((x) => ({ value: x.id, label: `${x.title}${x.totalPages ? ` (p. ${x.currentPage}/${x.totalPages})` : ''}` }))]} />
      </Field>
      <Button variant="ghost" size="sm" className="mt-1" onClick={() => ui.openSheet('book')}><Plus size={14} /> Add a book</Button>
      {b && (
        <Field label="Progress">
          <Segmented value={mode} onChange={setMode} options={[{ value: 'to', label: 'I’m now on page' }, { value: 'pages', label: 'Pages read' }]} />
        </Field>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {b && mode === 'to' ? (
          <label><span className="mb-1.5 block px-1 text-[13px] text-muted">Page (was {b.currentPage})</span><Input inputMode="numeric" value={toPage} onChange={(e) => setToPage(e.target.value)} placeholder={String(b.currentPage)} /></label>
        ) : (
          <label><span className="mb-1.5 block px-1 text-[13px] text-muted">Pages</span><Input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} placeholder="0" /></label>
        )}
        <label><span className="mb-1.5 block px-1 text-[13px] text-muted">Minutes</span><Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="0" /></label>
      </div>
      {b && mode === 'to' && toPage !== '' && pagesRead <= 0 && <p className="mt-2 px-1 text-[12px] text-loss">The page must be after {b.currentPage}.</p>}
      <DateTimeRow date={day} onDate={setDay} />
      <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
    </Sheet>
  );
}

export function BookSheet({ onClose, id }: Base & { id?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.books.find((b) => b.id === id) : undefined;
  const formId = useFormId(id);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [author, setAuthor] = useState(existing?.author ?? '');
  const [total, setTotal] = useState(existing ? String(existing.totalPages || '') : '');
  const [current, setCurrent] = useState(existing ? String(existing.currentPage) : '0');
  const [status, setStatus] = useState<Book['status']>(existing?.status ?? 'reading');
  const [start, setStart] = useState(existing?.startDate ?? todayKey());
  const [finish, setFinish] = useState(existing?.finishDate ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [cover, setCover] = useState<string | undefined>(existing?.coverId);
  const totalN = Number(total) || 0;
  const curN = Number(current) || 0;
  const err = totalN && curN > totalN ? 'Current page is past the last page' : null;
  const save = useSubmit(async () => {
    if (!title.trim() || err) return;
    const rec: Book = {
      id: formId, title: title.trim(), author: author.trim(), coverId: cover, totalPages: totalN, currentPage: curN,
      startDate: start || null, finishDate: status === 'finished' ? finish || todayKey() : null, status, notes: notes.trim(), createdAt: existing?.createdAt ?? nowIso(),
    };
    if (existing) await db.books.put(rec);
    else if (!(await addOnce(db.books, rec))) return onClose();
    ui.toast(existing ? 'Book updated' : 'Book added');
    onClose();
  });
  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit book' : 'Add book'}
      tall
      left={existing && <DeleteBtn label="Delete book" onDelete={async () => { await db.books.delete(existing.id); ui.toast('Book deleted. Reading sessions were kept.', { undo: () => db.books.add(existing).then(() => undefined) }); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" disabled={!title.trim() || !!err || save.busy} onClick={save.run}>Save</Button>}
    >
      <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Author"><Input value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Total pages"><Input inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="Current page" error={err}><Input inputMode="numeric" value={current} onChange={(e) => setCurrent(e.target.value.replace(/\D/g, ''))} /></Field>
      </div>
      {existing && <p className="mt-1 px-1 text-[12px] text-faint">Editing the current page doesn’t change past reading sessions.</p>}
      <Field label="Status">
        <Select value={status} onChange={(v) => setStatus(v as Book['status'])} options={[{ value: 'reading', label: 'Reading' }, { value: 'queued', label: 'Want to read' }, { value: 'paused', label: 'Paused' }, { value: 'finished', label: 'Finished' }]} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Started"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        {status === 'finished' && <Field label="Finished"><Input type="date" value={finish || todayKey()} onChange={(e) => setFinish(e.target.value)} /></Field>}
      </div>
      <Field label="Cover"><PhotoInput value={cover} onChange={setCover} label="Add cover" /></Field>
      <Field label="Notes"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- workouts */

const WORKOUT_TYPES: { value: Workout['type']; label: string }[] = [
  { value: 'strength', label: 'Weights' },
  { value: 'calisthenics', label: 'Calisthenics' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'sports', label: 'Sports' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'rest', label: 'Rest / recovery' },
];
export const workoutTypeLabel = (t: Workout['type']) => WORKOUT_TYPES.find((x) => x.value === t)?.label ?? t;

export function WorkoutSheet({ onClose, date, id }: Base & { id?: string }) {
  const d = useData();
  const ui = useUI();
  const existing = id ? d.workouts.find((w) => w.id === id) : undefined;
  const formId = useFormId(id);
  const [type, setType] = useState<Workout['type']>(existing?.type ?? 'strength');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [day, setDay] = useState(existing?.date ?? date ?? ui.date);
  const [time, setTime] = useState(existing?.time ?? nowTime());
  const [minutes, setMinutes] = useState(existing ? String(existing.minutes || '') : '');
  const [unit, setUnit] = useState<'lb' | 'kg'>(existing?.weightUnit ?? d.settings.weightUnit);
  const [exercises, setExercises] = useState<Exercise[]>(existing?.exercises ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const known = useMemo(() => [...new Set(d.workouts.flatMap((w) => w.exercises.map((e) => e.name)))].sort(), [d.workouts]);
  const last = useMemo(() => [...d.workouts].filter((w) => w.type === type && w.exercises.length).sort((a, b) => (a.date < b.date ? 1 : -1))[0], [d.workouts, type]);
  const showSets = type !== 'rest';
  const cardio = type === 'cardio' || type === 'sports';

  const update = (i: number, fn: (e: Exercise) => Exercise) => setExercises((xs) => xs.map((x, j) => (j === i ? fn(x) : x)));
  const setField = (i: number, si: number, k: keyof WorkoutSet, v: string) =>
    update(i, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, [k]: v === '' ? undefined : Math.max(0, Number(v)) } : s)) }));

  const save = useSubmit(async () => {
    const clean = exercises.filter((e) => e.name.trim()).map((e) => ({ ...e, name: e.name.trim(), sets: e.sets.filter((s) => s.reps || s.weight || s.seconds || s.distance) }));
    const rec: Workout = { id: formId, date: day, time, type, title: title.trim() || workoutTypeLabel(type), minutes: Number(minutes) || 0, weightUnit: unit, exercises: clean, notes: notes.trim(), createdAt: existing?.createdAt ?? nowIso() };
    if (existing) await db.workouts.put(rec);
    else if (!(await addOnce(db.workouts, rec))) return onClose();
    ui.toast(type === 'rest' ? 'Recovery day logged' : 'Workout logged', existing ? undefined : { undo: () => db.workouts.delete(rec.id) });
    onClose();
  });

  return (
    <Sheet
      onClose={onClose}
      title={existing ? 'Edit workout' : 'Log workout'}
      tall
      left={existing && <DeleteBtn label="Delete workout" onDelete={async () => { await db.workouts.delete(existing.id); ui.toast('Workout deleted', { undo: () => db.workouts.add(existing).then(() => undefined) }); onClose(); }} />}
      footer={<Button variant="primary" block size="lg" disabled={save.busy} onClick={save.run}>{existing ? 'Save' : type === 'rest' ? 'Log recovery day' : 'Save workout'}</Button>}
    >
      <ChipRow>
        {WORKOUT_TYPES.map((w) => (
          <Chip key={w.value} active={type === w.value} onClick={() => setType(w.value)}>{w.label}</Chip>
        ))}
      </ChipRow>
      {type === 'rest' && <p className="mt-3 rounded-xl bg-white/[0.05] p-3 text-[13px] text-muted">Planned recovery counts as following your routine. Rest is part of training.</p>}
      <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={workoutTypeLabel(type)} /></Field>
      <DateTimeRow date={day} time={time} onDate={setDay} onTime={setTime} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Duration (min)"><Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} placeholder="0" /></Field>
        {showSets && !cardio && <Field label="Weight unit"><Segmented value={unit} onChange={setUnit} options={[{ value: 'lb', label: 'lb' }, { value: 'kg', label: 'kg' }]} /></Field>}
      </div>

      {showSets && (
        <>
          <div className="mt-5 flex items-center justify-between px-1">
            <span className="text-[13px] font-semibold text-muted">Exercises</span>
            {!existing && last && exercises.length === 0 && (
              <Button size="sm" variant="ghost" onClick={() => setExercises(last.exercises.map((e) => ({ ...e, id: uid(), sets: e.sets.map((s) => ({ ...s })) })))}>Repeat last {workoutTypeLabel(type).toLowerCase()}</Button>
            )}
          </div>
          <datalist id="exercise-names">{known.map((k) => <option key={k} value={k} />)}</datalist>
          {exercises.map((ex, i) => (
            <div key={ex.id} className="mt-2 rounded-2xl bg-white/[0.04] p-3">
              <div className="flex gap-2">
                <Input list="exercise-names" value={ex.name} onChange={(e) => update(i, (x) => ({ ...x, name: e.target.value }))} placeholder="Exercise name" aria-label="Exercise name" />
                <button type="button" aria-label="Remove exercise" className="icon-btn" onClick={() => setExercises((xs) => xs.filter((_, j) => j !== i))}><Minus size={16} /></button>
              </div>
              <div className="mt-2 grid grid-cols-[28px_1fr_1fr_36px] items-center gap-1.5 text-[11px] text-faint">
                <span>Set</span>
                <span>{cardio ? 'Minutes' : 'Reps'}</span>
                <span>{cardio ? 'Distance' : `Weight (${unit})`}</span>
                <span />
                {ex.sets.map((s, si) => (
                  <SetRow key={si} n={si + 1} s={s} cardio={cardio} onField={(k, v) => setField(i, si, k, v)} onRemove={() => update(i, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== si) }))} />
                ))}
              </div>
              <Button size="sm" variant="ghost" className="mt-1" onClick={() => update(i, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? {}) }] }))}><Plus size={14} /> Add set</Button>
            </div>
          ))}
          <Button block className="mt-2" onClick={() => setExercises((xs) => [...xs, { id: uid(), name: '', sets: [{}] }])}><Plus size={16} /> Add exercise</Button>
        </>
      )}
      <Field label="Notes"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How did it feel?" /></Field>
      {showSets && <p className="mt-3 px-1 text-[12px] text-faint">Stop if something hurts. Pain isn’t progress.</p>}
    </Sheet>
  );
}

function SetRow({ n, s, cardio, onField, onRemove }: { n: number; s: WorkoutSet; cardio: boolean; onField: (k: keyof WorkoutSet, v: string) => void; onRemove: () => void }) {
  const a = cardio ? 'seconds' : 'reps';
  const b = cardio ? 'distance' : 'weight';
  const av = cardio ? (s.seconds !== undefined ? String(Math.round(s.seconds / 60)) : '') : s.reps ?? '';
  return (
    <>
      <span className="num text-center text-[13px] text-muted">{n}</span>
      <input className="input !min-h-[40px] !py-1" inputMode="numeric" aria-label={`Set ${n} ${cardio ? 'minutes' : 'reps'}`} value={av} onChange={(e) => onField(a, cardio ? (e.target.value === '' ? '' : String(Number(e.target.value) * 60)) : e.target.value)} />
      <input className="input !min-h-[40px] !py-1" inputMode="decimal" aria-label={`Set ${n} ${b}`} value={s[b] ?? ''} onChange={(e) => onField(b, e.target.value)} />
      <button type="button" aria-label={`Remove set ${n}`} className="flex h-10 items-center justify-center text-faint" onClick={onRemove}><Minus size={14} /></button>
    </>
  );
}

/* ---------------------------------------------------------------- journal */

export function JournalSheet({ onClose, date }: Base) {
  const d = useData();
  const ui = useUI();
  const day = date ?? ui.date;
  const existing = d.idx.journal.get(day);
  const [j, setJ] = useState<Journal>(existing ?? { date: day, wentWell: '', learned: '', improve: '', updatedAt: '' });
  const save = useSubmit(async () => {
    const empty = !j.wentWell.trim() && !j.learned.trim() && !j.improve.trim();
    if (empty) {
      if (existing) await db.journal.delete(day);
    } else await db.journal.put({ ...j, date: day, updatedAt: nowIso() });
    ui.toast(empty ? 'Reflection cleared' : 'Reflection saved');
    onClose();
  });
  const f = (k: 'wentWell' | 'learned' | 'improve', label: string, ph: string) => (
    <Field label={label}><TextArea value={j[k]} onChange={(e) => setJ({ ...j, [k]: e.target.value })} placeholder={ph} /></Field>
  );
  return (
    <Sheet onClose={onClose} title="Daily reflection" tall footer={<Button variant="primary" block size="lg" disabled={save.busy} onClick={save.run}>Save</Button>}>
      <p className="px-1 text-[13px] text-muted">{longDate(day)}</p>
      {f('wentWell', 'What went well', 'Something that worked today')}
      {f('learned', 'What I learned', 'An insight, idea or lesson')}
      {f('improve', 'What I want to improve', 'One thing to adjust tomorrow')}
    </Sheet>
  );
}
