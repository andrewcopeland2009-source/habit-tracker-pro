import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";

export type Result<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

export function errMsg(e: unknown): string {
  if (e instanceof ZodError) return e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
  if (e instanceof Error) {
    if (/UNIQUE constraint/.test(e.message)) return "A record with these details already exists.";
    if (/FOREIGN KEY/.test(e.message)) return "This record is referenced elsewhere or refers to something missing.";
    return e.message;
  }
  return "Unexpected error.";
}

export async function run<T>(fn: () => Promise<T> | T, message?: string): Promise<Result<T>> {
  try {
    const data = await fn();
    revalidatePath("/", "layout");
    return { ok: true, data, message };
  } catch (e) {
    console.error("[LIFE//OS action]", e);
    return { ok: false, error: errMsg(e) };
  }
}

export function fdObj(fd: FormData) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$")) continue;
    if (k.endsWith("[]")) { const kk = k.slice(0, -2); o[kk] = [...((o[kk] as unknown[]) ?? []), v]; }
    else o[k] = v;
  }
  return o;
}
