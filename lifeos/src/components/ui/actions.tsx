"use client";
/**
 * Client glue for server actions: forms, buttons and modal forms that never claim success unless the server
 * returned ok, refresh server components afterwards, and announce results through a global toaster.
 */
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, AlertTriangle } from "lucide-react";
import { Button, Modal, ConfirmButton } from "./index";
import { cn } from "@/lib/format";

type Res = { ok: true; data?: unknown; message?: string } | { ok: false; error: string };

export function toast(message: string, tone: "pos" | "alert" | "info" = "pos") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lifeos:toast", { detail: { message, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; message: string; tone: string }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-3), { id, ...d }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4200);
    };
    window.addEventListener("lifeos:toast", on);
    return () => window.removeEventListener("lifeos:toast", on);
  }, []);
  return (
    <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 pointer-events-none" role="status" aria-live="polite">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}
            className={cn("panel px-3 py-2 text-sm flex items-center gap-2 max-w-sm shadow-2xl", t.tone === "alert" ? "border-alert/50" : t.tone === "info" ? "border-info/50" : "border-pos/50")}>
            {t.tone === "alert" ? <AlertTriangle size={14} className="text-alert shrink-0" /> : <Check size={14} className="text-pos shrink-0" />}
            <span>{t.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Runs a server action, refreshes data and reports the real outcome. */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const exec = useCallback((fn: () => Promise<Res>, opts: { onOk?: (r: Res) => void; quiet?: boolean } = {}) => {
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) { setError(r.error); toast(r.error, "alert"); return; }
        if (!opts.quiet && r.message) toast(r.message);
        opts.onOk?.(r);
        router.refresh();
      } catch (e) {
        const m = e instanceof Error ? e.message : "The request failed. Nothing was saved.";
        setError(m); toast(m, "alert");
      }
    });
  }, [router]);
  return { exec, pending, error, setError };
}

export function ActionForm({ action, children, submitLabel = "Save", onDone, className, reset = false, extra }: { action: (fd: FormData) => Promise<Res>; children: ReactNode; submitLabel?: string; onDone?: () => void; className?: string; reset?: boolean; extra?: ReactNode }) {
  const { exec, pending, error } = useAction();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} className={cn("space-y-3", className)} onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); exec(() => action(fd), { onOk: () => { if (reset) ref.current?.reset(); onDone?.(); } }); }}>
      {children}
      {error && <p role="alert" className="text-xs text-alert border border-alert/30 bg-alert/5 px-2 py-1.5">{error}</p>}
      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
        {extra}
      </div>
    </form>
  );
}

export function ModalForm({ label, title, action, children, variant = "outline", size = "sm", submitLabel, wide, icon, defaultOpen = false }: { label: ReactNode; title: string; action: (fd: FormData) => Promise<Res>; children: ReactNode; variant?: "primary" | "outline" | "ghost"; size?: "sm" | "md"; submitLabel?: string; wide?: boolean; icon?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>{icon}{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        <ActionForm action={action} submitLabel={submitLabel} onDone={() => setOpen(false)}>{children}</ActionForm>
      </Modal>
    </>
  );
}

export function ActionButton({ run, children, variant = "outline", size = "sm", confirm, className, title }: { run: () => Promise<Res>; children: ReactNode; variant?: "primary" | "outline" | "ghost" | "danger"; size?: "sm" | "md"; confirm?: string; className?: string; title?: string }) {
  const { exec, pending } = useAction();
  if (confirm) return <ConfirmButton prompt={confirm} variant={variant === "danger" ? "danger" : "outline"} size={size} onConfirm={() => exec(run)}>{pending ? "…" : children}</ConfirmButton>;
  return <Button type="button" title={title} variant={variant} size={size} className={className} disabled={pending} onClick={() => exec(run)}>{pending ? "…" : children}</Button>;
}
