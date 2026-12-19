import { useEffect, useMemo, useState } from 'react';
import { Keypad } from '../components/Keypad';
import { cx } from '../components/ui';
import { todayKey } from '../lib/date';
import { uid } from '../lib/id';
import { money, parseCents } from '../lib/money';

/** A record id fixed for the lifetime of a form, so resubmitting can never create a second record. */
export function useFormId(existing?: string) {
  return useMemo(() => existing ?? uid(), [existing]);
}

/** Big amount display + keypad. Also accepts typing from a hardware keyboard. */
export function AmountPad({ value, onChange, allowNegative, autoFocusKeys = true, label }: { value: string; onChange: (v: string) => void; allowNegative?: boolean; autoFocusKeys?: boolean; label?: string }) {
  const cents = parseCents(value === '' || value === '-' ? '0' : value, allowNegative);
  useEffect(() => {
    if (!autoFocusKeys) return;
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (/^[0-9]$/.test(e.key)) onChange(value === '0' ? e.key : value + e.key);
      else if (e.key === '.' && !value.includes('.')) onChange((value || '0') + '.');
      else if (e.key === 'Backspace') onChange(value.slice(0, -1));
      else if (e.key === '-' && allowNegative) onChange(value.startsWith('-') ? value.slice(1) : '-' + value);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [value, onChange, allowNegative, autoFocusKeys]);
  const neg = value.startsWith('-');
  return (
    <div>
      <div className="py-4 text-center" aria-live="polite">
        {label && <div className="mb-1 text-[12px] font-medium text-muted">{label}</div>}
        <div className={cx('num text-[44px] font-semibold tracking-tight', neg ? 'text-loss' : value ? 'text-ink' : 'text-faint')}>
          {cents === null ? <span className="text-loss">Invalid</span> : neg && cents === 0 ? '\u2212' + money(0) : money(cents)}
        </div>
        {neg && <div className="text-[12px] text-loss">Loss</div>}
      </div>
      <Keypad value={value} onChange={onChange} allowNegative={allowNegative} />
    </div>
  );
}

export function DateTimeRow({ date, time, onDate, onTime }: { date: string; time?: string; onDate: (v: string) => void; onTime?: (v: string) => void }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      <label className="block">
        <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">Date</span>
        <input type="date" className="input" value={date} max={undefined} onChange={(e) => e.target.value && onDate(e.target.value)} />
      </label>
      {onTime && (
        <label className="block">
          <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">Time</span>
          <input type="time" className="input" value={time} onChange={(e) => onTime(e.target.value)} />
        </label>
      )}
      {date > todayKey() && <p className="col-span-2 px-1 text-[12px] text-warn">This date is in the future.</p>}
    </div>
  );
}

export function useStateFrom<T>(init: () => T) {
  return useState<T>(init);
}

/** Suggestion chips under a text input. */
export function Suggest({ items, onPick }: { items: string[]; onPick: (s: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1">
      {items.map((s) => (
        <button key={s} type="button" onClick={() => onPick(s)} className="min-h-[32px] shrink-0 rounded-full bg-white/[0.06] px-3 text-[12px] text-muted">
          {s}
        </button>
      ))}
    </div>
  );
}
