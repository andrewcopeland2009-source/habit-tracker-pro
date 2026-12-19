/** Clock-time helpers for sleep periods (HH:MM, 24h). */

export function parseClock(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function formatClock(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "--:--";
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * Minutes between two clock times where the end is assumed to be the next occurrence after start.
 * 23:30 → 07:00 = 450. Equal times give 0 (not 24h) — a 24h sleep is not plausible input.
 */
export function clockSpan(start: number, end: number): number {
  return (end - start + 1440) % 1440;
}

/**
 * Sleep duration in minutes. Uses sleep onset when given, else bedtime. Handles crossing midnight.
 * Returns null when information is insufficient or the result is implausible (> 20h).
 */
export function sleepDuration(bedtime?: string | null, onset?: string | null, wake?: string | null): number | null {
  const start = parseClock(onset) ?? parseClock(bedtime);
  const end = parseClock(wake);
  if (start === null || end === null) return null;
  const span = clockSpan(start, end);
  if (span === 0 || span > 20 * 60) return null;
  return span;
}

/**
 * Bedtime expressed on a continuous axis centred on midnight so that 23:30 and 00:30 are 60 minutes apart
 * rather than 1380. Times from 12:00 onward map to negative values (minutes before midnight).
 */
export function bedtimeAxis(minutes: number): number {
  return minutes >= 720 ? minutes - 1440 : minutes;
}

/** Circular standard deviation of clock times (minutes). Robust across midnight. */
export function clockStdDev(times: number[]): number | null {
  if (times.length < 2) return null;
  let s = 0;
  let c = 0;
  for (const t of times) {
    const a = (t / 1440) * 2 * Math.PI;
    s += Math.sin(a);
    c += Math.cos(a);
  }
  const R = Math.sqrt(s * s + c * c) / times.length;
  if (R >= 1) return 0;
  const sd = Math.sqrt(-2 * Math.log(R));
  return (sd / (2 * Math.PI)) * 1440;
}

export function clockMean(times: number[]): number | null {
  if (!times.length) return null;
  let s = 0;
  let c = 0;
  for (const t of times) {
    const a = (t / 1440) * 2 * Math.PI;
    s += Math.sin(a);
    c += Math.cos(a);
  }
  const a = Math.atan2(s, c);
  return (((a / (2 * Math.PI)) * 1440) % 1440 + 1440) % 1440;
}
