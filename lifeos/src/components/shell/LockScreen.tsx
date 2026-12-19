"use client";
import { useActionState } from "react";
import { unlockAction } from "@/app/actions/data";

export function LockScreen() {
  const [state, action, pending] = useActionState(unlockAction, { error: null as string | null });
  return (
    <div className="min-h-dvh flex items-center justify-center grid-bg">
      <form action={action} className="panel panel-ticks p-6 w-[340px] space-y-4">
        <div className="font-mono tracking-[.14em] text-sm">LIFE<span className="text-accent">//</span>OS · LOCKED</div>
        <p className="text-xs text-ink-3">Local access protection is on. This screen gates the interface only; it does not encrypt the database file.</p>
        <label className="label block" htmlFor="pw">Password</label>
        <input id="pw" name="password" type="password" autoFocus className="input" required />
        {state.error && <p className="text-xs text-alert" role="alert">{state.error}</p>}
        <button disabled={pending} className="w-full bg-accent text-bg font-mono text-[11px] uppercase tracking-[.14em] py-2">{pending ? "Verifying…" : "Unlock"}</button>
      </form>
    </div>
  );
}
