import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx } from "@/server/context";
import { sliceCtx } from "@/analytics/context";
import { systemStates } from "@/analytics/status";
import { summaryMetrics } from "@/analytics/summary";
import { addDays, isISODate } from "@/lib/dates";
import { loadEvents } from "@/server/repo";
import { fmtDate, fmtHours } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { SYSTEM_BY_KEY } from "@/lib/systems";
import { PageHeader, Panel, Metric, StatusBadge, EmptyState, KV, Tag, Definition } from "@/components/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default async function DatePage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isISODate(date)) notFound();
  const { c, ctx: full } = await getCtx();
  if (date > full.today) notFound();
  const ctx = sliceCtx(full, date);
  const day = ctx.days.find((d) => d.date === date);
  const states = systemStates(ctx);
  const metrics = summaryMetrics(ctx, ["avg_sleep", "focus", "habit_consistency", "energy_trend", "cash_flow", "goal_progress"]);
  const events = loadEvents(c).filter((e) => e.date === date);
  const txs = ctx.txs.filter((t) => t.date === date);
  const habits = ctx.habitRecords.filter((r) => r.date === date);
  const hname = new Map(full.habits.map((h) => [h.id, h.name]));
  const Row = ({ k, v }: { k: string; v: unknown }) => <KV k={k} v={v == null || v === "" ? <span className="text-ink-3">not recorded</span> : String(v)} />;
  return (
    <div className="space-y-4">
      <PageHeader code="16·R" title={fmtDate(date, "long")} subtitle="Reconstructed view: every figure below uses only data recorded on or before this date." actions={
        <div className="flex gap-1">
          <Link aria-label="Previous day" href={`/timeline/${addDays(date, -1)}`} className="p-2 border border-line hover:bg-bg-3"><ChevronLeft size={14} /></Link>
          {date < full.today && <Link aria-label="Next day" href={`/timeline/${addDays(date, 1)}`} className="p-2 border border-line hover:bg-bg-3"><ChevronRight size={14} /></Link>}
          <Link href={`/checkin?date=${date}`} className="font-mono text-[10px] uppercase tracking-[.12em] px-3 py-2 border border-line hover:bg-bg-3">{day ? "Edit this entry" : "Record this date"}</Link>
          <Link href="/timeline" className="font-mono text-[10px] uppercase tracking-[.12em] px-3 py-2 border border-line hover:bg-bg-3">Return to timeline</Link>
        </div>} />
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">{metrics.map((m) => <Metric key={m.key} label={m.label} value={m.value} sub={m.sub} />)}</div>
      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="System status as of this date" code="SYS" className="xl:col-span-1">
          <ul className="space-y-1.5">{states.map((s) => <li key={s.key} className="flex items-center justify-between gap-2 text-sm"><span>{SYSTEM_BY_KEY[s.key].label}</span><StatusBadge status={s.status} /></li>)}</ul>
          <Definition>Computed with the same rules as today, applied to the data that existed on {fmtDate(date)}.</Definition>
        </Panel>
        <Panel title="Check-in record" code="REC" className="xl:col-span-2">
          {!day ? <EmptyState compact title="NO ENTRY" body="No check-in was recorded for this date. Missing days are left blank in every chart." /> : (
            <div className="grid md:grid-cols-2 gap-x-6">
              <div>
                <div className="label mt-1 mb-1">Sleep</div>
                <Row k="Bedtime" v={day.sleep?.bedtime} /><Row k="Wake" v={day.sleep?.wakeTime} /><Row k="Duration" v={day.sleep?.durationMin != null ? fmtHours(day.sleep.durationMin) : null} /><Row k="Quality" v={day.sleep?.quality} /><Row k="Morning energy" v={day.sleep?.morningEnergy} />
                <div className="label mt-3 mb-1">Activity</div>
                <Row k="Active" v={day.activity?.active == null ? null : day.activity.active ? `yes · ${day.activity.activityType ?? ""} ${day.activity.durationMin ?? ""} min` : "rest day"} /><Row k="Discomfort" v={day.activity?.discomfort} /><Row k="Regular meals" v={day.activity?.regularMeals} />
              </div>
              <div>
                <div className="label mt-1 mb-1">Work & learning</div>
                <Row k="Job / business / learning" v={day.productivity ? `${day.productivity.jobHours ?? "—"} / ${day.productivity.businessHours ?? "—"} / ${day.productivity.learningHours ?? "—"} h` : null} /><Row k="Focus" v={day.productivity?.focusMin != null ? fmtHours(day.productivity.focusMin) : null} /><Row k="Tasks" v={day.productivity?.tasksCompleted != null ? `${day.productivity.tasksCompleted}/${day.productivity.tasksPlanned ?? "?"}` : null} />
                <div className="label mt-3 mb-1">Mind & social</div>
                <Row k="Mood / stress" v={day.wellbeing ? `${day.wellbeing.mood ?? "—"} / ${day.wellbeing.stress ?? "—"}` : null} /><Row k="Social time" v={day.social?.socialMin != null ? `${day.social.socialMin} min` : null} />
              </div>
              {day.journal && Object.values(day.journal).some(Boolean) && <div className="md:col-span-2 mt-3 text-sm border-t border-line pt-2"><div className="label mb-1">Reflection</div>{[day.journal.wentWell, day.journal.heldBack, day.journal.learned, day.journal.adjustment].filter(Boolean).map((x, i) => <p key={i} className="text-ink-2">{x}</p>)}</div>}
            </div>
          )}
        </Panel>
      </div>
      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Habits" code="HAB">{habits.length ? <ul className="text-sm space-y-1">{habits.map((h) => <li key={h.habitId} className="flex justify-between"><span>{hname.get(h.habitId)}</span><Tag tone={h.status === "done" ? "pos" : "muted"}>{h.status}</Tag></li>)}</ul> : <p className="text-sm text-ink-3">No habit records.</p>}</Panel>
        <Panel title="Transactions" code="FIN">{txs.length ? <ul className="text-sm space-y-1">{txs.map((t) => <li key={t.id} className="flex justify-between gap-2"><span className="truncate">{t.category} <span className="micro">{t.type}</span></span><span className="font-mono">{formatMoney(t.amountCents, full.profile.currency)}</span></li>)}</ul> : <p className="text-sm text-ink-3">No transactions.</p>}</Panel>
        <Panel title="Events" code="EVT">{events.length ? <ul className="text-sm space-y-1">{events.map((e) => <li key={e.id}><Tag tone="muted">{e.category}</Tag> {e.title}</li>)}</ul> : <p className="text-sm text-ink-3">No events.</p>}</Panel>
      </div>
    </div>
  );
}
