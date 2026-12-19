/**
 * Optional local access protection. Passwords are hashed with scrypt (Node crypto) and a random salt; the session
 * cookie is an HMAC-signed expiry. IMPORTANT: this gates the web interface only. It does not encrypt the database
 * file on disk — anyone with access to your user account's files can read it. Use OS disk encryption for that.
 */
import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { openConn, conn } from "@/db/client";

interface LockRecord { hash: string; salt: string; secret: string }
const COOKIE = "lifeos_session";

function lockRecord(): LockRecord | null {
  const c = openConn("personal");
  const row = c.db.select().from(s.settings).where(eq(s.settings.key, "lock")).get();
  if (!row) return null;
  try { return JSON.parse(row.value) as LockRecord; } catch { return null; }
}

export function hashPassword(pw: string, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(pw, salt, 64, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex") };
}

function sign(secret: string, payload: string) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function lockEnabled() {
  return !!lockRecord();
}

export async function isUnlocked(): Promise<boolean> {
  const rec = lockRecord();
  if (!rec) return true;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expect = sign(rec.secret, exp);
  return sig.length === expect.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect));
}

export async function unlock(pw: string): Promise<boolean> {
  const rec = lockRecord();
  if (!rec) return true;
  const { hash } = hashPassword(pw, rec.salt);
  if (!crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(rec.hash, "hex"))) return false;
  const exp = String(Date.now() + 12 * 3600 * 1000);
  (await cookies()).set(COOKIE, `${exp}.${sign(rec.secret, exp)}`, { httpOnly: true, sameSite: "strict", path: "/" });
  return true;
}

export async function lockNow() {
  (await cookies()).delete(COOKIE);
}

export function setPassword(pw: string | null) {
  const c = openConn("personal");
  if (!pw) { c.db.delete(s.settings).where(eq(s.settings.key, "lock")).run(); return; }
  if (pw.length < 8) throw new Error("Use at least 8 characters.");
  const { salt, hash } = hashPassword(pw);
  const value = JSON.stringify({ salt, hash, secret: crypto.randomBytes(32).toString("hex") } satisfies LockRecord);
  c.db.insert(s.settings).values({ key: "lock", value }).onConflictDoUpdate({ target: s.settings.key, set: { value } }).run();
}

/** Every server action and API route goes through this. */
export async function guarded() {
  if (!(await isUnlocked())) throw new Error("LIFE//OS is locked.");
  return conn();
}
