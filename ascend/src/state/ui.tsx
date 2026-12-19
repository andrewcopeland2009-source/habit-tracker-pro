import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { todayKey } from '../lib/date';
import type { DateKey } from '../db/types';

export type Tab = 'today' | 'finances' | 'habits' | 'analytics' | 'profile';
export interface Route {
  tab: Tab;
  path: string[];
}

export interface SheetReq {
  key: number;
  name: string;
  props: Record<string, unknown>;
}

export interface Toast {
  id: number;
  message: string;
  undo?: () => Promise<void> | void;
  tone?: 'default' | 'error';
}

interface ConfirmReq {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (v: boolean) => void;
}

interface UI {
  route: Route;
  go: (tab: Tab, ...path: string[]) => void;
  back: () => void;
  date: DateKey;
  setDate: (d: DateKey) => void;
  sheets: SheetReq[];
  openSheet: (name: string, props?: Record<string, unknown>) => void;
  closeSheet: (key?: number) => void;
  toasts: Toast[];
  toast: (message: string, opts?: { undo?: Toast['undo']; tone?: Toast['tone'] }) => void;
  dismissToast: (id: number) => void;
  confirm: (o: Omit<ConfirmReq, 'resolve'>) => Promise<boolean>;
  confirmReq: ConfirmReq | null;
}

const Ctx = createContext<UI | null>(null);
const TABS: Tab[] = ['today', 'finances', 'habits', 'analytics', 'profile'];

function parseHash(): Route {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const tab = (TABS as string[]).includes(parts[0]) ? (parts[0] as Tab) : 'today';
  return { tab, path: tab === parts[0] ? parts.slice(1) : [] };
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<Route>(parseHash);
  const [date, setDate] = useState<DateKey>(todayKey);
  const [sheets, setSheets] = useState<SheetReq[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmReq, setConfirmReq] = useState<ConfirmReq | null>(null);
  const seq = useRef(1);

  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // Follow the calendar day forward if the app stays open past midnight.
  const lastToday = useRef(todayKey());
  useEffect(() => {
    const id = setInterval(() => {
      const t = todayKey();
      if (t !== lastToday.current) {
        setDate((d) => (d === lastToday.current ? t : d));
        lastToday.current = t;
      }
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const go = useCallback((tab: Tab, ...path: string[]) => {
    const h = '#/' + [tab, ...path].map(encodeURIComponent).join('/');
    if (location.hash !== h) location.hash = h;
    window.scrollTo({ top: 0 });
  }, []);
  const back = useCallback(() => {
    const r = parseHash();
    if (r.path.length) go(r.tab, ...r.path.slice(0, -1));
    else history.back();
  }, [go]);

  const openSheet = useCallback((name: string, props: Record<string, unknown> = {}) => {
    setSheets((s) => [...s, { key: seq.current++, name, props }]);
  }, []);
  const closeSheet = useCallback((key?: number) => {
    setSheets((s) => (key === undefined ? s.slice(0, -1) : s.filter((x) => x.key !== key)));
  }, []);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (message: string, opts: { undo?: Toast['undo']; tone?: Toast['tone'] } = {}) => {
      const id = seq.current++;
      setToasts((t) => [...t.slice(-2), { id, message, ...opts }]);
      setTimeout(() => dismissToast(id), opts.undo ? 6000 : 3200);
    },
    [dismissToast],
  );

  const confirm = useCallback((o: Omit<ConfirmReq, 'resolve'>) => new Promise<boolean>((resolve) => setConfirmReq({ ...o, resolve })), []);

  const value = useMemo<UI>(
    () => ({
      route, go, back, date, setDate, sheets, openSheet, closeSheet, toasts, toast, dismissToast,
      confirm,
      confirmReq: confirmReq && { ...confirmReq, resolve: (v: boolean) => { confirmReq.resolve(v); setConfirmReq(null); } },
    }),
    [route, go, back, date, sheets, openSheet, closeSheet, toasts, toast, dismissToast, confirm, confirmReq],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUI(): UI {
  const u = useContext(Ctx);
  if (!u) throw new Error('useUI outside UIProvider');
  return u;
}
