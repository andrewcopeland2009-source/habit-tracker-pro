import { Camera, ImageOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { addOnce, db } from '../db/db';
import type { Category } from '../db/types';
import { nowIso, uid } from '../lib/id';
import { useData } from '../state/data';
import { COLORS, ICONS, Icon } from './Icon';
import { Select, cx } from './ui';

export function IconPicker({ value, onChange, color }: { value: string; onChange: (v: string) => void; color: string }) {
  return (
    <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Icon">
      {Object.keys(ICONS).map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={value === k}
          aria-label={k}
          onClick={() => onChange(k)}
          className={cx('flex aspect-square items-center justify-center rounded-xl', value === k ? 'bg-white/[0.14]' : 'bg-white/[0.04]')}
          style={value === k ? { color } : undefined}
        >
          <Icon name={k} size={18} />
        </button>
      ))}
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Color">
      {COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} onClick={() => onChange(c)} className={cx('h-9 w-9 rounded-full', value === c && 'ring-2 ring-white ring-offset-2 ring-offset-card')} style={{ background: c }} />
      ))}
    </div>
  );
}

/** Categories in tree order with depth. */
export function categoryTree(cats: Category[], opts: { includeArchived?: boolean } = {}): { cat: Category; depth: number }[] {
  const out: { cat: Category; depth: number }[] = [];
  const byParent = new Map<string | null, Category[]>();
  for (const c of cats) {
    if (!opts.includeArchived && c.archived) continue;
    const k = c.parentId && cats.some((p) => p.id === c.parentId) ? c.parentId : null;
    byParent.set(k, [...(byParent.get(k) ?? []), c]);
  }
  const walk = (pid: string | null, depth: number) => {
    for (const c of (byParent.get(pid) ?? []).sort((a, b) => a.order - b.order)) {
      out.push({ cat: c, depth });
      if (depth < 8) walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** All descendants of a category (used to prevent circular nesting and for filtering). */
export function descendants(cats: Category[], id: string): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const c of cats) if (c.parentId === cur && !out.has(c.id)) {
      out.add(c.id);
      stack.push(c.id);
    }
  }
  return out;
}

export function CategorySelect({ value, onChange, exclude, allowNone, noneLabel = 'None (top level)', ariaLabel }: { value: string | null; onChange: (v: string | null) => void; exclude?: Set<string>; allowNone?: boolean; noneLabel?: string; ariaLabel?: string }) {
  const d = useData();
  const opts = categoryTree(d.categories)
    .filter((x) => !exclude?.has(x.cat.id))
    .map((x) => ({ value: x.cat.id, label: `${'\u2003'.repeat(x.depth)}${x.cat.name}` }));
  return <Select ariaLabel={ariaLabel ?? 'Category'} value={value ?? ''} onChange={(v) => onChange(v || null)} options={allowNone ? [{ value: '', label: noneLabel }, ...opts] : opts} />;
}

export function useAttachmentUrl(id?: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let alive = true;
    if (id)
      db.attachments.get(id).then((a) => {
        if (a && alive) {
          u = URL.createObjectURL(a.blob);
          setUrl(u);
        }
      });
    else setUrl(null);
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url;
}

/** Downscales a photo before storing it so receipts and covers don't fill browser storage. */
async function shrink(file: File, max = 1400): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
  } catch {
    return file;
  }
}

export function PhotoInput({ value, onChange, label = 'Add photo' }: { value?: string; onChange: (id: string | undefined) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const url = useAttachmentUrl(value);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {url ? <img src={url} alt="" className="h-16 w-16 rounded-xl object-cover" /> : null}
      <button type="button" className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/[0.06] px-4 text-[14px]" onClick={() => ref.current?.click()}>
        <Camera size={16} /> {value ? 'Replace' : label}
      </button>
      {value && (
        <button type="button" className="inline-flex min-h-[44px] items-center gap-2 px-2 text-[14px] text-muted" onClick={() => onChange(undefined)}>
          <ImageOff size={16} /> Remove
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const blob = await shrink(f);
            const id = uid();
            await addOnce(db.attachments, { id, blob, type: blob.type || f.type, createdAt: nowIso() });
            onChange(id);
            setErr(null);
          } catch {
            setErr('Could not save that image. Storage may be full.');
          }
        }}
      />
      {err && <span className="text-[12px] text-loss">{err}</span>}
    </div>
  );
}
