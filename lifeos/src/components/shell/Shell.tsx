"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { ChevronsLeft, ChevronsRight, Menu, MoonStar, Search, X, Database, FlaskConical } from "lucide-react";
import { NAV, EXTRA_NAV } from "@/lib/nav";
import { cn, setDateFormat, type DateFormat } from "@/lib/format";
import { setWeekStart } from "@/lib/dates";
import { CommandPalette } from "./CommandPalette";
import { BootSequence } from "./BootSequence";
import { BackgroundField } from "./BackgroundField";
import { setModeAction } from "@/app/actions/data";
import { Toaster } from "@/components/ui/actions";

export interface ShellPrefs {
  graphics: "low" | "medium" | "high" | "cinematic";
  animation: "off" | "subtle" | "full";
  reducedMotion: "system" | "on" | "off";
  backgroundEffects: boolean;
  bootSequence: boolean;
  sidebar: "expanded" | "collapsed" | "auto";
  enabledModules: string[];
  checkinTime?: string;
  dateFormat?: DateFormat;
  weekStartsMonday?: boolean;
}

const PrefsCtx = createContext<ShellPrefs & { reduce: boolean }>({
  graphics: "high", animation: "full", reducedMotion: "system", backgroundEffects: true, bootSequence: true, sidebar: "auto", enabledModules: [], reduce: false,
});
export const usePrefs = () => useContext(PrefsCtx);

export interface ShellProps {
  children: ReactNode;
  mode: "personal" | "demo";
  prefs: ShellPrefs;
  profileName: string | null;
  lastEntry: string | null;
  today: string;
  entries: number;
  timeZone: string;
  palette: { goals: { id: number; name: string }[]; habits: { id: number; name: string }[] };
}

function useSystemReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(m.matches);
    const f = () => setR(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return r;
}

/** Shows a reminder pill once the configured check-in time has passed and today has no entry yet. */
function CheckinDue({ timeZone, time, done }: { timeZone: string; time?: string; done: boolean }) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!time || done) { setDue(false); return; }
    const f = () => { const hm = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()); setDue(hm >= time); };
    f();
    const t = setInterval(f, 30000);
    return () => clearInterval(t);
  }, [timeZone, time, done]);
  if (!due) return null;
  return <Link href="/checkin" className="hidden md:flex items-center gap-1.5 border border-accent/50 text-accent px-2 py-1 font-mono text-[10px] tracking-[.14em] uppercase animate-pulse" title={`Your check-in time (${time}) has passed`}>Check-in due</Link>;
}

function Clock({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <span className="font-mono text-[11px] text-ink-3">--:--:--</span>;
  let s = "";
  try {
    s = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(now);
  } catch {
    s = now.toLocaleTimeString();
  }
  return <span className="font-mono text-[11px] num text-ink-2">{s}</span>;
}

export function Shell(p: ShellProps) {
  // Display preferences are applied before any child renders so client-formatted dates match the server.
  setDateFormat(p.prefs.dateFormat ?? "DD MMM YYYY");
  setWeekStart(p.prefs.weekStartsMonday ?? true);
  const pathname = usePathname();
  const sysReduce = useSystemReducedMotion();
  const reduce = p.prefs.reducedMotion === "on" || (p.prefs.reducedMotion === "system" && sysReduce) || p.prefs.animation === "off";
  const [collapsed, setCollapsed] = useState(p.prefs.sidebar === "collapsed");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    if (p.prefs.sidebar !== "auto") return;
    const saved = localStorage.getItem("lifeos_sidebar");
    if (saved) setCollapsed(saved === "collapsed");
  }, [p.prefs.sidebar]);
  const toggle = useCallback(() => {
    setCollapsed((c) => {
      localStorage.setItem("lifeos_sidebar", !c ? "collapsed" : "expanded");
      return !c;
    });
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const items = NAV.filter((n) => !n.module || p.prefs.enabledModules.includes(n.module));
  const current = [...NAV, ...EXTRA_NAV].find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)));
  const ctx = useMemo(() => ({ ...p.prefs, reduce }), [p.prefs, reduce]);
  const bare = pathname.startsWith("/onboarding") || pathname.startsWith("/reports/print");

  if (bare) {
    return (
      <PrefsCtx.Provider value={ctx}>
        <MotionConfig reducedMotion={reduce ? "always" : "never"}>{p.children}<Toaster /></MotionConfig>
      </PrefsCtx.Provider>
    );
  }

  const nav = (
    <nav aria-label="Modules" className="flex-1 overflow-y-auto scroll-thin py-2">
      <ul>
        {[...items, ...EXTRA_NAV].map((n) => {
          const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
          const Icon = n.icon;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                title={collapsed ? `${n.n} — ${n.label}` : undefined}
                className={cn("relative flex items-center gap-3 mx-2 px-2.5 py-[7px] rounded-sm group transition-colors", active ? "text-ink" : "text-ink-2 hover:text-ink hover:bg-bg-3")}
              >
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 bg-bg-3 border-l-2 border-accent rounded-sm" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                <span className={cn("relative font-mono text-[10px] w-5 num", active ? "text-accent" : "text-ink-3")}>{n.n}</span>
                <Icon size={15} className="relative shrink-0" strokeWidth={1.5} />
                {!collapsed && <span className="relative text-[13px] truncate">{n.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <PrefsCtx.Provider value={ctx}>
      <MotionConfig reducedMotion={reduce ? "always" : "never"}>
        {p.prefs.bootSequence && <BootSequence entries={p.entries} lastEntry={p.lastEntry} mode={p.mode} />}
        {p.prefs.backgroundEffects && <BackgroundField />}
        <div className="relative z-[1] flex min-h-dvh">
          {/* Desktop sidebar */}
          <motion.aside animate={{ width: collapsed ? 64 : 236 }} transition={{ duration: 0.25, ease: [0.2, 0.7, 0.2, 1] }} className="hidden md:flex sticky top-0 h-dvh flex-col border-r border-line bg-bg/90 backdrop-blur-sm shrink-0 no-print">
            <div className="flex items-center gap-2 h-14 px-4 border-b border-line">
              <Link href="/" className="font-mono font-semibold tracking-[.12em] text-[13px] whitespace-nowrap">
                {collapsed ? <span className="text-accent">L//</span> : <>LIFE<span className="text-accent">//</span>OS</>}
              </Link>
            </div>
            {nav}
            <div className="border-t border-line p-2 space-y-1">
              <button onClick={toggle} className="w-full flex items-center gap-2 px-2.5 py-2 text-ink-3 hover:text-ink text-xs font-mono uppercase tracking-[.12em]" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
                {collapsed ? <ChevronsRight size={14} /> : <><ChevronsLeft size={14} /> Collapse</>}
              </button>
            </div>
          </motion.aside>

          {/* Mobile drawer */}
          <AnimatePresence>
            {mobileOpen && (
              <motion.div className="fixed inset-0 z-[70] md:hidden flex" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
                <motion.aside initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }} transition={{ duration: 0.25 }} className="relative w-[260px] bg-bg border-r border-line flex flex-col">
                  <div className="flex items-center justify-between h-14 px-4 border-b border-line">
                    <span className="font-mono font-semibold tracking-[.12em] text-[13px]">LIFE<span className="text-accent">//</span>OS</span>
                    <button onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={16} /></button>
                  </div>
                  {nav}
                </motion.aside>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex-1 min-w-0 flex flex-col">
            <header className="sticky top-0 z-40 h-14 flex items-center gap-3 px-3 md:px-6 border-b border-line bg-bg/85 backdrop-blur-md no-print">
              <button className="md:hidden text-ink-2" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0 text-xs font-mono uppercase tracking-[.12em]">
                <Link href="/" className="text-ink-3 hover:text-ink hidden sm:inline">LIFE//OS</Link>
                <span className="text-ink-3 hidden sm:inline">/</span>
                <AnimatePresence mode="wait">
                  <motion.span key={current?.href ?? pathname} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="text-ink truncate">
                    {current ? `${current.n} ${current.label}` : pathname}
                  </motion.span>
                </AnimatePresence>
              </nav>
              <div className="flex-1" />
              {p.mode === "demo" && (
                <form action={setModeAction}>
                  <input type="hidden" name="mode" value="personal" />
                  <button className="flex items-center gap-1.5 border border-warn/50 text-warn px-2 py-1 font-mono text-[10px] tracking-[.14em] uppercase hover:bg-warn/10" title="Synthetic demonstration profile — click to return to your personal records">
                    <FlaskConical size={12} /> Demo data · exit
                  </button>
                </form>
              )}
              <button onClick={() => setPaletteOpen(true)} className="hidden sm:flex items-center gap-2 border border-line px-2.5 py-1.5 text-ink-3 hover:text-ink hover:border-line-2 text-xs" aria-label="Open command palette">
                <Search size={13} /> <span className="font-mono text-[10px] tracking-[.12em]">CTRL K</span>
              </button>
              <div className="hidden lg:flex items-center gap-3 pl-3 border-l border-line">
                <span className="flex items-center gap-1.5 micro" title="Local SQLite database connected">
                  <Database size={11} className="text-pos" /> DB ONLINE
                </span>
                <span className="micro">LAST ENTRY <span className="text-ink-2 num">{p.lastEntry ?? "NONE"}</span></span>
                <Clock timeZone={p.timeZone} />
              </div>
              <CheckinDue timeZone={p.timeZone} time={p.prefs.checkinTime} done={p.lastEntry === p.today} />
              <Link href="/checkin" className="flex items-center gap-1.5 bg-accent text-bg px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-[.14em] uppercase hover:bg-accent/90 active:translate-y-px">
                <MoonStar size={13} /> <span className="hidden sm:inline">Check-in</span>
              </Link>
            </header>
            {p.mode === "demo" && (
              <div className="bg-warn/10 border-b border-warn/30 text-warn text-[11px] font-mono tracking-[.1em] uppercase px-4 py-1.5 text-center no-print" role="note">
                Demonstration mode — every value on this screen is synthetic and stored separately from your personal records
              </div>
            )}
            <main id="main" className="flex-1 px-3 md:px-6 py-5 md:py-6 max-w-[1680px] w-full mx-auto">{p.children}</main>
          </div>
        </div>
        <Toaster />
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} today={p.today} palette={p.palette} enabledModules={p.prefs.enabledModules} />
      </MotionConfig>
    </PrefsCtx.Provider>
  );
}
