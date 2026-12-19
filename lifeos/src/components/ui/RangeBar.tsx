"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition, useState } from "react";
import { RANGE_PRESETS, type RangeKey } from "@/lib/dates";
import { Segmented } from "./index";

export function RangeBar({ value, from, to }: { value: RangeKey; from: string; to: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState(value === "custom");
  const push = (params: Record<string, string>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(params)) q.set(k, v);
    start(() => router.push(`${path}?${q.toString()}`, { scroll: false }));
  };
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <Segmented
        size="sm"
        label="Date range"
        value={custom ? "custom" : value}
        onChange={(v) => { if (v === "custom") setCustom(true); else { setCustom(false); push({ range: v }); } }}
        options={[...RANGE_PRESETS.map((p) => ({ value: p.key as string, label: p.label })), { value: "custom", label: "Custom" }]}
      />
      {custom && (
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); push({ range: "custom", from: String(f.get("from")), to: String(f.get("to")) }); }}>
          <input type="date" name="from" defaultValue={from} className="input py-1 text-xs w-[140px]" aria-label="From" />
          <input type="date" name="to" defaultValue={to} className="input py-1 text-xs w-[140px]" aria-label="To" />
          <button className="border border-line px-2 py-1 font-mono text-[10px] uppercase tracking-[.12em] hover:border-accent/60">Apply</button>
        </form>
      )}
      {pending && <span className="micro text-accent">UPDATING…</span>}
    </div>
  );
}

/** A select bound to one URL search param. */
export function ParamSelect({ param, value, options, label }: { param: string; value: string; options: { value: string; label: string }[]; label: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-2">
      <span className="micro">{label}</span>
      <select className="input py-1 text-xs" value={value} onChange={(e) => { const q = new URLSearchParams(sp.toString()); q.set(param, e.target.value); router.push(`${path}?${q}`, { scroll: false }); }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
