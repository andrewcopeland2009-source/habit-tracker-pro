"use client";
/** Understated ambient canvas: drifting particles, faint links and the occasional signal. Pauses when the tab is hidden. */
import { useEffect, useRef } from "react";
import { usePrefs } from "./Shell";

export function BackgroundField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { graphics, reduce } = usePrefs();
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const count = { low: 18, medium: 36, high: 56, cinematic: 80 }[graphics];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0, raf = 0, running = true;
    const resize = () => { w = window.innerWidth; h = window.innerHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const pts = Array.from({ length: count }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.08, vy: (Math.random() - 0.5) * 0.08 }));
    let signal: { a: number; b: number; t: number } | null = null;
    let last = performance.now();
    const draw = (now: number) => {
      if (!running) return;
      const dt = Math.min(50, now - last); last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        if (!reduce) { p.x += p.vx * dt * 0.06; p.y += p.vy * dt * 0.06; }
        if (p.x < 0) p.x += w; if (p.x > w) p.x -= w; if (p.y < 0) p.y += h; if (p.y > h) p.y -= h;
      }
      ctx.lineWidth = 0.5;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y, d = dx * dx + dy * dy;
        if (d < 26000) { ctx.strokeStyle = `rgba(146,153,163,${0.05 * (1 - d / 26000)})`; ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke(); }
      }
      ctx.fillStyle = "rgba(232,234,237,.22)";
      for (const p of pts) ctx.fillRect(p.x, p.y, 1.2, 1.2);
      if (!reduce) {
        if (!signal && Math.random() < 0.004) {
          const a = Math.floor(Math.random() * pts.length);
          let b = -1, best = 1e9;
          pts.forEach((q, k) => { const d = (q.x - pts[a].x) ** 2 + (q.y - pts[a].y) ** 2; if (k !== a && d < best) { best = d; b = k; } });
          if (b >= 0) signal = { a, b, t: 0 };
        }
        if (signal) {
          signal.t += dt / 1400;
          const A = pts[signal.a], B = pts[signal.b];
          const x = A.x + (B.x - A.x) * signal.t, y = A.y + (B.y - A.y) * signal.t;
          const g = ctx.createRadialGradient(x, y, 0, x, y, 10);
          g.addColorStop(0, "rgba(217,255,67,.5)"); g.addColorStop(1, "rgba(217,255,67,0)");
          ctx.fillStyle = g; ctx.fillRect(x - 10, y - 10, 20, 20);
          if (signal.t >= 1) signal = null;
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const vis = () => { running = !document.hidden; if (running) { last = performance.now(); raf = requestAnimationFrame(draw); } else cancelAnimationFrame(raf); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("resize", resize);
    return () => { running = false; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", vis); window.removeEventListener("resize", resize); };
  }, [graphics, reduce]);
  return (
    <div aria-hidden className="fixed inset-0 z-0 pointer-events-none no-print">
      <div className="absolute inset-0 grid-bg opacity-60" />
      <div className="absolute inset-0" style={{ background: "radial-gradient(1200px 600px at 70% -10%, rgba(111,159,255,.06), transparent 60%), radial-gradient(900px 500px at 10% 110%, rgba(217,255,67,.035), transparent 60%)" }} />
      <canvas ref={ref} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
