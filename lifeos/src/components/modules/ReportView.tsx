import Link from "next/link";
import type { Report } from "@/analytics/reports";
import { fmtDate, fmtPct, cn } from "@/lib/format";

/** Shared rendering for on-screen and printable reports (server component). */
export function ReportView({ r, print }: { r: Report; print?: boolean }) {
  return (
    <article className={cn("space-y-4", print && "text-black")}>
      <header className={cn("border-b pb-3", print ? "border-black/30" : "border-line")}>
        <div className={cn("font-mono text-[10px] uppercase tracking-[.2em]", print ? "text-black/60" : "text-ink-3")}>LIFE//OS · {r.kind} report</div>
        <h1 className="text-2xl font-semibold mt-1">{fmtDate(r.period.start, "long")} – {fmtDate(r.period.end, "long")}</h1>
        <p className={cn("text-sm", print ? "text-black/70" : "text-ink-2")}>Compared with {fmtDate(r.previous.start)} – {fmtDate(r.previous.end)} · data completeness {fmtPct(r.completeness)} · generated from data recorded up to {fmtDate(r.generatedFor)}</p>
      </header>
      {r.sections.map((s) => (
        <section key={s.title} className={cn("break-inside-avoid", !print && "panel p-4")}>
          <h2 className={cn("font-mono text-[11px] uppercase tracking-[.16em] mb-2", print ? "text-black/70" : "text-accent")}>{s.title}</h2>
          {s.items.length === 0 ? <p className={print ? "text-black/60 text-sm" : "text-ink-3 text-sm"}>Insufficient observations for this period.</p> : (
            <ul className="space-y-1 text-sm">
              {s.items.map((it, i) => (
                <li key={i} className="flex gap-2">
                  <span className={cn("mt-[7px] w-1.5 h-1.5 shrink-0", it.tone === "pos" ? "bg-emerald-500" : it.tone === "neg" ? "bg-amber-500" : print ? "bg-black/40" : "bg-ink-3")} />
                  <span>{it.link && !print ? <Link href={it.link} className="hover:text-accent">{it.text}</Link> : it.text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <footer className={cn("text-xs pt-2", print ? "text-black/60" : "text-ink-3")}>All figures come from your own records. Comparisons and observations are descriptive; associations are not causes. Missing days are excluded, not counted as zero.</footer>
    </article>
  );
}
