import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { BarSeries, C, LineSeries, PairBars, RankBars, type Point } from '../components/charts';
import { categoryTree, descendants } from '../components/pickers';
import { Card, Chip, ChipRow, Empty, Input, ProgressBar, SectionTitle, Segmented, Select, Stat, cx } from '../components/ui';
import type { DateKey, Tracker } from '../db/types';
import { addDays, addMonths, diffDays, monthShort, range, shortDate, startOfMonth, startOfWeek, todayKey } from '../lib/date';
import {
  activeSteps, contributionsBetween, dayScore, earliestDate, isFinanceTracker, occurrencesOn, periodRange, previousRange, profitOn, sum, trackerDay,
  trackerRangeValue, type Data, type PeriodId,
} from '../lib/metrics';
import { fmtPct, money } from '../lib/money';
import { versionOn } from '../lib/schedule';
import { fmtNum, waterLabel } from '../lib/units';
import { formatValue } from '../sheets/LogSheets';
import { useData } from '../state/data';
import { useUI } from '../state/ui';
import { consistency } from './Habits';

interface Bucket {
  label: string;
  from: DateKey;
  to: DateKey;
}

function buckets(from: DateKey, to: DateKey, weekStart: 0 | 1): Bucket[] {
  const n = diffDays(from, to) + 1;
  if (n <= 45) return range(from, to).map((k) => ({ label: shortDate(k), from: k, to: k }));
  if (n <= 200) {
    const out: Bucket[] = [];
    for (let s = startOfWeek(from, weekStart); s <= to; s = addDays(s, 7)) out.push({ label: shortDate(s < from ? from : s), from: s < from ? from : s, to: addDays(s, 6) > to ? to : addDays(s, 6) });
    return out;
  }
  const out: Bucket[] = [];
  for (let s = startOfMonth(from); s <= to; s = addMonths(s, 1)) {
    const e = addDays(addMonths(s, 1), -1);
    out.push({ label: `${monthShort(s)}${s.slice(2, 4) !== to.slice(2, 4) ? " '" + s.slice(2, 4) : ''}`, from: s < from ? from : s, to: e > to ? to : e });
  }
  return out;
}

const PERIODS: { value: PeriodId; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom' },
];

export default function Analytics() {
  const d = useData();
  const today = todayKey();
  const [period, setPeriod] = useState<PeriodId>('30d');
  const [custom, setCustom] = useState({ from: addDays(today, -13), to: today });
  const [cat, setCat] = useState('');
  const [source, setSource] = useState('');
  const [trackerId, setTrackerId] = useState('');
  const [compare, setCompare] = useState(true);
  const earliest = useMemo(() => earliestDate(d), [d]);
  const r = periodRange(period, today, custom, earliest);
  const prev = previousRange(r);
  const m = d.settings.modules;
  const catIds = cat ? new Set([cat, ...descendants(d.categories, cat)]) : null;
  const trackers = d.trackers.filter((t) => !t.archived && (!catIds || catIds.has(t.categoryId)));
  const sources = [...new Set(d.profit.map((p) => p.source))];

  return (
    <div>
      <header className="pb-3 pt-4"><h1 className="text-[28px] font-bold tracking-tight">Analytics</h1></header>
      <ChipRow>
        {PERIODS.map((p) => <Chip key={p.value} active={period === p.value} onClick={() => setPeriod(p.value)}>{p.label}</Chip>)}
      </ChipRow>
      {period === 'custom' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Input type="date" aria-label="From" value={custom.from} max={today} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
          <Input type="date" aria-label="To" value={custom.to} max={today} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Select ariaLabel="Category filter" value={cat} onChange={(v) => { setCat(v); setTrackerId(''); }} options={[{ value: '', label: 'All categories' }, ...categoryTree(d.categories).map((x) => ({ value: x.cat.id, label: '\u2003'.repeat(x.depth) + x.cat.name }))]} />
        <Select ariaLabel="Tracker filter" value={trackerId} onChange={setTrackerId} options={[{ value: '', label: 'All trackers' }, ...trackers.map((t) => ({ value: t.id, label: t.name }))]} />
      </div>
      <div className="mt-2 flex items-center justify-between px-1 text-[12px] text-faint">
        <span>{shortDate(r.from)} – {shortDate(r.to)} · {diffDays(r.from, r.to) + 1} days</span>
        <button type="button" className={cx('min-h-[36px]', compare ? 'text-accent' : 'text-faint')} onClick={() => setCompare(!compare)} aria-pressed={compare}>
          {compare ? `Comparing to ${shortDate(prev.from)} – ${shortDate(prev.to)}` : 'Compare to previous period'}
        </button>
      </div>

      {trackerId ? (
        <TrackerFocus t={d.idx.tracker.get(trackerId)!} r={r} prev={compare ? prev : null} />
      ) : (
        <>
          <Summary r={r} prev={prev} catIds={catIds} />
          {m.finance && (!catIds || [...catIds].some((id) => d.trackers.some((t) => t.categoryId === id && isFinanceTracker(t)))) && (
            <>
              <ProfitSection r={r} prev={compare ? prev : null} source={source} setSource={setSource} sources={sources} />
              <CashSection r={r} prev={compare ? prev : null} />
              {m.investments && <InvestSection r={r} prev={compare ? prev : null} />}
            </>
          )}
          <HabitsSection r={r} prev={compare ? prev : null} trackers={trackers} />
          <TasksSection r={r} prev={compare ? prev : null} catIds={catIds} />
        </>
      )}
    </div>
  );
}

function Delta({ cur, prev, money: isMoney, invert, pct }: { cur: number; prev: number | null; money?: boolean; invert?: boolean; pct?: boolean }) {
  if (prev === null) return null;
  const diff = cur - prev;
  if (diff === 0) return <span className="text-faint">same as before</span>;
  const good = invert ? diff < 0 : diff > 0;
  const Icon = diff > 0 ? ArrowUpRight : ArrowDownRight;
  const txt = isMoney ? money(Math.abs(diff)) : pct ? `${Math.round(Math.abs(diff) * 100)} pts` : fmtNum(Math.abs(diff));
  return (
    <span className={cx('inline-flex items-center gap-0.5', good ? 'text-accent' : 'text-muted')}>
      <Icon size={12} /> {txt} vs prev.
    </span>
  );
}

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <>
      <SectionTitle right={right}>{title}</SectionTitle>
      {children}
    </>
  );
}

/* ---------------------------------------------------------------- summary */

function Summary({ r, prev, catIds }: { r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey }; catIds: Set<string> | null }) {
  const d = useData();
  const [kind, setKind] = useState<'period' | 'week' | 'month'>('week');
  const today = todayKey();
  const rr = kind === 'period' ? r : kind === 'week' ? { from: addDays(today, -6), to: today } : { from: addDays(today, -29), to: today };
  const pp = kind === 'period' ? prev : previousRange(rr);
  const lines = useMemo(() => summarize(d, rr, pp, catIds), [d, rr.from, rr.to, pp.from, pp.to, catIds]);
  return (
    <Section title="Summary" right={<Segmented size="sm" className="w-52" value={kind} onChange={setKind} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'period', label: 'Period' }]} />}>
      <Card className="p-4">
        {lines.length === 0 ? (
          <p className="text-[14px] text-faint">Not enough recorded data for a summary yet. It’s generated on this device from what you log.</p>
        ) : (
          <ul className="space-y-2 text-[14px] leading-relaxed">
            {lines.map((l, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />{l}</li>)}
          </ul>
        )}
      </Card>
    </Section>
  );
}

/** Plain-language summary from recorded data only. Statements are skipped when the data isn't there. */
function summarize(d: Data, r: { from: DateKey; to: DateKey }, p: { from: DateKey; to: DateKey }, catIds: Set<string> | null): string[] {
  const out: string[] = [];
  const m = d.settings.modules;
  const days = range(r.from, r.to);
  if (m.finance && !catIds) {
    const pv = sumProfit(d, r);
    const pp = sumProfit(d, p);
    if (pv.days) out.push(`Profit ${money(pv.total, { sign: true })} across ${pv.days} recorded day${pv.days === 1 ? '' : 's'}${pp.days ? ` (previous period ${money(pp.total, { sign: true })})` : ''}.`);
    const exp = d.transactions.filter((t) => t.type === 'expense' && t.date >= r.from && t.date <= r.to);
    if (exp.length) {
      const byCat = new Map<string, number>();
      exp.forEach((t) => byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amount));
      const top = [...byCat].sort((a, b) => b[1] - a[1])[0];
      const prevSpend = sum(d.transactions.filter((t) => t.type === 'expense' && t.date >= p.from && t.date <= p.to).map((t) => t.amount));
      out.push(`Spent ${money(sum(exp.map((t) => t.amount)))} in ${exp.length} expenses; most on ${d.settings.expenseCategories.find((c) => c.id === top[0])?.name ?? top[0]} (${money(top[1])}).${prevSpend ? ` Previous period: ${money(prevSpend)}.` : ''}`);
    }
    const inc = sum(d.transactions.filter((t) => t.type === 'income' && t.date >= r.from && t.date <= r.to).map((t) => t.amount));
    if (inc) out.push(`Income recorded: ${money(inc)}.`);
  }
  const scores = days.map((k) => dayScore(d, k)).filter((s) => s.ratio !== null);
  if (scores.length && !catIds) out.push(`Average daily completion ${fmtPct(sum(scores.map((s) => s.ratio!)) / scores.length)} over ${scores.length} day${scores.length === 1 ? '' : 's'} with a score.`);
  const tracked = d.trackers.filter((t) => !t.archived && !isFinanceTracker(t) && (!catIds || catIds.has(t.categoryId)));
  const cons = tracked.map((t) => ({ t, c: consistency(d, t, r.from, r.to) })).filter((x) => x.c.scheduled >= 3);
  if (cons.length >= 2) {
    const best = [...cons].sort((a, b) => (b.c.rate ?? 0) - (a.c.rate ?? 0))[0];
    const low = [...cons].sort((a, b) => (a.c.rate ?? 0) - (b.c.rate ?? 0))[0];
    out.push(`Most consistent: ${best.t.name} (${best.c.done}/${best.c.scheduled} scheduled days).`);
    if (low.t.id !== best.t.id && (low.c.rate ?? 0) < 0.6) out.push(`Most room to grow: ${low.t.name} (${low.c.done}/${low.c.scheduled}${low.c.noEntry ? `, ${low.c.noEntry} without any entry` : ''}).`);
  }
  if (m.workouts && (!catIds || d.trackers.some((t) => t.system === 'workout' && catIds.has(t.categoryId)))) {
    const n = d.workouts.filter((w) => w.type !== 'rest' && w.date >= r.from && w.date <= r.to).length;
    const rest = d.workouts.filter((w) => w.type === 'rest' && w.date >= r.from && w.date <= r.to).length;
    if (n || rest) out.push(`${n} workout${n === 1 ? '' : 's'}${rest ? ` and ${rest} recovery day${rest === 1 ? '' : 's'}` : ''}.`);
  }
  const rt = d.trackers.find((t) => t.system === 'reading');
  if (m.reading && rt && (!catIds || catIds.has(rt.categoryId))) {
    const pages = trackerRangeValue(d, rt, r.from, r.to);
    if (pages) out.push(`Read ${fmtNum(pages, 0)} pages.`);
  }
  return out;
}

function sumProfit(d: Data, r: { from: DateKey; to: DateKey }, source?: string) {
  let total = 0, days = 0;
  for (const k of range(r.from, r.to)) {
    let v: number | null;
    if (source && d.settings.profitMode === 'manual') {
      const list = (d.idx.profit.get(k) ?? []).filter((p) => p.source === source);
      v = list.length ? sum(list.map((p) => p.amount)) : null;
    } else v = profitOn(d, k);
    if (v !== null) {
      total += v;
      days++;
    }
  }
  return { total, days };
}

/* ---------------------------------------------------------------- finance */

function ProfitSection({ r, prev, source, setSource, sources }: { r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey } | null; source: string; setSource: (s: string) => void; sources: string[] }) {
  const d = useData();
  const cur = sumProfit(d, r, source || undefined);
  const before = prev ? sumProfit(d, prev, source || undefined) : null;
  const bs = buckets(r.from, r.to, d.settings.weekStart);
  const data: Point[] = bs.map((b) => {
    const s = sumProfit(d, b, source || undefined);
    return { label: b.label, value: s.days ? s.total : null, full: b.from === b.to ? shortDate(b.from) : `${shortDate(b.from)} – ${shortDate(b.to)}` };
  });
  let run = 0;
  const cum: Point[] = data.map((p) => ({ label: p.label, value: (run += p.value ?? 0) }));
  return (
    <Section title={d.settings.profitMode === 'calculated' ? 'Profit (calculated)' : 'Profit'} right={d.settings.profitMode === 'manual' && sources.length > 1 ? <Select className="w-40" ariaLabel="Business source" value={source} onChange={setSource} options={[{ value: '', label: 'All sources' }, ...sources.map((s) => ({ value: s, label: s }))]} /> : undefined}>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Total" value={<span className={cur.total < 0 ? 'text-loss' : ''}>{money(cur.total, { sign: true })}</span>} sub={<Delta cur={cur.total} prev={before && before.days ? before.total : null} money />} />
        <Stat label="Per recorded day" value={cur.days ? money(Math.round(cur.total / cur.days), { sign: true }) : '—'} sub={`${cur.days} day${cur.days === 1 ? '' : 's'} with entries`} />
      </div>
      <Card className="mt-2 p-3">
        {cur.days === 0 ? <Empty title="No profit recorded in this period" /> : (
          <>
            <BarSeries data={data} fmt={(n) => money(n)} yFmt={(n) => money(n, { compact: true, whole: true })} />
            {d.settings.showCumulative && data.length > 1 && (
              <>
                <div className="mt-3 px-1 text-[12px] text-faint">Cumulative</div>
                <LineSeries area data={cum} fmt={(n) => money(n)} yFmt={(n) => money(n, { compact: true, whole: true })} height={150} />
              </>
            )}
          </>
        )}
      </Card>
    </Section>
  );
}

function CashSection({ r, prev }: { r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey } | null }) {
  const d = useData();
  const tx = d.transactions.filter((t) => t.date >= r.from && t.date <= r.to);
  const inc = sum(tx.filter((t) => t.type === 'income').map((t) => t.amount));
  const exp = sum(tx.filter((t) => t.type === 'expense').map((t) => t.amount));
  const ptx = prev ? d.transactions.filter((t) => t.date >= prev.from && t.date <= prev.to) : [];
  const pexp = prev ? sum(ptx.filter((t) => t.type === 'expense').map((t) => t.amount)) : null;
  const pinc = prev ? sum(ptx.filter((t) => t.type === 'income').map((t) => t.amount)) : null;
  const bs = buckets(r.from, r.to, d.settings.weekStart);
  const data: Point[] = bs.map((b) => {
    const bt = tx.filter((t) => t.date >= b.from && t.date <= b.to);
    return { label: b.label, value: sum(bt.filter((t) => t.type === 'income').map((t) => t.amount)), value2: sum(bt.filter((t) => t.type === 'expense').map((t) => t.amount)) };
  });
  const byCat = new Map<string, number>();
  tx.filter((t) => t.type === 'expense').forEach((t) => byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amount));
  const cats = [...byCat].map(([k, v]) => ({ key: k, label: d.settings.expenseCategories.find((c) => c.id === k)?.name ?? k, value: v, sub: fmtPct(v / Math.max(1, exp)) })).sort((a, b) => b.value - a.value);
  return (
    <>
      <Section title="Income vs expenses">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Income" value={money(inc, { compact: true })} sub={<Delta cur={inc} prev={pinc || null} money />} />
          <Stat label="Expenses" value={money(exp, { compact: true })} sub={<Delta cur={exp} prev={pexp || null} money invert />} />
          <Stat label="Net" value={<span className={inc - exp < 0 ? 'text-loss' : ''}>{money(inc - exp, { sign: true, compact: true })}</span>} />
        </div>
        <Card className="mt-2 p-3">{tx.length ? <PairBars data={data} fmt={(n) => money(n)} names={['Income', 'Expenses']} yFmt={(n) => money(n, { compact: true, whole: true })} /> : <Empty title="No income or expenses in this period" />}</Card>
      </Section>
      {cats.length > 0 && (
        <Section title="Spending by category">
          <Card className="p-4"><RankBars rows={cats} fmt={(n) => money(n)} color={C.neutral} /></Card>
        </Section>
      )}
    </>
  );
}

function InvestSection({ r, prev }: { r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey } | null }) {
  const d = useData();
  const contrib = contributionsBetween(d, r.from, r.to);
  const pc = prev ? contributionsBetween(d, prev.from, prev.to) : null;
  const returns = sum(d.investmentEvents.filter((e) => e.type === 'return' && e.date >= r.from && e.date <= r.to).map((e) => e.amount));
  const withdrawals = sum(d.investmentEvents.filter((e) => e.type === 'withdrawal' && e.date >= r.from && e.date <= r.to).map((e) => e.amount));
  if (!contrib && !returns && !withdrawals && !pc) return null;
  return (
    <Section title="Investments">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Contributed" value={money(contrib, { compact: true })} sub={<Delta cur={contrib} prev={pc || null} money />} />
        <Stat label="Returns received" value={money(returns, { compact: true })} />
        <Stat label="Withdrawn" value={money(withdrawals, { compact: true })} />
      </div>
      <p className="mt-2 px-1 text-[12px] text-faint">Recorded amounts only. Valuation changes appear in Finances → Investments with their dates.</p>
    </Section>
  );
}

/* ---------------------------------------------------------------- habits */

function HabitsSection({ r, prev, trackers }: { r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey } | null; trackers: Tracker[] }) {
  const d = useData();
  const ui = useUI();
  const days = range(r.from, r.to);
  const scores = days.map((k) => ({ k, s: dayScore(d, k) }));
  const scored = scores.filter((x) => x.s.ratio !== null);
  const avg = scored.length ? sum(scored.map((x) => x.s.ratio!)) / scored.length : null;
  const prevScores = prev ? range(prev.from, prev.to).map((k) => dayScore(d, k)).filter((s) => s.ratio !== null) : [];
  const pavg = prevScores.length ? sum(prevScores.map((s) => s.ratio!)) / prevScores.length : null;
  const habitTrackers = trackers.filter((t) => !isFinanceTracker(t));
  const rows = habitTrackers.map((t) => ({ t, c: consistency(d, t, r.from, r.to) })).filter((x) => x.c.scheduled > 0);
  const water = trackers.find((t) => t.system === 'water');
  const meals = trackers.find((t) => t.system === 'meals');
  const bs = buckets(r.from, r.to, d.settings.weekStart);
  const scoreSeries: Point[] = bs.map((b) => {
    const xs = scores.filter((x) => x.k >= b.from && x.k <= b.to && x.s.ratio !== null);
    return { label: b.label, value: xs.length ? Math.round((sum(xs.map((x) => x.s.ratio!)) / xs.length) * 100) : null };
  });
  const workouts = d.workouts.filter((w) => w.date >= r.from && w.date <= r.to);
  const reading = trackers.find((t) => t.system === 'reading');
  const readingMinutes = reading ? sum(d.entries.filter((e) => e.trackerId === reading.id && e.date >= r.from && e.date <= r.to).map((e) => e.minutes ?? 0)) : 0;

  return (
    <>
      {d.settings.modules.score && (
        <Section title="Daily completion">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Average" value={fmtPct(avg)} sub={<Delta cur={avg ?? 0} prev={avg !== null ? pavg : null} pct />} />
            <Stat label="Days with a score" value={`${scored.length} / ${days.length}`} sub="Days with nothing recorded have no score" />
          </div>
          {scored.length > 1 && <Card className="mt-2 p-3"><BarSeries data={scoreSeries} fmt={(n) => `${n}%`} /></Card>}
        </Section>
      )}

      <Section title="Consistency by tracker">
        {rows.length === 0 ? (
          <Card><Empty title="No scheduled habits in this period" /></Card>
        ) : (
          <Card className="space-y-3 p-4">
            {rows.sort((a, b) => (b.c.rate ?? 0) - (a.c.rate ?? 0)).map(({ t, c }) => (
              <button key={t.id} type="button" className="block w-full text-left" onClick={() => ui.go('habits', 'tracker', t.id)}>
                <div className="mb-1 flex justify-between gap-2 text-[13px]">
                  <span className="truncate">{t.name}</span>
                  <span className="num shrink-0 text-muted">{c.done}/{c.scheduled} · {fmtPct(c.rate)}</span>
                </div>
                <ProgressBar value={c.rate ?? 0} color={t.color} label={t.name} />
                {(c.noEntry > 0 || c.excused > 0) && <div className="mt-0.5 text-[11px] text-faint">{c.noEntry} day{c.noEntry === 1 ? '' : 's'} without an entry{c.excused ? ` · ${c.excused} excused` : ''}</div>}
              </button>
            ))}
          </Card>
        )}
      </Section>

      {(water || meals || workouts.length > 0 || reading) && (
        <Section title="Health & learning">
          <div className="grid grid-cols-2 gap-2">
            {water && <WaterStat t={water} r={r} />}
            {meals && <MealStat t={meals} r={r} />}
            {d.settings.modules.workouts && <Stat label="Workouts" value={workouts.filter((w) => w.type !== 'rest').length} sub={`${fmtNum((workouts.filter((w) => w.type !== 'rest').length / days.length) * 7)} per week · ${workouts.filter((w) => w.type === 'rest').length} recovery`} />}
            {reading && <Stat label="Pages read" value={fmtNum(trackerRangeValue(d, reading, r.from, r.to) ?? 0, 0)} sub={readingMinutes ? `${readingMinutes} minutes` : 'minutes not logged'} />}
          </div>
        </Section>
      )}
    </>
  );
}

function WaterStat({ t, r }: { t: Tracker; r: { from: DateKey; to: DateKey } }) {
  const d = useData();
  let logged = 0, met = 0, total = 0;
  for (const k of range(r.from, r.to)) {
    const dv = trackerDay(d, t, k);
    if (dv.value === null) continue;
    logged++;
    total += dv.value;
    if (dv.status === 'done') met++;
  }
  return <Stat label="Hydration" value={logged ? `${met}/${logged}` : '—'} sub={logged ? `days at target · avg ${waterLabel(total / logged, d.settings.waterUnit)}` : 'No water logged'} />;
}

function MealStat({ t, r }: { t: Tracker; r: { from: DateKey; to: DateKey } }) {
  const d = useData();
  let logged = 0, full = 0, meals = 0;
  const n = activeSteps(t).length;
  for (const k of range(r.from, r.to)) {
    const dv = trackerDay(d, t, k);
    if (dv.value === null) continue;
    logged++;
    meals += dv.value;
    if (dv.status === 'done') full++;
  }
  return <Stat label="Meals" value={logged ? fmtNum(meals / logged) : '—'} sub={logged ? `avg of ${n} per logged day · ${full} complete days` : 'No meals logged'} />;
}

/* ---------------------------------------------------------------- tasks */

function TasksSection({ r, prev, catIds }: { r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey } | null; catIds: Set<string> | null }) {
  const d = useData();
  const count = (rr: { from: DateKey; to: DateKey }) => {
    let due = 0, done = 0;
    for (const k of range(rr.from, rr.to)) {
      for (const o of occurrencesOn(d, k)) {
        if (catIds && !catIds.has(o.task.categoryId)) continue;
        if (o.status === 'skipped') continue;
        due++;
        if (o.status === 'done') done++;
      }
    }
    const once = d.tasks.filter((t) => t.kind === 'once' && t.completedAt && (!catIds || catIds.has(t.categoryId)) && t.completedAt.slice(0, 10) >= rr.from && t.completedAt.slice(0, 10) <= addDays(rr.to, 1)).length;
    return { due, done, once };
  };
  const c = count(r);
  const p = prev ? count(prev) : null;
  if (!c.due && !c.once && !p?.once) return null;
  return (
    <Section title="Tasks">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Scheduled done" value={c.due ? `${c.done}/${c.due}` : '—'} sub={c.due ? fmtPct(c.done / c.due) + ' of occurrences' : 'No dated tasks'} />
        <Stat label="One-time completed" value={c.once} sub={<Delta cur={c.once} prev={p ? p.once : null} />} />
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- single tracker */

function TrackerFocus({ t, r, prev }: { t: Tracker; r: { from: DateKey; to: DateKey }; prev: { from: DateKey; to: DateKey } | null }) {
  const d = useData();
  if (!t) return null;
  const bs = buckets(r.from, r.to, d.settings.weekStart);
  const fmt = (v: number) => (t.kind === 'check' ? `${fmtNum(v, 0)} days` : t.kind === 'checklist' ? `${fmtNum(v)} steps` : formatValue(t, v));
  const data: Point[] = bs.map((b) => {
    const v = b.from === b.to ? trackerDay(d, t, b.from).value : trackerRangeValue(d, t, b.from, b.to);
    return { label: b.label, value: v, full: b.from === b.to ? shortDate(b.from) : `${shortDate(b.from)} – ${shortDate(b.to)}` };
  });
  const total = trackerRangeValue(d, t, r.from, r.to);
  const ptotal = prev ? trackerRangeValue(d, t, prev.from, prev.to) : null;
  const c = isFinanceTracker(t) ? null : consistency(d, t, r.from, r.to);
  const ver = versionOn(t, r.to);
  const daysWith = range(r.from, r.to).filter((k) => trackerDay(d, t, k).value !== null).length;
  const isMoney = t.kind === 'currency';
  return (
    <>
      <Section title={t.name}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label={t.aggregation === 'sum' || isMoney ? 'Total' : t.aggregation === 'average' ? 'Average' : 'Latest'} value={total === null ? '—' : fmt(total)} sub={total !== null ? <Delta cur={total} prev={ptotal} money={isMoney} /> : 'No entries'} />
          {c ? <Stat label="Consistency" value={fmtPct(c.rate)} sub={`${c.done} of ${c.scheduled} scheduled days`} /> : <Stat label="Days recorded" value={daysWith} />}
        </div>
        <Card className="mt-2 p-3">
          {data.every((p) => p.value === null) ? <Empty title="No entries in this period" body="Pick another range or log an entry." /> : d.settings.chartStyle === 'line' ? <LineSeries data={data} fmt={fmt} color={t.color} /> : <BarSeries data={data} fmt={fmt} color={t.color} target={bs.length && bs[0].from === bs[0].to && ver.targetPeriod === 'day' ? ver.target : null} />}
        </Card>
        <p className="mt-2 px-1 text-[12px] text-faint">Unit: {ver.unit || '—'} · summarized by {t.aggregation}. Gaps are days without an entry, not zeros.</p>
      </Section>
    </>
  );
}

