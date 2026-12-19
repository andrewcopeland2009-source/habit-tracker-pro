import { z } from "zod";

export const MODULES = [
  "health", "performance", "finance", "business", "productivity", "wellbeing", "social", "habits", "longevity", "goals", "benchmarks", "lab",
] as const;

export const SUMMARY_METRICS = [
  { key: "entries_month", label: "Entries this month" },
  { key: "avg_sleep", label: "Average sleep (7D)" },
  { key: "savings_progress", label: "Savings progress" },
  { key: "biz_revenue", label: "Business revenue (MTD)" },
  { key: "biz_profit", label: "Business operating profit (MTD)" },
  { key: "focus", label: "Focused work (7D)" },
  { key: "goal_progress", label: "Goal progress" },
  { key: "habit_consistency", label: "Habit consistency (30D)" },
  { key: "energy_trend", label: "Energy trend" },
  { key: "net_worth", label: "Net worth" },
  { key: "cash_flow", label: "Cash flow (MTD)" },
  { key: "screen", label: "Recreational screen (7D avg)" },
] as const;

export const settingsSchema = z.object({
  appearance: z.object({
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#D9FF43"),
    fontScale: z.number().min(0.85).max(1.25).default(1),
    density: z.enum(["compact", "comfortable"]).default("comfortable"),
    sidebar: z.enum(["expanded", "collapsed", "auto"]).default("auto"),
    animation: z.enum(["off", "subtle", "full"]).default("full"),
    graphics: z.enum(["low", "medium", "high", "cinematic"]).default("high"),
    reducedMotion: z.enum(["system", "on", "off"]).default("system"),
    backgroundEffects: z.boolean().default(true),
    bootSequence: z.boolean().default(true),
    dashboardMetrics: z.array(z.string()).default(["entries_month", "avg_sleep", "savings_progress", "biz_revenue", "biz_profit", "focus", "goal_progress", "habit_consistency", "energy_trend"]),
  }).default({}),
  preferences: z.object({
    dateFormat: z.enum(["YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY", "DD MMM YYYY"]).default("DD MMM YYYY"),
    units: z.enum(["metric", "imperial"]).default("metric"),
    checkinTime: z.string().regex(/^\d{2}:\d{2}$/).default("21:30"),
    enabledModules: z.array(z.enum(MODULES)).default([...MODULES]),
    comparisonPeriod: z.enum(["7d", "14d", "30d", "90d"]).default("30d"),
    weekStartsMonday: z.boolean().default(true),
  }).default({}),
  targets: z.object({
    sleepHours: z.number().min(4).max(14).nullable().default(null),
    bedtime: z.string().regex(/^\d{2}:\d{2}$/).nullable().default(null),
    wakeTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().default(null),
    focusMinPerDay: z.number().min(0).max(960).nullable().default(null),
    screenMinPerDay: z.number().min(0).max(1440).nullable().default(null),
    activeDaysPerWeek: z.number().min(0).max(7).nullable().default(null),
    monthlySavingsCents: z.number().int().min(0).nullable().default(null),
    savingsGoalCents: z.number().int().min(0).nullable().default(null),
    learningHoursPerWeek: z.number().min(0).max(80).nullable().default(null),
    socialMinPerWeek: z.number().min(0).max(10080).nullable().default(null),
  }).default({}),
  analytics: z.object({
    rollingWindow: z.number().int().min(3).max(60).default(7),
    showPopulationBenchmarks: z.boolean().default(true),
    minCorrelationObs: z.number().int().min(10).max(365).default(20),
    diagnosticsEnabled: z.boolean().default(true),
    thresholds: z.object({
      sleepDropMin: z.number().min(10).max(240).default(30),
      spendIncreasePct: z.number().min(5).max(200).default(15),
      screenIncreaseMin: z.number().min(10).max(300).default(30),
      stressHigh: z.number().min(5).max(10).default(7),
      habitConsistencyLow: z.number().min(0.1).max(0.9).default(0.5),
    }).default({}),
  }).default({}),
  privacy: z.object({
    ai: z.object({
      provider: z.enum(["disabled", "ollama", "openai_compatible"]).default("disabled"),
      endpoint: z.string().default("http://127.0.0.1:11434"),
      model: z.string().default("llama3.1"),
      allowJournal: z.boolean().default(false),
    }).default({}),
    lockEnabled: z.boolean().default(false),
  }).default({}),
});

export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

export function mergeSettings(raw: unknown): Settings {
  const r = settingsSchema.safeParse(raw ?? {});
  return r.success ? r.data : DEFAULT_SETTINGS;
}
