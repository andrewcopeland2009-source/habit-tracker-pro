"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, ArrowUpRight } from "lucide-react";
import { setDiagnosticStateAction } from "@/app/actions/misc";
import { cn } from "@/lib/format";
import { Button, Tag } from "@/components/ui";

export interface DiagnosticView {
  id: number; code: string; system: string; title: string; severity: string; observation: string; metrics: { label: string; value: string }[];
  comparison: string | null; confidence: string; uncertainty: string | null; action: string; link: string | null; state: string; lastSeen: string; firstSeen: string; occurrences: number; active: boolean;
}
const SEV: Record<string, { label: string; color: string; glyph: string }> = {
  important: { label: "Important", color: "#E06C75", glyph: "◆" },
  attention: { label: "Needs attention", color: "#E8B85A", glyph: "▲" },
  opportunity: { label: "Opportunity", color: "#6F9FFF", glyph: "●" },
  info: { label: "Informational", color: "#9299A3", glyph: "○" },
};

export function DiagnosticCard({ d, compact, recommendation }: { d: DiagnosticView; compact?: boolean; recommendation?: boolean }) {
  const [open, setOpen] = useState(!compact);
  const [pending, start] = useTransition();
  const sev = SEV[d.severity] ?? SEV.info;
  const set = (s: "open" | "acknowledged" | "dismissed" | "snoozed" | "resolved") => start(async () => { await setDiagnosticStateAction(d.id, s); });
  return (
    <motion.article layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: pending ? 0.5 : 1, y: 0 }} className="panel hover-glow border-l-2" style={{ borderLeftColor: sev.color }}>
      <button className="w-full text-left p-3 flex items-start gap-3" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 micro">
            <span className="text-ink-2">DIAGNOSTIC: {d.code}</span>
            <span style={{ color: sev.color }}>{sev.glyph} {sev.label}</span>
            <span>CONFIDENCE {d.confidence.toUpperCase()}</span>
            {d.state !== "open" && <Tag>{d.state}</Tag>}
            {!d.active && <Tag tone="pos">Condition cleared</Tag>}
          </div>
          <h3 className="text-[15px] mt-1">{d.title}</h3>
          <p className={cn("text-sm text-ink-2 mt-1", !open && "line-clamp-2")}>{d.observation}</p>
        </div>
        <ChevronDown size={15} className={cn("text-ink-3 mt-1 transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-3 pb-3 space-y-3">
              {d.metrics.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {d.metrics.map((m) => <div key={m.label} className="border border-line px-2 py-1.5"><div className="micro">{m.label}</div><div className="font-mono text-sm num">{m.value}</div></div>)}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div><div className="micro mb-0.5">{recommendation ? "SUGGESTED ADJUSTMENT" : "SUGGESTED ACTION"}</div><p className="text-ink">{d.action}</p></div>
                <div><div className="micro mb-0.5">WHAT REMAINS UNCERTAIN</div><p className="text-ink-2">{d.uncertainty}</p></div>
              </div>
              <div className="flex flex-wrap items-center gap-2 micro">
                <span>COMPARISON: {d.comparison}</span>
                <span>· FIRST SEEN {d.firstSeen.slice(0, 10)} · UPDATED {d.lastSeen.slice(0, 10)}{d.occurrences > 1 ? ` · RECURRED ${d.occurrences}×` : ""}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {d.link && <Link href={d.link} className="inline-flex items-center gap-1 border border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[.12em] hover:border-accent/50">Supporting data <ArrowUpRight size={11} /></Link>}
                {d.state === "open" && <Button size="sm" onClick={() => set("acknowledged")}>Acknowledge</Button>}
                {d.state !== "snoozed" && <Button size="sm" variant="ghost" onClick={() => set("snoozed")}>Snooze 7D</Button>}
                {d.state !== "resolved" && <Button size="sm" variant="ghost" onClick={() => set("resolved")}>Resolve</Button>}
                {d.state !== "dismissed" && <Button size="sm" variant="ghost" onClick={() => set("dismissed")}>Dismiss</Button>}
                {d.state !== "open" && <Button size="sm" variant="ghost" onClick={() => set("open")}>Reopen</Button>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
