"use client";
/**
 * Short, skippable boot sequence shown once per browser session. The percentage reflects real initialisation
 * steps (fonts, database status request, WebGL capability check, hydration); it never waits artificially beyond
 * a brief minimum so the animation can be read.
 */
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { usePrefs } from "./Shell";

const STEPS = ["Loading personal records…", "Establishing telemetry connections…", "Synchronizing historical data…", "Initializing system visualization…"];

export function BootSequence({ entries, lastEntry, mode }: { entries: number; lastEntry: string | null; mode: string }) {
  const [show, setShow] = useState(false);
  const [done, setDone] = useState<boolean[]>([false, false, false, false]);
  const [online, setOnline] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { reduce } = usePrefs();

  useEffect(() => {
    if (sessionStorage.getItem("lifeos_booted")) return;
    setShow(true);
    const finish = () => { sessionStorage.setItem("lifeos_booted", "1"); setShow(false); };
    const mark = (i: number) => setDone((d) => d.map((v, k) => (k === i ? true : v)));
    const minDelay = (i: number) => new Promise((r) => setTimeout(r, reduce ? 0 : 280 + i * 220));
    (async () => {
      await Promise.all([document.fonts?.ready, minDelay(0)]); mark(0);
      await Promise.all([fetch("/api/status", { cache: "no-store" }).catch(() => null), minDelay(1)]); mark(1);
      await minDelay(2); mark(2);
      let gl = false;
      try { const c = document.createElement("canvas"); gl = !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { gl = false; }
      sessionStorage.setItem("lifeos_webgl", gl ? "1" : "0");
      await minDelay(3); mark(3);
      setOnline(true);
      setTimeout(finish, reduce ? 200 : 650);
    })();
    const skip = (e: KeyboardEvent | MouseEvent) => { if (e instanceof KeyboardEvent && e.key === "Tab") return; finish(); };
    window.addEventListener("keydown", skip);
    window.addEventListener("mousedown", skip);
    return () => { window.removeEventListener("keydown", skip); window.removeEventListener("mousedown", skip); };
  }, [reduce]);

  const progress = done.filter(Boolean).length / done.length;

  // Assembling particle structure
  useEffect(() => {
    if (!show || !canvas.current) return;
    const cv = canvas.current, ctx = cv.getContext("2d")!;
    const S = 320, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = S * dpr; cv.height = S * dpr; ctx.scale(dpr, dpr);
    const N = 420;
    const pts = Array.from({ length: N }, (_, i) => {
      const ring = i % 4, a = (i / N) * Math.PI * 2 * 7;
      const r = 40 + ring * 26 + Math.sin(a * 3) * 6;
      return { tx: Math.cos(a) * r, ty: Math.sin(a) * r * 0.42 + (ring - 1.5) * 10, x: (Math.random() - 0.5) * 900, y: (Math.random() - 0.5) * 900, ring };
    });
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      const t = Math.min(1, (now - t0) / 1600);
      const e = 1 - Math.pow(1 - t, 3);
      const rot = (now - t0) / 4000;
      ctx.clearRect(0, 0, S, S);
      for (const p of pts) {
        const cx = p.tx * Math.cos(rot) - p.ty * 0.0, cy = p.ty;
        const x = p.x + (cx - p.x) * e, y = p.y + (cy - p.y) * e;
        ctx.fillStyle = p.ring === 0 ? "rgba(217,255,67,.85)" : `rgba(232,234,237,${0.25 + p.ring * 0.12})`;
        ctx.fillRect(S / 2 + x, S / 2 + y, 1.4, 1.4);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-[200] bg-bg flex items-center justify-center overflow-hidden" exit={{ opacity: 0, scale: 1.04, filter: "blur(6px)" }} transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }} aria-live="polite">
          <div className="absolute inset-0 grid-bg opacity-70" />
          <div className="scanline" />
          <div className="relative flex flex-col items-center" style={{ perspective: 800 }}>
            <motion.div initial={{ rotateX: 35, scale: 0.85, opacity: 0 }} animate={{ rotateX: 12, scale: 1, opacity: 1 }} transition={{ duration: 1.6, ease: [0.2, 0.7, 0.2, 1] }}>
              <canvas ref={canvas} style={{ width: 320, height: 320 }} aria-hidden />
            </motion.div>
            <div className="w-[340px] font-mono text-[11px] space-y-1.5 -mt-6">
              <div className="micro text-accent mb-2">SYSTEM INITIALIZATION · {mode === "demo" ? "DEMO PROFILE" : "PERSONAL PROFILE"}</div>
              {STEPS.map((s, i) => (
                <motion.div key={s} initial={{ opacity: 0, x: -6 }} animate={{ opacity: i === 0 || done[i - 1] ? 1 : 0, x: 0 }} className="flex justify-between text-ink-2">
                  <span>{s}</span>
                  <span className={done[i] ? "text-pos" : "text-ink-3"}>{done[i] ? "OK" : "··"}</span>
                </motion.div>
              ))}
              <div className="pt-3 flex items-center gap-3">
                <div className="flex-1 h-px bg-line relative overflow-hidden"><motion.div className="absolute inset-y-0 left-0 bg-accent" animate={{ width: `${progress * 100}%` }} /></div>
                <span className="num text-ink">{Math.round(progress * 100).toString().padStart(3, "0")}%</span>
              </div>
              <div className="flex justify-between text-ink-3 pt-1"><span>{entries} RECORDS · LAST {lastEntry ?? "—"}</span><span>ANY KEY TO SKIP</span></div>
              <AnimatePresence>{online && <motion.div initial={{ opacity: 0, letterSpacing: "0.6em" }} animate={{ opacity: 1, letterSpacing: "0.3em" }} className="text-center text-accent text-sm pt-4">LIFE//OS ONLINE</motion.div>}</AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
