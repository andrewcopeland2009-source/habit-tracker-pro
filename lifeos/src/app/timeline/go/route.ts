import { NextRequest, NextResponse } from "next/server";
import { isISODate } from "@/lib/dates";

/** GET /timeline/go?d=YYYY-MM-DD → redirect to the reconstructed date view (works without JavaScript). */
export function GET(req: NextRequest) {
  const d = req.nextUrl.searchParams.get("d");
  return NextResponse.redirect(new URL(d && isISODate(d) ? `/timeline/${d}` : "/timeline", req.url));
}
