"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { CalendarDays, CornerDownLeft, Download, Gauge, Plus, Search, Target, CheckCheck, Settings } from "lucide-react";
import { NAV, EXTRA_NAV } from "@/lib/nav";
import { VARIABLES } from "@/analytics/variables";
import { addDays, isISODate } from "@/lib/dates";
import { cn } from "@/lib/format";

interface Cmd { id: string; group: string; label: string; hint?: string; icon: React.ReactNode; run: () => void; keywords?: string }

const SYSTEM_ROUTE: Record<string, string> = { health: "/health", recovery: "/health", fitness: "/performance", productivity: "/productivity", learning: "/productivity", business: "/business", mind: "/wellbeing", social: "/social", habits: "/habits" };

export function CommandPalette({ open, onClose, today, palette, enabledModules }: { open: boolean; onClose: () => void; today: string; palette: { goals: { id: number; name: string }[]; habits: { id: number; name: string }[] }; enabledModules: string[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setQ(""); setSel(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);

  const go = (href: string) => () => { router.push(href); onClose(); };
  const cmds = useMemo<Cmd[]>(() => {
    const out: Cmd[] = [];
    const ql = q.trim().toLowerCase();
    // Date commands
    const dateTarget = isISODate(q.trim()) ? q.trim() : ql === "today" ? today : ql === "yesterday" ? addDays(today, -1) : null;
    if (dateTarget) {
      out.push({ id: "date-checkin", group: "Dates", label: `Open check-in for ${dateTarget}`, icon: <CalendarDays size={14} />, run: go(`/checkin?date=${dateTarget}`) });
      out.push({ id: "date-view", group: "Dates", label: `Reconstructed view of ${dateTarget}`, icon: <CalendarDays size={14} />, run: go(`/timeline/${dateTarget}`) });
    }
    for (const n of [...NAV, ...EXTRA_NAV]) if (!n.module || enabledModules.includes(n.module)) out.push({ id: "nav" + n.href, group: "Navigate", label: `${n.n} ${n.label}`, icon: <n.icon size={14} />, run: go(n.href), keywords: n.keywords });
    out.push(
      { id: "new-checkin", group: "Create", label: "Record tonight's check-in", icon: <Plus size={14} />, run: go("/checkin") },
      { id: "new-tx", group: "Create", label: "New transaction", icon: <Plus size={14} />, run: go("/finance?new=tx") },
      { id: "new-goal", group: "Create", label: "New goal", icon: <Plus size={14} />, run: go("/goals?new=1") },
      { id: "new-habit", group: "Create", label: "New habit", icon: <Plus size={14} />, run: go("/habits?new=1") },
      { id: "new-event", group: "Create", label: "Add timeline event", icon: <Plus size={14} />, run: go("/timeline?new=1") },
      { id: "new-session", group: "Create", label: "Log exercise session", icon: <Plus size={14} />, run: go("/performance?new=1") },
      { id: "new-exp", group: "Create", label: "New personal experiment", icon: <Plus size={14} />, run: go("/lab?tab=experiments&new=1") },
      { id: "new-metric", group: "Create", label: "New custom metric", icon: <Plus size={14} />, run: go("/settings?tab=metrics") },
    );
    for (const g of palette.goals) out.push({ id: "goal" + g.id, group: "Goals", label: g.name, icon: <Target size={14} />, run: go(`/goals#goal-${g.id}`) });
    for (const h of palette.habits) out.push({ id: "habit" + h.id, group: "Habits", label: h.name, icon: <CheckCheck size={14} />, run: go(`/habits#habit-${h.id}`) });
    for (const v of VARIABLES) out.push({ id: "m" + v.key, group: "Metrics", label: v.label, hint: v.unit, icon: <Gauge size={14} />, run: go(SYSTEM_ROUTE[v.system] ?? "/diagnostics") });
    for (const [tab, label] of [["appearance", "Appearance"], ["preferences", "Preferences"], ["targets", "Targets"], ["analytics", "Analytics"], ["metrics", "Custom metrics"], ["data", "Data & backups"], ["privacy", "Privacy & AI"]])
      out.push({ id: "set" + tab, group: "Settings", label: `Settings → ${label}`, icon: <Settings size={14} />, run: go(`/settings?tab=${tab}`) });
    out.push(
      { id: "exp-json", group: "Export", label: "Export all data (JSON)", icon: <Download size={14} />, run: () => { window.location.href = "/api/export?format=json"; onClose(); } },
      { id: "exp-csv", group: "Export", label: "Export daily entries (CSV)", icon: <Download size={14} />, run: () => { window.location.href = "/api/export?format=csv&table=daily"; onClose(); } },
      { id: "exp-tx", group: "Export", label: "Export transactions (CSV)", icon: <Download size={14} />, run: () => { window.location.href = "/api/export?format=csv&table=transactions"; onClose(); } },
    );
    if (!ql) return out.filter((c) => c.group !== "Metrics" && c.group !== "Habits");
    return out.filter((c) => `${c.label} ${c.group} ${c.keywords ?? ""}`.toLowerCase().includes(ql) || c.group === "Dates");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, palette, today, enabledModules]);

  useEffect(() => setSel(0), [q]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(cmds.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); cmds[sel]?.run(); }
    else if (e.key === "Escape") onClose();
  };
  useEffect(() => { document.getElementById(`cmd-${sel}`)?.scrollIntoView({ block: "nearest" }); }, [sel]);

  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-3 bg-black/60 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div role="dialog" aria-modal="true" aria-label="Command palette" initial={{ y: -10, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.18 }} className="panel panel-ticks w-full max-w-xl overflow-hidden">
            <div className="flex items-center gap-2 px-3 border-b border-line">
              <Search size={15} className="text-ink-3" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search modules, metrics, goals, dates (YYYY-MM-DD), actions…" className="flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-ink-3" aria-controls="cmd-list" aria-activedescendant={`cmd-${sel}`} role="combobox" aria-expanded />
              <kbd className="micro">ESC</kbd>
            </div>
            <ul id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto scroll-thin py-1">
              {cmds.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-3">No matches</li>}
              {cmds.map((c, i) => {
                const header = c.group !== lastGroup ? (lastGroup = c.group) : null;
                return (
                  <li key={c.id}>
                    {header && <div className="micro px-4 pt-2 pb-1">{header}</div>}
                    <button id={`cmd-${i}`} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={c.run} className={cn("w-full flex items-center gap-3 px-4 py-2 text-left text-sm", i === sel ? "bg-bg-3 text-ink" : "text-ink-2")}>
                      <span className={i === sel ? "text-accent" : "text-ink-3"}>{c.icon}</span>
                      <span className="flex-1 truncate">{c.label}</span>
                      {c.hint && <span className="micro">{c.hint}</span>}
                      {i === sel && <CornerDownLeft size={12} className="text-ink-3" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
