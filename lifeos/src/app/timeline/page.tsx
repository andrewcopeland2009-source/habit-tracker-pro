import Link from "next/link";
import { getCtx } from "@/server/context";
import { readRange, str, type SP } from "@/lib/range";
import { previousRange, startOfWeek, startOfMonth, monthKey } from "@/lib/dates";
import { loadEvents } from "@/server/repo";
import { flowTotals } from "@/lib/finance";
import { mean } from "@/lib/stats";
import { fmtDate, fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { habitConsistency } from "@/lib/habits";
import { PageHeader, Panel, EmptyState, Tag, Definition } from "@/components/ui";
import { RangeBar, ParamSelect } from "@/components/ui/RangeBar";
import { EventEditor, EventActions } from "@/components/modules/TimelineClient";
import { EVENT_CATS } from "@/lib/events";
import type { Ctx } from "@/analytics/context";
import type { DateRange } from "@/lib/dates";

const GROUPS = [{ value: "day", label: "Daily" }, { value: "week", label: "Weekly" }, { value: "month", label: "Monthly" }, { value: "quarter", label: "Quarterly" }, { value: "year", label: "Yearly" }];
const bucket = (d: string, g: string) => g === "day" ? d : g === "week" ? startOfWeek(d) : g === "month" ? monthKey(d) : g === "quarter" ? `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}` : d.slice(0, 4);

function periodStats(ctx: Ctx, r: DateRange) {
  const ds = ctx.days.filter((d) => d.date >= r.start && d.date <= r.end);
  const f = flowTotals(ctx.txs, r, "personal");
  const hab = mean(ctx.habits.map((h) => habitConsistency(h, ctx.habitRecords, r).rate));
  return [
    ["Check-ins", String(ds.length)],
    ["Avg sleep", fmtHours(mean(ds.map((d) => d.sleep?.durationMin)))],
    ["Avg mood", fmtNum(mean(ds.map((d) => d.wellbeing?.mood)))],
    ["Avg stress", fmtNum(mean(ds.map((d) => d.wellbeing?.stress)))],
    ["Avg focus", fmtHours(mean(ds.map((d) => d.productivity?.focusMin)))],
    ["Active days", String(ds.filter((d) => d.activity?.active).length)],
    ["Income", formatMoney(f.incomeCents, ctx.profile.currency)],
    ["Net spending", formatMoney(f.netExpenseCents, ctx.profile.currency)],
    ["Habit consistency", fmtPct(hab)],
  ] as const;
}

export default async function TimelinePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { c, ctx } = await getCtx();
  const events = loadEvents(c);
  const { key, range } = readRange(sp, ctx.today, ctx.days[0]?.date ?? events[0]?.date, "90d");
  const g = str(sp.group) ?? "week";
  const q = (str(sp.q) ?? "").toLowerCase();
  const cat = str(sp.cat) ?? "";
  const evs = events.filter((e) => e.date >= range.start && e.date <= range.end && (!cat || e.category === cat) && (!q || `${e.title} ${e.detail ?? ""}`.toLowerCase().includes(q)));
  const days = ctx.days.filter((d) => d.date >= range.start && d.date <= range.end && (!q || JSON.stringify(d.journal ?? {}).toLowerCase().includes(q) || d.date.includes(q)));
  const keys = [...new Set([...evs.map((e) => bucket(e.date, g)), ...(cat ? [] : days.map((d) => bucket(d.date, g)))])].sort().reverse();
  const prev = previousRange(range);
  const A = periodStats(ctx, range), B = periodStats(ctx, prev);

  return (
    <div className="space-y-4">
      <PageHeader code="16" title="Historical Timeline" subtitle="Every check-in and event, grouped any way you like. Open a date to see LIFE//OS exactly as it stood then." actions={<><RangeBar value={key} from={range.start} to={range.end} /><EventEditor today={ctx.today} autoOpen={str(sp.new) === "1"} /></>} />
      <form className="flex flex-wrap items-end gap-3" action="/timeline">
        {[...Object.entries(sp)].filter(([k]) => !["q", "cat"].includes(k)).map(([k, v]) => typeof v === "string" && <input key={k} type="hidden" name={k} value={v} />)}
        <label className="block"><span className="label">Search events & journal</span><input name="q" defaultValue={q} className="input mt-1 w-60" placeholder="keyword or date" /></label>
        <label className="block"><span className="label">Category</span><select name="cat" defaultValue={cat} className="input mt-1">{["", ...EVENT_CATS].map((x) => <option key={x} value={x}>{x || "all"}</option>)}</select></label>
        <button className="font-mono text-[10px] uppercase tracking-[.12em] px-3 py-2 border border-line hover:bg-bg-3">Apply</button>
        <div className="flex-1" />
        <ParamSelect param="group" label="Group by" value={g} options={GROUPS} />
      </form>
      <div className="grid xl:grid-cols-[1fr_340px] gap-4">
        <div className="space-y-3">
          {keys.length === 0 ? <EmptyState body="Nothing recorded in this range for these filters." /> : keys.map((k) => {
            const ev = evs.filter((e) => bucket(e.date, g) === k);
            const ds = cat ? [] : days.filter((d) => bucket(d.date, g) === k);
            return (
              <Panel key={k} title={g === "day" ? fmtDate(k, "long") : g === "week" ? `Week of ${fmtDate(k, "long")}` : k} code={`${ds.length} DAYS · ${ev.length} EVENTS`}>
                {ds.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {ds.map((d) => <Link key={d.date} href={`/timeline/${d.date}`} className="font-mono text-[10px] px-1.5 py-0.5 border border-line hover:border-accent hover:text-accent" title={`Sleep ${fmtHours(d.sleep?.durationMin)} · mood ${d.wellbeing?.mood ?? "—"}`}>{d.date.slice(5)}</Link>)}
                  </div>
                )}
                {ds.length > 1 && <p className="text-xs text-ink-3 mb-2">Avg sleep {fmtHours(mean(ds.map((d) => d.sleep?.durationMin)))} · mood {fmtNum(mean(ds.map((d) => d.wellbeing?.mood)))} · focus {fmtHours(mean(ds.map((d) => d.productivity?.focusMin)))}</p>}
                <ul className="space-y-1">
                  {ev.map((e) => (
                    <li key={e.id} className="flex items-start gap-2 text-sm">
                      <span className="font-mono text-[10px] text-ink-3 w-12 pt-0.5">{e.date.slice(5)}</span>
                      <Tag tone={e.category === "custom" ? "accent" : e.category === "goal" || e.category === "milestone" ? "pos" : "muted"}>{e.category}</Tag>
                      <div className="flex-1 min-w-0"><div>{e.link ? <Link href={e.link} className="hover:text-accent">{e.title}</Link> : e.title}</div>{e.detail && <div className="text-xs text-ink-3">{e.detail}</div>}</div>
                      <EventActions ev={e} today={ctx.today} />
                    </li>
                  ))}
                </ul>
              </Panel>
            );
          })}
        </div>
        <div className="space-y-4">
          <Panel title="Compare periods" code="CMP">
            <table className="w-full text-xs">
              <thead><tr className="micro text-left border-b border-line"><th className="py-1 font-normal">Metric</th><th className="font-normal">This</th><th className="font-normal">Previous</th></tr></thead>
              <tbody>{A.map(([l, v], i) => <tr key={l} className="border-b border-line/50"><td className="py-1 text-ink-2">{l}</td><td className="font-mono num">{v}</td><td className="font-mono num text-ink-3">{B[i][1]}</td></tr>)}</tbody>
            </table>
            <Definition>This: {fmtDate(range.start)} – {fmtDate(range.end)}. Previous: the equal-length period immediately before ({fmtDate(prev.start)} – {fmtDate(prev.end)}).</Definition>
          </Panel>
          <Panel title="Jump to date" code="GOTO">
            <form action="/timeline/go" className="flex gap-2"><input type="date" name="d" max={ctx.today} defaultValue={ctx.today} className="input flex-1" /><button className="font-mono text-[10px] uppercase px-3 border border-line hover:bg-bg-3">Open</button></form>
            <p className="text-xs text-ink-3 mt-2">The reconstructed view shows statuses and metrics computed only from data recorded up to that date.</p>
          </Panel>
          <Panel title="Month starts" code="IDX"><div className="flex flex-wrap gap-1">{[...new Set(ctx.days.map((d) => startOfMonth(d.date)))].reverse().slice(0, 24).map((m) => <Link key={m} href={`/timeline?range=custom&from=${m}&to=${m.slice(0, 8)}31&group=day`} className="font-mono text-[10px] px-1.5 py-0.5 border border-line hover:border-accent">{m.slice(0, 7)}</Link>)}</div></Panel>
        </div>
      </div>
    </div>
  );
}
