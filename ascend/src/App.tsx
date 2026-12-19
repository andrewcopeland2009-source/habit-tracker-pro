import { AnimatePresence, motion } from 'framer-motion';
import { BarChart3, CheckCircle2, Home, Plus, User, Wallet } from 'lucide-react';
import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { Button, Sheet, cx } from './components/ui';
import { ACCENTS } from './db/defaults';
import { startReminders } from './lib/reminders';
import { CategoryDeleteSheet, CategoryEditSheet, GoalSheet, MoveSheet, TaskSheet, TrackerEditSheet } from './sheets/EditSheets';
import { InvEventSheet, InvestmentSheet, ProfitSheet, RecurringSheet, TxSheet } from './sheets/FinanceSheets';
import { CalendarSheet, QuickLogSheet, RescheduleSheet, SearchSheet } from './sheets/HubSheets';
import { BookSheet, JournalSheet, MealSheet, ReadingSheet, TrackerLogSheet, WaterSheet, WorkoutSheet } from './sheets/LogSheets';
import { useData } from './state/data';
import { useUI, type Tab } from './state/ui';
import Today from './pages/Today';

const Finances = lazy(() => import('./pages/Finances'));
const Habits = lazy(() => import('./pages/Habits'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Profile = lazy(() => import('./pages/Profile'));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SHEETS: Record<string, ComponentType<any>> = {
  quicklog: QuickLogSheet,
  search: SearchSheet,
  calendar: CalendarSheet,
  profit: ProfitSheet,
  tx: TxSheet,
  recurring: RecurringSheet,
  investment: InvestmentSheet,
  'inv-event': InvEventSheet,
  water: WaterSheet,
  meal: MealSheet,
  workout: WorkoutSheet,
  reading: ReadingSheet,
  book: BookSheet,
  journal: JournalSheet,
  'tracker-log': TrackerLogSheet,
  'tracker-edit': TrackerEditSheet,
  'category-edit': CategoryEditSheet,
  'category-delete': CategoryDeleteSheet,
  task: TaskSheet,
  goal: GoalSheet,
  move: MoveSheet,
  reschedule: RescheduleSheet,
};

const TABS: { id: Tab; label: string; icon: typeof Home }[] = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'finances', label: 'Finances', icon: Wallet },
  { id: 'habits', label: 'Habits', icon: CheckCircle2 },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function App() {
  const ui = useUI();
  const d = useData();

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', ACCENTS[d.settings.accent] ?? ACCENTS.Emerald);
  }, [d.settings.accent]);

  useEffect(() => startReminders(() => d, (m) => ui.toast(m)), [d, ui.toast]);

  const tab = ui.route.tab;
  const Page = { today: Today, finances: Finances, habits: Habits, analytics: Analytics, profile: Profile }[tab];
  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);

  return (
    <div className="min-h-[100dvh] bg-bg">
      <main className="pt-safe pb-nav mx-auto w-full max-w-2xl px-4">
        <Suspense fallback={<div className="py-24 text-center text-[13px] text-faint">Loading…</div>}>
          <Page />
        </Suspense>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-black/85 backdrop-blur-xl" aria-label="Main">
        <div className="mx-auto grid max-w-2xl grid-cols-[1fr_1fr_76px_1fr_1fr_1fr] items-end px-1 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5">
          {left.map((t) => <TabBtn key={t.id} t={t} active={tab === t.id} onClick={() => ui.go(t.id)} />)}
          <div className="flex justify-center">
            <button
              type="button"
              aria-label="Quick log"
              onClick={() => ui.openSheet('quicklog')}
              className="-mt-6 flex h-[58px] w-[58px] items-center justify-center rounded-full bg-accent text-black shadow-[0_10px_30px_-8px_rgb(var(--accent)/0.6)] transition active:scale-95"
            >
              <Plus size={28} strokeWidth={2.4} />
            </button>
          </div>
          {right.map((t) => <TabBtn key={t.id} t={t} active={tab === t.id} onClick={() => ui.go(t.id)} />)}
        </div>
      </nav>

      {ui.sheets.map((s, i) => {
        const C = SHEETS[s.name];
        return C ? <C key={s.key} {...s.props} onClose={() => ui.closeSheet(s.key)} z={50 + i} /> : null;
      })}

      <ConfirmHost />
      <Toasts />
    </div>
  );
}

function TabBtn({ t, active, onClick }: { t: (typeof TABS)[number]; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} className={cx('flex min-h-[50px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition', active ? 'text-ink' : 'text-faint')}>
      <t.icon size={22} strokeWidth={active ? 2.2 : 1.8} />
      {t.label}
    </button>
  );
}

function ConfirmHost() {
  const { confirmReq } = useUI();
  if (!confirmReq) return null;
  return (
    <Sheet onClose={() => confirmReq.resolve(false)} title={confirmReq.title} z={90}>
      {confirmReq.message && <p className="px-1 pt-1 text-center text-[14px] leading-relaxed text-muted">{confirmReq.message}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button onClick={() => confirmReq.resolve(false)}>Cancel</Button>
        <Button variant={confirmReq.danger ? 'danger' : 'primary'} onClick={() => confirmReq.resolve(true)}>{confirmReq.confirmLabel ?? 'Confirm'}</Button>
      </div>
    </Sheet>
  );
}

function Toasts() {
  const { toasts, dismissToast } = useUI();
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[100] flex flex-col items-center gap-2 px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 92px)' }} aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            className={cx('pointer-events-auto flex min-h-[48px] w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-raised px-4 py-2 shadow-float', t.tone === 'error' && 'border-loss/40')}
            role="status"
          >
            <span className={cx('min-w-0 flex-1 text-[14px]', t.tone === 'error' && 'text-loss')}>{t.message}</span>
            {t.undo && (
              <button type="button" className="min-h-[40px] px-2 text-[14px] font-semibold text-accent" onClick={async () => { dismissToast(t.id); await t.undo!(); }}>
                Undo
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
