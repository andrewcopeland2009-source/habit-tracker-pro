import { resolveRange, RANGE_PRESETS, type RangeKey, type DateRange } from "./dates";

export type SP = Record<string, string | string[] | undefined>;
export function readRange(sp: SP, today: string, earliest: string | null | undefined, fallback: RangeKey = "30d"): { key: RangeKey; range: DateRange } {
  const raw = typeof sp.range === "string" ? sp.range : fallback;
  const key = (RANGE_PRESETS.some((p) => p.key === raw) || raw === "custom" ? raw : fallback) as RangeKey;
  const range = resolveRange(key, today, earliest ?? null, { start: typeof sp.from === "string" ? sp.from : undefined, end: typeof sp.to === "string" ? sp.to : undefined });
  return { key, range };
}
export const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
