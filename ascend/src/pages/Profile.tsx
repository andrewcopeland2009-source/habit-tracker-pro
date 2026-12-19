import { Bell, ChevronLeft, ChevronRight, Database, Download, Eye, EyeOff, FolderTree, LayoutGrid, Palette, Plus, Shield, SlidersHorizontal, Target, Upload, Wallet, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SortableList } from '../components/Sortable';
import { Button, Card, Field, IconButton, Input, List, Row, SectionTitle, Segmented, Select, Sheet, Toggle, cx } from '../components/ui';
import { ACCENTS } from '../db/defaults';
import type { NamedItem, Settings } from '../db/types';
import { saveTracker } from '../lib/actions';
import { buildBackup, download, eraseAll, financeCsv, habitsCsv, restoreBackup, stamp, validateBackup, type Backup } from '../lib/backup';
import { todayKey } from '../lib/date';
import { uid } from '../lib/id';
import { notificationsSupported, requestNotifications } from '../lib/reminders';
import { currentVersion } from '../lib/schedule';
import { mlToOz, ozToMl } from '../lib/units';
import { updateSettings, useData } from '../state/data';
import { useUI } from '../state/ui';
import { CARD_LABELS, cardEnabled } from './Today';

export default function Profile() {
  const ui = useUI();
  const sub = ui.route.path[0];
  const back = (title: string, children: ReactNode) => (
    <div>
      <div className="flex items-center gap-1 pt-3">
        <IconButton label="Back" onClick={() => ui.go('profile')}><ChevronLeft size={22} /></IconButton>
        <h1 className="text-[22px] font-bold tracking-tight">{title}</h1>
      </div>
      <div className="mt-2">{children}</div>
    </div>
  );
  if (sub === 'dashboard') return back('Dashboard', <DashboardSettings />);
  if (sub === 'finance') return back('Finance settings', <FinanceSettings />);
  if (sub === 'data') return back('Backup & data', <DataSettings />);
  return <ProfileHome />;
}

function NavRow({ icon: I, label, sub, onClick }: { icon: typeof Bell; label: string; sub?: string; onClick: () => void }) {
  return (
    <Row onClick={onClick}>
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/[0.06] text-muted"><I size={17} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{label}</span>
        {sub && <span className="block truncate text-[12px] text-faint">{sub}</span>}
      </span>
      <ChevronRight size={16} className="text-faint" />
    </Row>
  );
}

function ProfileHome() {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const [name, setName] = useState(s.name);
  const water = d.trackers.find((t) => t.system === 'water');
  const waterTarget = water ? currentVersion(water).target : null;
  const [wt, setWt] = useState(waterTarget ? String(Math.round(s.waterUnit === 'oz' ? mlToOz(waterTarget) : waterTarget)) : '');
  const [books, setBooks] = useState(String(s.readingGoal.booksPerYear ?? ''));
  const [perm, setPerm] = useState<string>(notificationsSupported() ? Notification.permission : 'unsupported');
  const standalone = typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

  useEffect(() => setWt(waterTarget ? String(Math.round(s.waterUnit === 'oz' ? mlToOz(waterTarget) : waterTarget)) : ''), [s.waterUnit, waterTarget]);

  const modules: [keyof Settings['modules'], string, string?][] = [
    ['finance', 'Finances', 'Profit, income, expenses, budgets'],
    ['investments', 'Investments'],
    ['water', 'Water'],
    ['meals', 'Meals'],
    ['workouts', 'Workouts'],
    ['reading', 'Reading'],
    ['skincare', 'Skincare'],
    ['journal', 'Daily reflection'],
    ['score', 'Daily completion score'],
  ];

  return (
    <div>
      <header className="pb-2 pt-4"><h1 className="text-[28px] font-bold tracking-tight">Profile</h1></header>
      <Card className="p-4">
        <Field label="Your name">
          <div className="flex gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
            <Button disabled={name.trim() === s.name} onClick={() => updateSettings({ name: name.trim() })}>Save</Button>
          </div>
        </Field>
      </Card>

      <SectionTitle>Customize</SectionTitle>
      <List>
        <NavRow icon={LayoutGrid} label="Dashboard" sub="Reorder, hide and pin cards" onClick={() => ui.go('profile', 'dashboard')} />
        <NavRow icon={FolderTree} label="Categories" sub={`${d.categories.filter((c) => !c.archived).length} active · create, nest, reorder, archive`} onClick={() => ui.go('habits')} />
        <NavRow icon={SlidersHorizontal} label="Trackers" sub="Create, edit, move, hide, archive" onClick={() => ui.go('habits', 'trackers')} />
        <NavRow icon={Wallet} label="Finance settings" sub="Expense categories, payment methods, sources" onClick={() => ui.go('profile', 'finance')} />
        <NavRow icon={Database} label="Backup & data" sub="Export, import, CSV, storage" onClick={() => ui.go('profile', 'data')} />
      </List>

      <SectionTitle>Modules</SectionTitle>
      <Card className="divide-y divide-line px-4">
        {modules.map(([k, label, desc]) => (
          <Toggle key={k} checked={s.modules[k]} onChange={(v) => updateSettings({ modules: { ...s.modules, [k]: v } })} label={label} description={desc} />
        ))}
      </Card>
      <p className="mt-2 px-1 text-[12px] text-faint">Turning a module off hides it. Its records are kept.</p>

      <SectionTitle><span className="inline-flex items-center gap-1.5"><Target size={13} /> Targets</span></SectionTitle>
      <Card className="p-4">
        <Field label={`Daily water target (${s.waterUnit})`} hint="Applies from today; past days keep their target. Hydration needs vary — this is a guide, not a minimum to exceed.">
          <div className="flex gap-2">
            <Input inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder="No target" />
            <Button onClick={async () => {
              if (!water) return;
              const n = wt.trim() ? Number(wt) : null;
              if (n !== null && !(n > 0 && n < (s.waterUnit === 'oz' ? 300 : 9000))) return ui.toast('Enter a realistic target', { tone: 'error' });
              const ml = n === null ? null : Math.round(s.waterUnit === 'oz' ? ozToMl(n) : n);
              const cv = currentVersion(water);
              await saveTracker(water, { ...cv, target: ml }, todayKey());
              ui.toast('Water target saved');
            }}>Save</Button>
          </div>
        </Field>
        <Field label="Books per year">
          <div className="flex gap-2">
            <Input inputMode="numeric" value={books} onChange={(e) => setBooks(e.target.value.replace(/\D/g, ''))} placeholder="No goal" />
            <Button onClick={() => updateSettings({ readingGoal: { ...s.readingGoal, booksPerYear: books ? Number(books) : null } }).then(() => ui.toast('Reading goal saved'))}>Save</Button>
          </div>
        </Field>
        <Button variant="ghost" className="mt-2" onClick={() => ui.go('finances', 'profit')}>Profit targets</Button>
        <Button variant="ghost" className="mt-2" onClick={() => ui.go('finances', 'investments')}>Planned funding</Button>
      </Card>

      <SectionTitle><span className="inline-flex items-center gap-1.5"><Palette size={13} /> Preferences</span></SectionTitle>
      <Card className="p-4">
        <Field label="Water unit"><Segmented value={s.waterUnit} onChange={(v) => updateSettings({ waterUnit: v })} options={[{ value: 'oz', label: 'Ounces' }, { value: 'ml', label: 'Millilitres' }]} /></Field>
        <Field label="Default weight unit"><Segmented value={s.weightUnit} onChange={(v) => updateSettings({ weightUnit: v })} options={[{ value: 'lb', label: 'lb' }, { value: 'kg', label: 'kg' }]} /></Field>
        <Field label="Week starts on"><Segmented value={String(s.weekStart) as '0' | '1'} onChange={(v) => updateSettings({ weekStart: Number(v) as 0 | 1 })} options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]} /></Field>
        <Field label="Currency" hint="Display only. Amounts are not converted.">
          <Select value={s.currency} onChange={(v) => updateSettings({ currency: v })} options={['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'CHF', 'JPY', 'MXN', 'INR'].map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label="Chart style"><Segmented value={s.chartStyle} onChange={(v) => updateSettings({ chartStyle: v })} options={[{ value: 'bar', label: 'Bars' }, { value: 'line', label: 'Lines' }]} /></Field>
        <div className="mt-2"><Toggle checked={s.showCumulative} onChange={(v) => updateSettings({ showCumulative: v })} label="Show cumulative profit charts" /></div>
        <Field label="Accent color">
          <div className="flex flex-wrap gap-2.5">
            {Object.entries(ACCENTS).map(([n, rgb]) => (
              <button key={n} type="button" aria-label={n} aria-pressed={s.accent === n} onClick={() => updateSettings({ accent: n })} className={cx('h-10 w-10 rounded-full', s.accent === n && 'ring-2 ring-white ring-offset-2 ring-offset-card')} style={{ background: `rgb(${rgb})` }} />
            ))}
          </div>
        </Field>
      </Card>

      <SectionTitle><span className="inline-flex items-center gap-1.5"><Bell size={13} /> Reminders</span></SectionTitle>
      <Card className="p-4 text-[13px] leading-relaxed text-muted">
        <p>Reminders are set per tracker (edit a tracker → Reminder). ASCEND has no server, so reminders only fire while the app is open or was used very recently. A closed app can’t remind you.</p>
        <p className="mt-2">
          {perm === 'unsupported'
            ? standalone ? 'This device doesn’t support web notifications. Reminders appear inside the app.' : 'On iPhone, notifications need iOS 16.4+ and the app added to your Home Screen. Until then, reminders appear inside the app.'
            : perm === 'granted' ? 'System notifications are allowed.' : perm === 'denied' ? 'Notifications are blocked. Re-enable them in system settings for this app.' : 'You can allow system notifications; otherwise reminders appear inside the app.'}
        </p>
        {perm === 'default' && <Button className="mt-3" onClick={async () => setPerm(await requestNotifications())}>Allow notifications</Button>}
      </Card>

      <SectionTitle><span className="inline-flex items-center gap-1.5"><Shield size={13} /> Privacy</span></SectionTitle>
      <Card className="p-4 text-[13px] leading-relaxed text-muted">
        Everything is stored in this browser’s local database on this device. There’s no account, cloud sync, analytics or data sharing, and data is not encrypted by ASCEND beyond your device’s own protection. Clearing website data or removing the Home Screen app can erase it — export backups regularly.
      </Card>
      <p className="mt-6 text-center text-[11px] tracking-[0.3em] text-faint">ASCEND · LIFE IN NUMBERS</p>
    </div>
  );
}

/* ---------------------------------------------------------------- dashboard */

function DashboardSettings() {
  const d = useData();
  const ui = useUI();
  const s = d.settings;
  const [adding, setAdding] = useState(false);
  const items = s.dashboard.filter((c) => cardEnabled(c.id, d) || c.id.startsWith('tracker:'));
  const label = (id: string) => (id.startsWith('tracker:') ? `${d.idx.tracker.get(id.slice(8))?.name ?? 'Deleted tracker'} (tracker)` : CARD_LABELS[id] ?? id);
  const pinnable = d.trackers.filter((t) => !t.archived && !s.dashboard.some((c) => c.id === `tracker:${t.id}`));
  const save = (dash: Settings['dashboard']) => updateSettings({ dashboard: dash });
  return (
    <div>
      <p className="px-1 text-[13px] text-muted">Drag, or use the arrows, to reorder Today. Hidden cards keep their data.</p>
      <div className="mt-3">
        <SortableList
          items={items}
          onReorder={(ids) => save([...ids.map((id) => s.dashboard.find((c) => c.id === id)!), ...s.dashboard.filter((c) => !ids.includes(c.id))])}
          render={(c) => (
            <div className="flex items-center gap-2">
              <span className={cx('flex-1 truncate text-[15px]', c.hidden && 'text-faint')}>{label(c.id)}</span>
              {c.id.startsWith('tracker:') ? (
                <IconButton label="Remove card" onClick={() => save(s.dashboard.filter((x) => x.id !== c.id))}><X size={16} /></IconButton>
              ) : (
                <IconButton label={c.hidden ? 'Show card' : 'Hide card'} onClick={() => save(s.dashboard.map((x) => (x.id === c.id ? { ...x, hidden: !x.hidden } : x)))}>
                  {c.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                </IconButton>
              )}
            </div>
          )}
        />
      </div>
      <Button className="mt-3" block onClick={() => setAdding(true)}><Plus size={16} /> Add a tracker card</Button>
      <p className="mt-2 px-1 text-[12px] text-faint">Cards for disabled modules are hidden. Enable modules in Profile.</p>
      {adding && (
        <Sheet onClose={() => setAdding(false)} title="Add tracker card">
          {pinnable.length === 0 ? <p className="py-6 text-center text-[13px] text-faint">Every tracker is already on the dashboard.</p> : (
            <div className="divide-y divide-line">
              {pinnable.map((t) => (
                <button key={t.id} type="button" className="block min-h-[52px] w-full px-1 text-left text-[15px]" onClick={async () => { await save([...s.dashboard, { id: `tracker:${t.id}`, hidden: false }]); setAdding(false); ui.toast(`${t.name} added to Today`); }}>
                  {t.name}
                </button>
              ))}
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- finance settings */

function NamedListEditor({ title, items, onChange, inUse }: { title: string; items: NamedItem[]; onChange: (items: NamedItem[]) => void; inUse: (id: string) => boolean }) {
  const [draft, setDraft] = useState('');
  const ui = useUI();
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <List>
        {items.map((c) => (
          <div key={c.id} className="flex min-h-[52px] items-center gap-2 px-3">
            <Input className={cx('!min-h-[40px] flex-1 border-transparent bg-transparent', c.archived && 'text-faint')} value={c.name} aria-label={`Rename ${c.name}`} onChange={(e) => onChange(items.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} />
            <Button size="sm" variant="ghost" onClick={async () => {
              if (c.archived) return onChange(items.map((x) => (x.id === c.id ? { ...x, archived: false } : x)));
              if (inUse(c.id)) {
                onChange(items.map((x) => (x.id === c.id ? { ...x, archived: true } : x)));
                ui.toast('Archived — existing records keep this category');
              } else if (await ui.confirm({ title: `Remove “${c.name}”?`, message: 'No records use it.', confirmLabel: 'Remove', danger: true })) onChange(items.filter((x) => x.id !== c.id));
            }}>{c.archived ? 'Restore' : 'Remove'}</Button>
          </div>
        ))}
      </List>
      <div className="mt-2 flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New category" aria-label={`New ${title}`} />
        <Button disabled={!draft.trim()} onClick={() => { onChange([...items, { id: uid(), name: draft.trim() }]); setDraft(''); }}>Add</Button>
      </div>
    </>
  );
}

function FinanceSettings() {
  const d = useData();
  const s = d.settings;
  const [pm, setPm] = useState('');
  const [src, setSrc] = useState('');
  return (
    <div>
      <NamedListEditor
        title="Expense categories"
        items={s.expenseCategories}
        inUse={(id) => d.transactions.some((t) => t.type === 'expense' && t.category === id)}
        onChange={(items) => updateSettings({ expenseCategories: items.map((x) => ({ ...x, budget: (x as { budget?: number | null }).budget ?? null })) })}
      />
      <NamedListEditor title="Income categories" items={s.incomeCategories} inUse={(id) => d.transactions.some((t) => t.type === 'income' && t.category === id)} onChange={(items) => updateSettings({ incomeCategories: items })} />
      <NamedListEditor title="Investment categories" items={s.investmentCategories} inUse={(id) => d.investments.some((i) => i.category === id)} onChange={(items) => updateSettings({ investmentCategories: items })} />

      <SectionTitle>Payment methods</SectionTitle>
      <List>
        {s.paymentMethods.map((m) => (
          <Row key={m}>
            <span className="flex-1 text-[15px]">{m}</span>
            <Button size="sm" variant="ghost" onClick={() => updateSettings({ paymentMethods: s.paymentMethods.filter((x) => x !== m) })}>Remove</Button>
          </Row>
        ))}
      </List>
      <div className="mt-2 flex gap-2">
        <Input value={pm} onChange={(e) => setPm(e.target.value)} placeholder="e.g. Business card" aria-label="New payment method" />
        <Button disabled={!pm.trim() || s.paymentMethods.includes(pm.trim())} onClick={() => { updateSettings({ paymentMethods: [...s.paymentMethods, pm.trim()] }); setPm(''); }}>Add</Button>
      </div>

      <SectionTitle>Profit sources</SectionTitle>
      <List>
        {s.profitSources.map((m) => (
          <Row key={m}>
            <span className="flex-1 text-[15px]">{m}</span>
            <Button size="sm" variant="ghost" onClick={() => updateSettings({ profitSources: s.profitSources.filter((x) => x !== m) })}>Remove</Button>
          </Row>
        ))}
      </List>
      <div className="mt-2 flex gap-2">
        <Input value={src} onChange={(e) => setSrc(e.target.value)} placeholder="e.g. Online store" aria-label="New profit source" />
        <Button disabled={!src.trim() || s.profitSources.includes(src.trim())} onClick={() => { updateSettings({ profitSources: [...s.profitSources, src.trim()] }); setSrc(''); }}>Add</Button>
      </div>
      <p className="mt-2 px-1 text-[12px] text-faint">Removing a source only removes the suggestion. Past entries keep their source.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- data */

function DataSettings() {
  const d = useData();
  const ui = useUI();
  const fileRef = useRef<HTMLInputElement>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [pending, setPending] = useState<{ backup: Backup; counts: Record<string, number>; name: string } | null>(null);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const [eraseOpen, setEraseOpen] = useState(false);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => undefined);
    navigator.storage?.persisted?.().then(setPersisted).catch(() => undefined);
  }, [d]);

  const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
  const total = d.entries.length + d.profit.length + d.transactions.length + d.investmentEvents.length + d.workouts.length + d.journal.length + d.taskEvents.length;

  return (
    <div>
      <Card className="p-4 text-[13px] leading-relaxed text-muted">
        <p><span className="font-semibold text-ink">Back up regularly.</span> Your data lives only in this browser on this device. Clearing website data, using private browsing, or deleting the Home Screen app can erase it, and iOS may clear storage for sites you haven’t opened in a while.</p>
        <p className="mt-2">{total} records · {usage ? `${mb(usage.used)} used` : 'storage size unavailable'} · {persisted === null ? 'persistence unknown' : persisted ? 'persistent storage granted' : 'storage not marked persistent'}</p>
        {persisted === false && <Button size="sm" className="mt-2" onClick={async () => setPersisted((await navigator.storage?.persist?.()) ?? false)}>Request persistent storage</Button>}
      </Card>

      <SectionTitle>Backup</SectionTitle>
      <List>
        <Row onClick={async () => {
          setBusy(true);
          try {
            const b = await buildBackup(true);
            download(`ascend-backup-${stamp()}.json`, JSON.stringify(b), 'application/json');
            ui.toast('Backup downloaded');
          } catch (e) {
            ui.toast(`Backup failed: ${(e as Error).message}`, { tone: 'error' });
          } finally {
            setBusy(false);
          }
        }}>
          <Download size={18} className="text-accent" />
          <span className="flex-1"><span className="block text-[15px]">Export full backup (JSON)</span><span className="block text-[12px] text-faint">All records, settings and photos</span></span>
        </Row>
        <Row onClick={() => fileRef.current?.click()}>
          <Upload size={18} className="text-accent" />
          <span className="flex-1"><span className="block text-[15px]">Import backup</span><span className="block text-[12px] text-faint">Validated first. You choose merge or replace.</span></span>
        </Row>
      </List>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        setErrors(null);
        try {
          const parsed = JSON.parse(await f.text());
          const v = validateBackup(parsed);
          if (v.ok) setPending({ backup: v.backup, counts: v.counts, name: f.name });
          else setErrors(v.errors);
        } catch {
          setErrors(['The file could not be read as JSON.']);
        }
      }} />
      {errors && (
        <Card className="mt-2 border-loss/40 p-4 text-[13px]">
          <div className="font-semibold text-loss">Import refused. Nothing was changed.</div>
          <ul className="mt-1 list-disc pl-5 text-muted">{errors.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </Card>
      )}

      <SectionTitle>Spreadsheet exports</SectionTitle>
      <List>
        <Row onClick={() => download(`ascend-finances-${stamp()}.csv`, financeCsv(d), 'text/csv')}>
          <Download size={18} className="text-muted" />
          <span className="flex-1"><span className="block text-[15px]">Financial records (CSV)</span><span className="block text-[12px] text-faint">Manual profit, income, expenses, investment records — each labeled</span></span>
        </Row>
        <Row onClick={() => download(`ascend-habits-${stamp()}.csv`, habitsCsv(d), 'text/csv')}>
          <Download size={18} className="text-muted" />
          <span className="flex-1"><span className="block text-[15px]">Habit history (CSV)</span><span className="block text-[12px] text-faint">Tracker entries, workouts, task history, reflections</span></span>
        </Row>
      </List>

      <SectionTitle>Danger zone</SectionTitle>
      <Button variant="danger" block onClick={() => setEraseOpen(true)}>Erase all data</Button>

      {pending && (
        <Sheet onClose={() => setPending(null)} title="Import backup">
          <p className="px-1 text-[13px] text-muted">{pending.name} · exported {new Date(pending.backup.exportedAt).toLocaleString()}</p>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 px-1 text-[13px]">
            {Object.entries(pending.counts).filter(([, n]) => n).map(([k, n]) => (
              <div key={k} className="flex justify-between"><span className="text-muted">{k}</span><span className="num">{n}</span></div>
            ))}
          </div>
          <div className="mt-5 space-y-2">
            <Button block variant="primary" disabled={busy} onClick={async () => {
              if (!(await ui.confirm({ title: 'Merge backup?', message: 'Records from the backup are added. Records with the same ID are replaced by the backup’s version. Your current settings are kept.', confirmLabel: 'Merge' }))) return;
              setBusy(true);
              try { await restoreBackup(pending.backup, 'merge'); ui.toast('Backup merged'); setPending(null); } catch (e) { ui.toast(`Import failed, nothing changed: ${(e as Error).message}`, { tone: 'error' }); } finally { setBusy(false); }
            }}>Merge with current data</Button>
            <Button block variant="danger" disabled={busy} onClick={async () => {
              if (!(await ui.confirm({ title: 'Replace everything?', message: 'All current data on this device is deleted and replaced by the backup. This can’t be undone — export a backup first if unsure.', confirmLabel: 'Replace', danger: true }))) return;
              setBusy(true);
              try { await restoreBackup(pending.backup, 'replace'); ui.toast('Backup restored'); setPending(null); } catch (e) { ui.toast(`Import failed, nothing changed: ${(e as Error).message}`, { tone: 'error' }); } finally { setBusy(false); }
            }}>Replace all data</Button>
          </div>
        </Sheet>
      )}

      {eraseOpen && (
        <Sheet onClose={() => setEraseOpen(false)} title="Erase all data">
          <p className="px-1 text-[14px] leading-relaxed text-muted">This deletes every record, category, tracker, photo and setting on this device. It can’t be undone. Type <span className="font-semibold text-ink">ERASE</span> to confirm.</p>
          <Input className="mt-3" value={eraseText} onChange={(e) => setEraseText(e.target.value)} aria-label="Type ERASE to confirm" autoCapitalize="characters" />
          <Button className="mt-3" block variant="danger" disabled={eraseText !== 'ERASE'} onClick={async () => { await eraseAll(); location.reload(); }}>Erase everything</Button>
        </Sheet>
      )}
    </div>
  );
}
