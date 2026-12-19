import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { guarded } from "@/server/auth";
import { createBackup, encryptBuffer } from "@/server/backup";
import { backupDir } from "@/db/paths";

export const dynamic = "force-dynamic";

/** POST: create a fresh backup and download it, optionally encrypted with the supplied password. */
export async function POST(req: NextRequest) {
  let c;
  try { c = await guarded(); } catch { return NextResponse.json({ error: "Locked" }, { status: 401 }); }
  const form = await req.formData();
  const password = String(form.get("password") ?? "");
  const file = await createBackup(c, backupDir(), "download");
  let buf: Buffer = fs.readFileSync(file);
  let name = file.split(/[\\/]/).pop()!;
  if (password) {
    try { buf = encryptBuffer(buf, password); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
    name = name.replace(/\.db$/, ".lifeos");
  }
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${name}"` } });
}
