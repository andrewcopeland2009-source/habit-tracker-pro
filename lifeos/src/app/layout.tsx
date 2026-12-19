import type { Metadata, Viewport } from "next";
import "./globals.css";
import { conn } from "@/db/client";
import { getProfile, getSettings, getToday } from "@/server/repo";
import { isUnlocked } from "@/server/auth";
import { Shell } from "@/components/shell/Shell";
import { LockScreen } from "@/components/shell/LockScreen";
import * as s from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "LIFE//OS", description: "Personal intelligence system", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#08090B", width: "device-width", initialScale: 1 };

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const unlocked = await isUnlocked();
  const c = await conn();
  const settings = getSettings(c);
  const profile = getProfile(c);
  const a = settings.appearance;
  const style = { "--accent": hexToRgb(a.accent), "--font-scale": a.fontScale } as React.CSSProperties;
  const htmlProps = { lang: "en", style, "data-density": a.density, "data-motion": a.animation === "off" || a.reducedMotion === "on" ? "off" : "on" };

  if (!unlocked) {
    return (
      <html {...htmlProps}>
        <body className="texture"><LockScreen /></body>
      </html>
    );
  }

  const count = c.db.select({ n: sql<number>`count(*)` }).from(s.dailyEntries).get()?.n ?? 0;
  const last = c.db.select({ d: s.dailyEntries.date }).from(s.dailyEntries).orderBy(desc(s.dailyEntries.date)).limit(1).get()?.d ?? null;
  const goals = c.db.select({ id: s.goals.id, name: s.goals.name }).from(s.goals).all();
  const habits = c.db.select({ id: s.habits.id, name: s.habits.name }).from(s.habits).where(eq(s.habits.archived, false)).all();

  return (
    <html {...htmlProps}>
      <body className="texture">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[300] bg-accent text-bg px-3 py-2">Skip to content</a>
        <Shell
          mode={c.mode}
          prefs={{
            graphics: a.graphics, animation: a.animation, reducedMotion: a.reducedMotion, backgroundEffects: a.backgroundEffects,
            bootSequence: a.bootSequence, sidebar: a.sidebar, enabledModules: settings.preferences.enabledModules, checkinTime: settings.preferences.checkinTime, dateFormat: settings.preferences.dateFormat, weekStartsMonday: settings.preferences.weekStartsMonday,
          }}
          profileName={profile.name}
          lastEntry={last}
          today={getToday(c)}
          entries={count}
          timeZone={profile.timeZone}
          palette={{ goals, habits }}
        >
          {children}
        </Shell>
      </body>
    </html>
  );
}
