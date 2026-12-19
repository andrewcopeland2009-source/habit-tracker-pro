"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { transactionSchema, isoDate } from "@/lib/validation";
import { toCents } from "@/lib/money";
import { parseCsv } from "@/server/backup";
import { addEvent } from "@/server/repo";
import { run, fdObj } from "./util";

export async function upsertTransactionAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = transactionSchema.parse(fdObj(fd));
    const cents = toCents(v.amount)!;
    const row = { date: v.date, amountCents: cents, type: v.type, category: v.category.toLowerCase(), description: v.description, scope: v.scope, businessId: v.scope === "business" ? v.businessId : null, accountId: v.accountId, notes: v.notes };
    if (v.id) c.db.update(s.transactions).set(row).where(eq(s.transactions.id, v.id)).run();
    else c.db.insert(s.transactions).values({ ...row, source: "manual" }).run();
  }, "Transaction saved.");
}

export async function deleteTransactionAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.transactions).where(eq(s.transactions.id, id)).run(); }, "Transaction deleted.");
}

const accountSchema = z.object({ id: z.coerce.number().int().optional(), name: z.string().trim().min(1).max(60), kind: z.enum(["asset", "liability"]), type: z.string().min(1).max(30) });
export async function upsertAccountAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = accountSchema.parse(fdObj(fd));
    if (v.id) c.db.update(s.financialAccounts).set(v).where(eq(s.financialAccounts.id, v.id)).run();
    else c.db.insert(s.financialAccounts).values(v).run();
  }, "Account saved.");
}
export async function archiveAccountAction(id: number, archived: boolean) {
  return run(async () => { const c = await guarded(); c.db.update(s.financialAccounts).set({ archived }).where(eq(s.financialAccounts.id, id)).run(); });
}

export async function recordBalanceAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ accountId: z.coerce.number().int(), date: isoDate, balance: z.coerce.number().min(-1e10).max(1e10) }).parse(fdObj(fd));
    const cents = toCents(v.balance)!;
    c.db.insert(s.accountBalances).values({ accountId: v.accountId, date: v.date, balanceCents: cents })
      .onConflictDoUpdate({ target: [s.accountBalances.accountId, s.accountBalances.date], set: { balanceCents: cents } }).run();
  }, "Balance recorded.");
}
export async function deleteBalanceAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.accountBalances).where(eq(s.accountBalances.id, id)).run(); });
}

export async function upsertBudgetAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ category: z.string().trim().min(1).max(40), limit: z.coerce.number().positive(), discretionary: z.preprocess((x) => x === "on" || x === "true", z.boolean()) }).parse(fdObj(fd));
    const row = { category: v.category.toLowerCase(), monthlyLimitCents: toCents(v.limit)!, discretionary: v.discretionary };
    c.db.insert(s.budgets).values(row).onConflictDoUpdate({ target: s.budgets.category, set: row }).run();
    addEvent(c, new Date().toISOString().slice(0, 10), "target", `Budget set: ${row.category}`, `Monthly limit ${v.limit}`, "/finance");
  }, "Budget saved.");
}
export async function deleteBudgetAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.budgets).where(eq(s.budgets.id, id)).run(); });
}

export async function upsertRecurringAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ id: z.coerce.number().int().optional(), name: z.string().trim().min(1).max(60), amount: z.coerce.number().positive(), cadence: z.enum(["weekly", "monthly", "yearly"]), nextDue: isoDate, category: z.string().min(1).max(40), scope: z.enum(["personal", "business"]) }).parse(fdObj(fd));
    const row = { name: v.name, amountCents: toCents(v.amount)!, cadence: v.cadence, nextDue: v.nextDue, category: v.category, scope: v.scope };
    if (v.id) c.db.update(s.recurringItems).set(row).where(eq(s.recurringItems.id, v.id)).run();
    else c.db.insert(s.recurringItems).values(row).run();
  }, "Recurring item saved.");
}
export async function deleteRecurringAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.recurringItems).where(eq(s.recurringItems.id, id)).run(); });
}

/**
 * CSV import. Expected header (case-insensitive): date,amount,type,category,description,scope.
 * Negative amounts without a type are treated as expenses, positive as income. Every row is validated;
 * if any row fails, nothing is imported.
 */
export async function importTransactionsCsvAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const file = fd.get("file");
    if (!(file instanceof File)) throw new Error("Choose a CSV file.");
    if (file.size > 10_000_000) throw new Error("File too large (10 MB max).");
    const rows = parseCsv(await file.text());
    if (rows.length < 2) throw new Error("The file has no data rows.");
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const col = (n: string) => head.indexOf(n);
    if (col("date") < 0 || col("amount") < 0) throw new Error("CSV needs at least 'date' and 'amount' columns.");
    const parsed = rows.slice(1).map((r, i) => {
      const raw = Number(String(r[col("amount")]).replace(/[$,\s]/g, ""));
      const type = col("type") >= 0 && r[col("type")] ? r[col("type")].trim().toLowerCase() : raw < 0 ? "expense" : "income";
      const res = transactionSchema.safeParse({ date: r[col("date")]?.trim(), amount: Math.abs(raw), type, category: (col("category") >= 0 && r[col("category")]) || "uncategorized", description: col("description") >= 0 ? r[col("description")] : null, scope: (col("scope") >= 0 && r[col("scope")]?.trim().toLowerCase()) || "personal" });
      if (!res.success) throw new Error(`Row ${i + 2}: ${res.error.issues[0].path.join(".")} — ${res.error.issues[0].message}`);
      return res.data;
    });
    c.sqlite.transaction(() => {
      for (const v of parsed) c.db.insert(s.transactions).values({ date: v.date, amountCents: toCents(v.amount)!, type: v.type, category: v.category.toLowerCase(), description: v.description, scope: v.scope, source: "import" }).run();
    })();
    return parsed.length;
  }, "Import complete.");
}

export async function clearImportedAction() {
  return run(async () => { const c = await guarded(); c.db.delete(s.transactions).where(and(eq(s.transactions.source, "import"))).run(); });
}
