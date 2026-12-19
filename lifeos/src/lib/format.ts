export function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function fmtPct(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

export function fmtHours(min: number | null | undefined): string {
  if (min === null || min === undefined || !Number.isFinite(min)) return "—";
  const h = Math.floor(Math.abs(min) / 60);
  const m = Math.round(Math.abs(min) % 60);
  return `${min < 0 ? "-" : ""}${h}h ${String(m).padStart(2, "0")}m`;
}

export function fmtSigned(v: number | null | undefined, digits = 1, unit = ""): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const s = v.toFixed(digits);
  return `${v > 0 ? "+" : ""}${s}${unit}`;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export type DateFormat = "YYYY-MM-DD" | "MM/DD/YYYY" | "DD/MM/YYYY" | "DD MMM YYYY";
/** Display format chosen in Settings → Preferences. Set once per request (server) / render (client). */
let DATE_FORMAT: DateFormat = "DD MMM YYYY";
export function setDateFormat(f: DateFormat) { DATE_FORMAT = f; }

export function fmtDate(date: string | null | undefined, style: "short" | "long" | "iso" = "short"): string {
  if (!date) return "—";
  if (style === "iso") return date;
  return fmtDateFmt(date, DATE_FORMAT, style === "short");
}

export function fmtDateFmt(date: string | null | undefined, fmt: string, short = false): string {
  if (!date) return "—";
  const [y, m, d] = date.split("-");
  if (fmt === "MM/DD/YYYY") return short ? `${m}/${d}` : `${m}/${d}/${y}`;
  if (fmt === "DD/MM/YYYY") return short ? `${d}/${m}` : `${d}/${m}/${y}`;
  if (fmt === "YYYY-MM-DD") return short ? `${m}-${d}` : date;
  return short ? `${d} ${MONTHS[Number(m) - 1]}` : `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function safeJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}
