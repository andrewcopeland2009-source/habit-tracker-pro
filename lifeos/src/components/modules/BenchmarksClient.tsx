"use client";
import { Plus, Trash2 } from "lucide-react";
import { TextInput, TextArea, Toggle } from "@/components/ui";
import { ModalForm, ActionButton, useAction } from "@/components/ui/actions";
import { importBenchmarkAction, deleteBenchmarkAction } from "@/app/actions/misc";
import { saveSettingsAction } from "@/app/actions/data";

export function BenchmarkToggle({ on }: { on: boolean }) {
  const { exec, pending } = useAction();
  return <div aria-busy={pending}><Toggle checked={on} onChange={(v) => exec(() => saveSettingsAction({ analytics: { showPopulationBenchmarks: v } }))} label="Show external benchmarks" /></div>;
}

export function DeleteBenchmark({ id }: { id: number }) {
  return <ActionButton variant="ghost" run={() => deleteBenchmarkAction(id)} confirm="Delete dataset?"><Trash2 size={12} /></ActionButton>;
}

export function ImportBenchmark({ variables }: { variables: { key: string; label: string }[] }) {
  return (
    <ModalForm label={<><Plus size={12} />Import dataset</>} title="Import a verified benchmark dataset" action={importBenchmarkAction} wide>
      <p className="text-xs text-ink-3">Only import data from a source you can cite. Every field below is shown alongside the benchmark. Percentile placement is only offered when you provide a distribution with at least 5 percentile points.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <TextInput label="Organization" name="organization" required />
        <TextInput label="Source URL" name="url" type="url" required />
        <div className="sm:col-span-2"><TextInput label="Publication / dataset title" name="title" required /></div>
        <TextInput label="Publication date" name="publicationDate" placeholder="2023-05" />
        <TextInput label="Dataset year" name="datasetYear" placeholder="2021" />
        <TextInput label="Category" name="category" required placeholder="sleep, activity, finance…" />
        <label className="block"><span className="label">Compare with variable</span>
          <select name="metricKey" className="input mt-1 w-full" required>{variables.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}</select>
        </label>
        <TextInput label="Benchmark label" name="label" required />
        <TextInput label="Unit (must match the variable)" name="unit" required />
        <TextInput label="Demographic" name="demographic" placeholder="US adolescents 14–17" />
        <TextInput label="Region" name="region" />
        <TextInput label="Sample information" name="sampleInfo" placeholder="n = 12,400; survey" />
        <TextInput label="Median (optional)" name="median" type="number" step="any" />
        <div className="sm:col-span-2"><TextArea label="Definition" name="definition" rows={2} required /></div>
        <div className="sm:col-span-2"><TextInput label="Distribution (optional)" name="distribution" placeholder="p10:5.9, p25:6.6, p50:7.2, p75:7.8, p90:8.4" /></div>
        <div className="sm:col-span-2"><TextArea label="Limitations" name="limitations" rows={2} required /></div>
      </div>
    </ModalForm>
  );
}
