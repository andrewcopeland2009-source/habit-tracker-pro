import { useEffect, useMemo, useRef, useState } from 'react';
import type { DateKey } from '../db/types';
import { addDays, longDate, monthShort, startOfWeek, todayKey } from '../lib/date';
import { cx } from './ui';

export interface HeatCell {
  /** 0..1 intensity, or null when nothing was recorded */
  level: number | null;
  /** a recorded zero or incomplete status, distinct from no entry */
  zero?: boolean;
  excused?: boolean;
  negative?: boolean;
  label?: string;
}

/**
 * Calendar heatmap, one column per week. Empty cells mean no entry; outlined cells mean a recorded
 * zero or incomplete status; hatched cells are excused. Intensity uses one hue (or red for losses).
 */
export function Heatmap({ weeks = 17, cell, weekStart = 1, color = 'rgb(var(--accent))', onSelect, end }: {
  weeks?: number;
  cell: (date: DateKey) => HeatCell;
  weekStart?: 0 | 1;
  color?: string;
  onSelect?: (d: DateKey) => void;
  end?: DateKey;
}) {
  const today = end ?? todayKey();
  const [hover, setHover] = useState<{ date: DateKey; c: HeatCell } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [today, weeks]);
  const cols = useMemo(() => {
    const first = addDays(startOfWeek(today, weekStart), -7 * (weeks - 1));
    return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  }, [today, weeks, weekStart]);
  return (
    <div>
      <div ref={scroller} className="no-scrollbar overflow-x-auto">
        <div className="inline-flex gap-[3px]" role="grid" aria-label="Calendar heatmap">
          {cols.map((col, i) => (
            <div key={i} className="flex flex-col gap-[3px]" role="row">
              <div className="h-3 text-[9px] leading-3 text-faint">{col[0].slice(8) <= '07' ? monthShort(col[0]) : ''}</div>
              {col.map((date) => {
                if (date > today) return <div key={date} className="h-[14px] w-[14px]" />;
                const c = cell(date);
                const bg = c.level === null ? 'rgb(255 255 255 / 0.05)' : c.negative ? 'rgb(var(--loss))' : color;
                const op = c.level === null || c.zero ? 1 : 0.25 + 0.75 * Math.max(0, Math.min(1, c.level));
                return (
                  <button
                    key={date}
                    type="button"
                    role="gridcell"
                    aria-label={`${longDate(date)}: ${c.label ?? (c.level === null ? 'no entry' : '')}`}
                    onClick={() => onSelect?.(date)}
                    onMouseEnter={() => setHover({ date, c })}
                    onFocus={() => setHover({ date, c })}
                    onMouseLeave={() => setHover(null)}
                    className={cx('h-[14px] w-[14px] rounded-[4px] outline-offset-1', date === today && 'ring-1 ring-white/50', c.excused && 'hatch')}
                    style={c.zero ? { boxShadow: 'inset 0 0 0 1.5px rgb(255 255 255 / 0.35)' } : c.excused ? undefined : { background: bg, opacity: op }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex min-h-[18px] flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
        {hover ? (
          <span className="text-muted">
            {longDate(hover.date)} · {hover.c.label ?? (hover.c.level === null ? 'No entry' : '')}
          </span>
        ) : (
          <>
            <Legend style={{ background: 'rgb(255 255 255 / 0.05)' }}>No entry</Legend>
            <Legend style={{ boxShadow: 'inset 0 0 0 1.5px rgb(255 255 255 / 0.35)' }}>Zero / incomplete</Legend>
            <Legend style={{ background: color, opacity: 0.45 }}>Partial</Legend>
            <Legend style={{ background: color }}>Complete</Legend>
          </>
        )}
      </div>
    </div>
  );
}

function Legend({ style, children }: { style: React.CSSProperties; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={style} />
      {children}
    </span>
  );
}
