/** Money is held as integer cents everywhere. These helpers are the only place conversion happens. */

export function toCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined || input === "") return null;
  const s = typeof input === "number" ? input.toString() : input.replace(/[,$\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const neg = s.startsWith("-");
  const [whole, frac = ""] = s.replace("-", "").split(".");
  const f = (frac + "000").slice(0, 3);
  let cents = Number(whole) * 100 + Number(f.slice(0, 2));
  if (Number(f[2]) >= 5) cents += 1; // half-up on the third decimal
  return neg ? -cents : cents;
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatMoney(cents: number | null | undefined, currency = "USD", opts: { compact?: boolean; sign?: boolean } = {}): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "—";
  const v = cents / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: opts.compact && Math.abs(v) >= 10000 ? "compact" : "standard",
      maximumFractionDigits: opts.compact && Math.abs(v) >= 10000 ? 1 : 2,
      minimumFractionDigits: opts.compact ? 0 : 2,
      signDisplay: opts.sign ? "exceptZero" : "auto",
    }).format(v);
  } catch {
    return `${v.toFixed(2)} ${currency}`;
  }
}
