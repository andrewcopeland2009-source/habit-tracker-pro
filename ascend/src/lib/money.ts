import type { Cents } from '../db/types';

let currency = 'USD';
let fmtCache: Record<string, Intl.NumberFormat> = {};
export function setCurrency(c: string) {
  if (c !== currency) {
    currency = c;
    fmtCache = {};
  }
}
function nf(key: string, o: Intl.NumberFormatOptions) {
  return (fmtCache[key] ??= new Intl.NumberFormat(undefined, { style: 'currency', currency, ...o }));
}

/** $1,234.56 — negative values get a real minus sign. */
export function money(c: Cents, opts: { sign?: boolean; compact?: boolean; whole?: boolean } = {}): string {
  const v = c / 100;
  let s: string;
  if (opts.compact && Math.abs(v) >= 10000) s = nf('c', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(v));
  else if (opts.whole || (opts.compact && Number.isInteger(v))) s = nf('w', { maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(Math.abs(Math.round(v)));
  else s = nf('n', {}).format(Math.abs(v));
  if (c < 0) return '\u2212' + s;
  if (opts.sign && c > 0) return '+' + s;
  return s;
}

/**
 * Parses user input into integer cents without floating point: "12.5" -> 1250, "-3" -> -300,
 * "1,234.56" -> 123456. Returns null for anything that is not a valid amount.
 */
export function parseCents(input: string, allowNegative = false): Cents | null {
  let s = input.trim().replace(/[\s,$€£]/g, '').replace('\u2212', '-');
  if (!s) return null;
  let neg = false;
  if (s.startsWith('-')) {
    neg = true;
    s = s.slice(1);
  }
  if (!/^\d*(\.\d{0,2})?$/.test(s) || s === '.' || s === '') return null;
  const [whole, frac = ''] = s.split('.');
  const cents = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  if (neg && !allowNegative) return null;
  return neg ? -cents : cents;
}

export const centsToInput = (c: Cents) => {
  const neg = c < 0;
  const a = Math.abs(c);
  const s = `${Math.floor(a / 100)}${a % 100 ? '.' + String(a % 100).padStart(2, '0') : ''}`;
  return neg ? '-' + s : s;
};

export const pct = (n: number, d: number) => (d > 0 ? n / d : null);
export const fmtPct = (v: number | null, digits = 0) => (v === null || !isFinite(v) ? '—' : `${(v * 100).toFixed(digits)}%`);
