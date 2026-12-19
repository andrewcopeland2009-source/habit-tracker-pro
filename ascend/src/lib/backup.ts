import { SCHEMA_VERSION, TABLES, db, type TableName } from '../db/db';
import type { Data } from './metrics';
import { todayKey } from './date';

export interface Backup {
  app: 'ascend';
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<TableName, unknown[]>>;
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

async function dataUrlToBlob(u: string): Promise<Blob> {
  const res = await fetch(u);
  return res.blob();
}

export async function buildBackup(includeAttachments = true): Promise<Backup> {
  const tables: Backup['tables'] = {};
  await db.transaction('r', TABLES.map((t) => db[t]), async () => {
    for (const t of TABLES) {
      if (t === 'attachments' && !includeAttachments) continue;
      tables[t] = await db[t].toArray();
    }
  });
  if (tables.attachments) {
    tables.attachments = await Promise.all(
      (tables.attachments as { id: string; blob: Blob; type: string; createdAt: string }[]).map(async (a) => ({ ...a, blob: await blobToDataUrl(a.blob) })),
    );
  }
  return { app: 'ascend', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

const KEYS: Record<TableName, string> = {
  categories: 'id', trackers: 'id', entries: 'id', tasks: 'id', taskEvents: 'id', goals: 'id', profit: 'id', transactions: 'id',
  recurring: 'id', investments: 'id', investmentEvents: 'id', books: 'id', workouts: 'id', journal: 'date', attachments: 'id', settings: 'key',
};

const isInt = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n);

/** Checks a parsed file before anything is written. Returns per-table counts or a list of problems. */
export function validateBackup(raw: unknown): { ok: true; backup: Backup; counts: Record<string, number> } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['The file is not a JSON object.'] };
  const b = raw as Backup;
  if (b.app !== 'ascend') errors.push('This is not an ASCEND backup.');
  if (typeof b.schemaVersion !== 'number') errors.push('Missing schema version.');
  else if (b.schemaVersion > SCHEMA_VERSION) errors.push(`The backup is from a newer version of ASCEND (schema ${b.schemaVersion}). Update the app first.`);
  if (!b.tables || typeof b.tables !== 'object') errors.push('Missing data tables.');
  const counts: Record<string, number> = {};
  if (b.tables)
    for (const [name, rows] of Object.entries(b.tables)) {
      if (!(TABLES as readonly string[]).includes(name)) {
        errors.push(`Unknown table “${name}”.`);
        continue;
      }
      if (!Array.isArray(rows)) {
        errors.push(`“${name}” is not a list.`);
        continue;
      }
      const key = KEYS[name as TableName];
      const bad = rows.filter((r) => !r || typeof r !== 'object' || typeof (r as Record<string, unknown>)[key] !== 'string').length;
      if (bad) errors.push(`${bad} record(s) in “${name}” have no valid ${key}.`);
      if (name === 'profit' || name === 'transactions' || name === 'investmentEvents' || name === 'recurring') {
        const badAmt = rows.filter((r) => !isInt((r as { amount?: unknown }).amount)).length;
        if (badAmt) errors.push(`${badAmt} record(s) in “${name}” have an invalid amount (must be whole cents).`);
      }
      if (name === 'transactions') {
        const neg = rows.filter((r) => ((r as { amount: number }).amount ?? 0) < 0).length;
        if (neg) errors.push(`${neg} transaction(s) have a negative amount.`);
      }
      counts[name] = rows.length;
    }
  if (errors.length) return { ok: false, errors: errors.slice(0, 12) };
  return { ok: true, backup: b, counts };
}

/** Writes a validated backup. "replace" clears every table first; "merge" adds and updates records by id. */
export async function restoreBackup(b: Backup, mode: 'merge' | 'replace') {
  const tables = { ...b.tables };
  if (tables.attachments)
    tables.attachments = await Promise.all(
      (tables.attachments as { blob: unknown }[]).map(async (a) => ({ ...a, blob: typeof a.blob === 'string' ? await dataUrlToBlob(a.blob) : a.blob })),
    );
  await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
    if (mode === 'replace') for (const t of TABLES) await db[t].clear();
    for (const t of TABLES) {
      const rows = tables[t];
      if (!rows?.length) continue;
      if (mode === 'merge' && t === 'settings' && (await db.settings.get('app'))) continue; // keep current preferences
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (db[t] as any).bulkPut(rows);
    }
  });
}

export async function eraseAll() {
  await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
    for (const t of TABLES) await db[t].clear();
  });
}

/* ---------------------------------------------------------------- CSV */

function csv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = "'" + s; // guard against spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(',')).join('\r\n');
}
const dollars = (c: number) => Number((c / 100).toFixed(2));

export function financeCsv(d: Data): string {
  const cat = (type: 'income' | 'expense', id: string) => (type === 'expense' ? d.settings.expenseCategories : d.settings.incomeCategories).find((c) => c.id === id)?.name ?? id;
  const rows: (string | number | null)[][] = [['record_type', 'date', 'time', 'amount', 'category', 'party_or_source', 'description', 'payment_method', 'classification', 'tax_basis', 'investment', 'linked_expense_id', 'id']];
  for (const p of [...d.profit].sort((a, b) => (a.date < b.date ? -1 : 1)))
    rows.push(['manual_profit', p.date, p.time, dollars(p.amount), '', p.source, p.notes, '', '', p.taxBasis === 'pre' ? 'pre-tax' : 'after-tax', '', '', p.id]);
  for (const t of [...d.transactions].sort((a, b) => (a.date < b.date ? -1 : 1)))
    rows.push([t.type, t.date, t.time, dollars(t.amount), cat(t.type, t.category), t.party, t.description, t.paymentMethod, t.scope, '', '', '', t.id]);
  for (const e of [...d.investmentEvents].sort((a, b) => (a.date < b.date ? -1 : 1)))
    rows.push([`investment_${e.type}`, e.date, '', dollars(e.amount), d.investments.find((i) => i.id === e.investmentId)?.category ?? '', '', e.notes, '', '', '', d.investments.find((i) => i.id === e.investmentId)?.name ?? '', e.linkedTxId ?? '', e.id]);
  return csv(rows);
}

export function habitsCsv(d: Data): string {
  const rows: (string | number | null)[][] = [['date', 'time', 'tracker', 'category', 'value', 'unit', 'status', 'step', 'minutes', 'note', 'id']];
  const sorted = [...d.entries].sort((a, b) => (a.ts < b.ts ? -1 : 1));
  for (const e of sorted) {
    const t = d.idx.tracker.get(e.trackerId);
    const unit = t ? (t.versions.filter((v) => v.from <= e.date).pop() ?? t.versions[0]).unit : '';
    rows.push([e.date, e.ts, t?.name ?? e.trackerId, t ? d.idx.category.get(t.categoryId)?.name ?? '' : '', e.value, unit, e.status, e.stepId ? t?.steps?.find((s) => s.id === e.stepId)?.name ?? e.stepId : '', e.minutes ?? '', e.note ?? '', e.id]);
  }
  for (const w of d.workouts) rows.push([w.date, w.time, 'Workout', '', w.minutes, 'min', w.type, w.title, w.minutes, w.notes, w.id]);
  for (const ev of d.taskEvents) rows.push([ev.date, ev.ts, `Task: ${d.idx.task.get(ev.taskId)?.title ?? ev.taskId}`, '', '', '', ev.status, ev.movedTo ?? '', '', '', ev.id]);
  for (const t of d.tasks.filter((x) => x.kind === 'once' && x.completedAt)) rows.push([t.completedAt!.slice(0, 10), t.completedAt!, `Task: ${t.title}`, d.idx.category.get(t.categoryId)?.name ?? '', '', '', 'done', '', '', '', t.id]);
  for (const j of d.journal) rows.push([j.date, j.updatedAt, 'Reflection', '', '', '', '', '', '', [j.wentWell && `Went well: ${j.wentWell}`, j.learned && `Learned: ${j.learned}`, j.improve && `Improve: ${j.improve}`].filter(Boolean).join(' | '), j.date]);
  return csv(rows);
}

export function download(name: string, content: string | Blob, type = 'application/octet-stream') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const stamp = () => todayKey();
