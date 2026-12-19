"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { TextInput, EmptyState, Button } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import type { JournalData } from "@/lib/types";

const LABELS: [keyof JournalData, string][] = [["wentWell", "Went well"], ["heldBack", "Held me back"], ["learned", "Learned"], ["adjustment", "Tomorrow"], ["significantEvent", "Event"], ["freeText", "Notes"]];

/** Private journal browser. Entries are local-only and never sent anywhere. */
export function JournalList({ entries }: { entries: { date: string; j: JournalData; mood: number | null }[] }) {
  const [q, setQ] = useState("");
  const [n, setN] = useState(20);
  const hits = useMemo(() => { const s = q.toLowerCase(); return entries.filter((e) => !s || LABELS.some(([k]) => (e.j[k] ?? "").toLowerCase().includes(s))); }, [entries, q]);
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <div className="flex-1"><TextInput label="Search journal" value={q} onChange={(e) => setQ(e.target.value)} placeholder="word or phrase" /></div>
        <span className="micro flex items-center gap-1 pb-2"><Lock size={10} />Stored locally · never transmitted</span>
      </div>
      {hits.length === 0 ? <EmptyState compact title={entries.length ? "NO MATCHES" : "NO ENTRIES"} body={entries.length ? "No entries contain that text." : "Reflections from step 7 of the check-in appear here."} /> : (
        <ul className="space-y-2">
          {hits.slice(0, n).map((e) => (
            <li key={e.date} className="border border-line p-3 hover:border-line-2 transition-colors">
              <div className="flex items-center justify-between mb-1.5">
                <span className="micro">{fmtDate(e.date, "long")}{e.mood != null && ` · mood ${e.mood}/10`}</span>
                <Link href={`/checkin?date=${e.date}`} className="micro text-info hover:underline">Edit</Link>
              </div>
              <dl className="grid gap-1 text-sm">
                {LABELS.filter(([k]) => e.j[k]).map(([k, l]) => <div key={k} className="grid grid-cols-[90px_1fr] gap-2"><dt className="text-ink-3 text-xs pt-0.5">{l}</dt><dd className="whitespace-pre-wrap">{e.j[k]}</dd></div>)}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {hits.length > n && <Button size="sm" variant="ghost" onClick={() => setN(n + 20)}>Show more</Button>}
    </div>
  );
}
