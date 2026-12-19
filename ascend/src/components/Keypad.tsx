import { Delete } from 'lucide-react';
import { cx } from './ui';

/** Large numeric keypad for fast amount entry. Works on the raw string so cents stay exact. */
export function Keypad({ value, onChange, allowNegative, decimals = 2 }: { value: string; onChange: (v: string) => void; allowNegative?: boolean; decimals?: number }) {
  const press = (k: string) => {
    if (k === 'del') return onChange(value.slice(0, -1));
    if (k === '±') return onChange(value.startsWith('-') ? value.slice(1) : '-' + value);
    if (k === '.') {
      if (decimals === 0 || value.includes('.')) return;
      return onChange((value === '' || value === '-' ? value + '0' : value) + '.');
    }
    const [, frac] = value.split('.');
    if (frac !== undefined && frac.length >= decimals) return;
    if (value.replace('-', '').replace('.', '').length >= 9) return;
    if (value === '0') return onChange(k);
    if (value === '-0') return onChange('-' + k);
    onChange(value + k);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', allowNegative ? '±' : decimals ? '.' : '', '0', 'del'];
  const extra = allowNegative && decimals ? '.' : null;
  return (
    <div className="grid grid-cols-3 gap-2" aria-label="Number pad">
      {keys.map((k, i) =>
        k === '' ? (
          <span key={i} />
        ) : (
          <button
            key={i}
            type="button"
            onClick={() => press(k)}
            aria-label={k === 'del' ? 'Delete digit' : k === '±' ? 'Toggle negative' : k}
            className={cx('flex h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] text-[22px] font-medium active:bg-white/[0.14]', k === '±' && 'text-[18px] text-loss')}
          >
            {k === 'del' ? <Delete size={22} /> : k}
          </button>
        ),
      )}
      {extra && (
        <button type="button" onClick={() => press('.')} aria-label="Decimal point" className="col-span-3 flex h-[44px] items-center justify-center rounded-2xl bg-white/[0.04] text-[20px] active:bg-white/[0.14]">
          .
        </button>
      )}
    </div>
  );
}
