import { nowTime, todayKey } from './date';
import { trackerDay, trackerEligible, type Data } from './metrics';

/**
 * Reminders run only while the app is open (or suspended in the background for a short time).
 * There is no push server, so a closed app cannot remind you. Each reminder fires at most once a day.
 */
const KEY = 'ascend.reminders.fired';
let getData: () => Data = () => {
  throw new Error('not ready');
};
let notify: (m: string) => void = () => undefined;
let timer: number | null = null;

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function fired(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

function tick() {
  let d: Data;
  try {
    d = getData();
  } catch {
    return;
  }
  const today = todayKey();
  const now = nowTime();
  const log = fired();
  let changed = false;
  for (const t of d.trackers) {
    if (!t.reminder?.enabled || t.archived) continue;
    if (log[t.id] === today) continue;
    if (now < t.reminder.time) continue;
    // Don't fire reminders that were due hours ago when the app is opened late.
    const [h, m] = t.reminder.time.split(':').map(Number);
    const [nh, nm] = now.split(':').map(Number);
    if (nh * 60 + nm - (h * 60 + m) > 60) continue;
    if (!trackerEligible(t, today, d)) continue;
    if (trackerDay(d, t, today).status === 'done') continue;
    log[t.id] = today;
    changed = true;
    const msg = `Reminder: ${t.name}`;
    if (notificationsSupported() && Notification.permission === 'granted') {
      navigator.serviceWorker?.ready
        .then((reg) => reg.showNotification('ASCEND', { body: msg, tag: t.id, icon: 'icons/icon-192.png' }))
        .catch(() => {
          try {
            new Notification('ASCEND', { body: msg });
          } catch {
            notify(msg);
          }
        });
    } else notify(msg);
  }
  if (changed) localStorage.setItem(KEY, JSON.stringify(log));
}

export function startReminders(get: () => Data, onInApp: (m: string) => void) {
  getData = get;
  notify = onInApp;
  if (timer === null) {
    timer = window.setInterval(tick, 30000);
    setTimeout(tick, 2000);
  }
  return () => undefined;
}

export async function requestNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}
