/** Water is stored in millilitres. 1 US fl oz = 29.5735295625 ml exactly. */
export const ML_PER_OZ = 29.5735295625;
export const ozToMl = (oz: number) => oz * ML_PER_OZ;
export const mlToOz = (ml: number) => ml / ML_PER_OZ;

let waterUnit: 'ml' | 'oz' = 'ml';
export const setWaterUnit = (u: 'ml' | 'oz') => (waterUnit = u);
export const getWaterUnit = () => waterUnit;

export function waterLabel(ml: number, unit: 'ml' | 'oz', withUnit = true): string {
  if (unit === 'oz') {
    const oz = mlToOz(ml);
    const s = oz >= 100 ? Math.round(oz).toString() : (Math.round(oz * 10) / 10).toString();
    return withUnit ? `${s} oz` : s;
  }
  if (ml >= 1000 && withUnit) return `${(Math.round(ml / 10) / 100).toString()} L`;
  return withUnit ? `${Math.round(ml)} ml` : `${Math.round(ml)}`;
}

export function fmtNum(n: number, digits = 1): string {
  if (!isFinite(n)) return '—';
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return r.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function fmtDuration(min: number): string {
  if (!min) return '0m';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
