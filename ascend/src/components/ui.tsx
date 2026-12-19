import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { money } from '../lib/money';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------------------------------------------------------------- sheet */

interface SheetProps {
  open?: boolean;
  onClose: () => void;
  title?: ReactNode;
  left?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
  z?: number;
}

/** Bottom sheet on phones, centered panel on wider screens. Drag the handle down to dismiss. */
export function Sheet({ open = true, onClose, title, left, children, footer, tall, z = 50 }: SheetProps) {
  const drag = useDragControls();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-6" style={{ zIndex: z }}>
          <motion.div className="absolute inset-0 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            className={cx(
              'relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-[26px] border border-b-0 border-line bg-card shadow-float sm:rounded-[26px] sm:border-b',
              tall ? 'h-[92dvh] sm:h-[min(780px,90dvh)]' : 'max-h-[92dvh] sm:max-h-[90dvh]',
            )}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 440, damping: 42, mass: 0.8 }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div className="shrink-0 cursor-grab touch-none select-none px-4 pt-2" onPointerDown={(e) => drag.start(e)}>
              <div className="mx-auto h-1 w-9 rounded-full bg-white/20" />
              <div className="flex min-h-[48px] items-center gap-2 pt-1">
                <div className="flex min-w-[44px] items-center" onPointerDown={(e) => e.stopPropagation()}>{left}</div>
                <div className="min-w-0 flex-1 truncate text-center text-[16px] font-semibold tracking-tight">{title}</div>
                <div className="flex min-w-[44px] justify-end">
                  <button aria-label="Close" className="icon-btn" onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>
                    <X size={18} />
                  </button>
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">{children}</div>
            {footer ? (
              <div className="shrink-0 border-t border-line bg-card px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3">{footer}</div>
            ) : (
              <div className="shrink-0 pb-[env(safe-area-inset-bottom)]" />
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- basics */

export function Card({ children, className, onClick, as = 'div' }: { children: ReactNode; className?: string; onClick?: () => void; as?: 'div' | 'button' | 'section' }) {
  const C = onClick ? 'button' : as;
  return (
    <C onClick={onClick} className={cx('card', onClick && 'card-press w-full text-left', className)} type={onClick ? 'button' : undefined}>
      {children}
    </C>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; block?: boolean };
export function Button({ variant = 'secondary', size = 'md', block, className, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' && 'min-h-[36px] px-3 text-[13px]',
        size === 'md' && 'min-h-[44px] px-4 text-[15px]',
        size === 'lg' && 'min-h-[52px] px-5 text-[16px]',
        variant === 'primary' && 'bg-accent text-black',
        variant === 'secondary' && 'bg-raised text-ink',
        variant === 'ghost' && 'text-muted hover:text-ink',
        variant === 'danger' && 'bg-loss/15 text-loss',
        block && 'w-full',
        className,
      )}
    />
  );
}

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={cx('icon-btn', className)}>
      {children}
    </button>
  );
}

export function SectionTitle({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-2 mt-6 flex items-center justify-between px-1', className)}>
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-faint">{children}</h2>
      {right}
    </div>
  );
}

export function Collapsible({ title, right, open, onToggle, children, icon }: { title: ReactNode; right?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode; icon?: ReactNode }) {
  const id = useId();
  return (
    <section className="card overflow-hidden">
      <button type="button" className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        {icon}
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</span>
        {right}
        <ChevronDown size={18} className={cx('text-faint transition-transform', !open && '-rotate-90')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
            <div className="border-t border-line">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-8 text-center">
      <div className="text-[15px] font-semibold text-ink">{title}</div>
      {body && <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone, onClick, big }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'pos' | 'neg' | 'muted'; onClick?: () => void; big?: boolean }) {
  const C = onClick ? 'button' : 'div';
  return (
    <C type={onClick ? 'button' : undefined} onClick={onClick} className={cx('card flex min-w-0 flex-col p-4 text-left', onClick && 'card-press')}>
      <span className="text-[12px] font-medium text-muted">{label}</span>
      <span className={cx('num mt-1 truncate font-semibold tracking-tight', big ? 'text-[28px]' : 'text-[19px]', tone === 'pos' && 'text-accent', tone === 'neg' && 'text-loss', tone === 'muted' && 'text-faint')}>
        {value}
      </span>
      {sub && <span className="mt-0.5 truncate text-[12px] text-faint">{sub}</span>}
    </C>
  );
}

/** Money with gain/loss coloring. */
export function Money({ cents, sign, className, colored = true, compact }: { cents: number | null; sign?: boolean; className?: string; colored?: boolean; compact?: boolean }) {
  if (cents === null) return <span className={cx('num text-faint', className)}>—</span>;
  return <span className={cx('num', colored && cents < 0 && 'text-loss', className)}>{money(cents, { sign, compact })}</span>;
}

export function ProgressBar({ value, color, className, label }: { value: number; color?: string; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cx('h-2 overflow-hidden rounded-full bg-white/[0.07]', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
      <motion.div className="h-full rounded-full" style={{ background: color ?? 'rgb(var(--accent))' }} initial={false} animate={{ width: `${v * 100}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
    </div>
  );
}

export function Ring({ value, size = 64, stroke = 7, color, children, label }: { value: number | null; size?: number; stroke?: number; color?: string; children?: ReactNode; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color ?? 'rgb(var(--accent))'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ type: 'spring', stiffness: 120, damping: 24 }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- form */

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: ReactNode; error?: string | null }) {
  return (
    <label className="mt-4 block">
      <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="mt-1 block px-1 text-[12px] text-loss" role="alert">{error}</span> : hint ? <span className="mt-1 block px-1 text-[12px] text-faint">{hint}</span> : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx('input', props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx('input min-h-[84px] resize-y py-3', props.className)} />;
}

export function Select({ value, onChange, options, className, ariaLabel }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string; ariaLabel?: string }) {
  return (
    <div className={cx('relative', className)}>
      <select aria-label={ariaLabel} className="input appearance-none pr-9" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint" />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: 'sm' | 'md' }) {
  return (
    <div className={cx('flex rounded-[14px] bg-white/[0.06] p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative flex-1 whitespace-nowrap rounded-[10px] px-2 font-semibold transition',
            size === 'sm' ? 'min-h-[32px] text-[12px]' : 'min-h-[38px] text-[13px]',
            value === o.value ? 'bg-raised text-ink shadow' : 'text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{label}</span>
        {description && <span className="block text-[12px] text-faint">{description}</span>}
      </span>
      <span className={cx('relative h-[30px] w-[50px] shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-white/15')}>
        <motion.span className="absolute top-[3px] h-6 w-6 rounded-full bg-white shadow" initial={false} animate={{ left: checked ? 23 : 3 }} transition={{ type: 'spring', stiffness: 500, damping: 34 }} />
      </span>
    </button>
  );
}

export function Chip({ active, onClick, children, color }: { active?: boolean; onClick?: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx('inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition', active ? 'border-transparent bg-ink text-black' : 'border-line bg-white/[0.04] text-muted')}
      style={active && color ? { background: color, color: '#000' } : undefined}
    >
      {children}
    </button>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">{children}</div>;
}

export function Row({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  const C = onClick ? 'button' : 'div';
  return (
    <C type={onClick ? 'button' : undefined} onClick={onClick} className={cx('flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left', onClick && 'active:bg-white/[0.04]', className)}>
      {children}
    </C>
  );
}

export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('card divide-y divide-line overflow-hidden', className)}>{children}</div>;
}

export function DateStepper({ value, onChange, max }: { value: string; onChange: (v: string) => void; max?: string }) {
  const step = (n: number) => {
    const d = new Date(value + 'T12:00:00');
    d.setDate(d.getDate() + n);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!max || k <= max) onChange(k);
  };
  return (
    <div className="flex items-center gap-1">
      <IconButton label="Previous day" onClick={() => step(-1)}>
        <ChevronLeft size={18} />
      </IconButton>
      <input type="date" aria-label="Date" className="input !min-h-[40px] w-auto !py-1 text-center" value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} />
      <IconButton label="Next day" onClick={() => step(1)} disabled={!!max && value >= max}>
        <ChevronRight size={18} />
      </IconButton>
    </div>
  );
}

/** Runs an async submit at most once at a time, guarding against double taps. */
export function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return {
    busy,
    run: async () => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await fn();
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
  };
}
