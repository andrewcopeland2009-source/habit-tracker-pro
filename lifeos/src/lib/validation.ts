/** Runtime validation for every write path. Empty strings become null: skipped ≠ zero. */
import { z } from "zod";
import { isISODate } from "./dates";

const blankToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
const num = (lo: number, hi: number) => z.preprocess(blankToNull, z.coerce.number().min(lo).max(hi).nullable());
const int = (lo: number, hi: number) => z.preprocess(blankToNull, z.coerce.number().int().min(lo).max(hi).nullable());
const scale = int(1, 10);
const clock = z.preprocess(blankToNull, z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM").nullable());
const text = (max = 4000) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v ?? null), z.string().max(max).nullable());
const bool = z.preprocess((v) => (v === "" || v === undefined ? null : v === "true" ? true : v === "false" ? false : v), z.boolean().nullable());
const ypn = z.preprocess(blankToNull, z.enum(["yes", "partial", "no"]).nullable());
const tags = z.preprocess(
  (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v ?? []),
  z.array(z.string().max(60)).max(30),
);
const money = z.preprocess(blankToNull, z.coerce.number().min(0).max(1e9).nullable()); // dollars in the form; converted to cents server-side

export const isoDate = z.string().refine(isISODate, "Invalid date");

export const sleepInput = z.object({
  bedtime: clock, sleepOnset: clock, wakeTime: clock,
  quality: scale, morningEnergy: scale, recovery: scale, notes: text(),
});
export const activityInput = z.object({
  active: bool, activityType: text(80), durationMin: int(0, 1440),
  enjoyment: scale, energy: scale, discomfort: int(0, 10), recoveryNeeded: bool, regularMeals: ypn,
});
export const productivityInput = z.object({
  jobHours: num(0, 24), businessHours: num(0, 24), learningHours: num(0, 24),
  focusMin: int(0, 1440), screenMin: int(0, 1440), householdHours: num(0, 24),
  tasksCompleted: int(0, 500), tasksPlanned: int(0, 500), distractions: tags,
  prioritiesDone: ypn, usedTaskList: bool,
});
export const financeInput = z.object({
  employmentIncome: money, businessRevenue: money, businessExpenses: money,
  personalExpenses: money, savings: money, otherIn: money, otherOut: money,
  businessId: z.preprocess(blankToNull, z.coerce.number().int().nullable()),
});
export const wellbeingInput = z.object({
  mood: scale, stress: scale, motivation: scale, connection: scale, satisfaction: scale, enjoyment: scale,
  meaningfulInteraction: bool, relaxMin: int(0, 1440), stressors: tags, copingStrategies: tags,
  socialMin: int(0, 1440), conversations: int(0, 200), newExperience: bool, commComfort: scale,
});
export const habitInput = z.object({
  habitId: z.coerce.number().int(),
  status: z.enum(["done", "partial", "missed", "na"]).nullable(),
  value: num(-1e9, 1e9).optional().default(null),
  cravings: int(0, 10).optional().default(null),
  trigger: text(200).optional().default(null),
  note: text(500).optional().default(null),
});
export const reflectionInput = z.object({
  wentWell: text(), heldBack: text(), learned: text(), adjustment: text(),
});

export const checkinSchema = z.object({
  date: isoDate,
  sleep: sleepInput.partial().optional(),
  activity: activityInput.partial().optional(),
  productivity: productivityInput.partial().optional(),
  finance: financeInput.partial().optional(),
  wellbeing: wellbeingInput.partial().optional(),
  habits: z.array(habitInput).optional(),
  reflection: reflectionInput.partial().optional(),
  metrics: z.record(z.string(), z.preprocess(blankToNull, z.coerce.number().nullable())).optional(),
});
export type CheckinInput = z.infer<typeof checkinSchema>;

export const transactionSchema = z.object({
  id: z.coerce.number().int().optional(),
  date: isoDate,
  amount: z.coerce.number().positive("Amount must be greater than zero").max(1e9),
  type: z.enum(["income", "expense", "transfer", "refund", "savings"]),
  category: z.string().trim().min(1).max(60).default("uncategorized"),
  description: text(200),
  scope: z.enum(["personal", "business"]).default("personal"),
  businessId: z.preprocess(blankToNull, z.coerce.number().int().nullable()).default(null),
  accountId: z.preprocess(blankToNull, z.coerce.number().int().nullable()).default(null),
  notes: text(1000),
});

export const goalSchema = z.object({
  id: z.coerce.number().int().optional(),
  name: z.string().trim().min(1).max(120),
  description: text(2000),
  category: z.string().min(1).max(40),
  startDate: isoDate,
  deadline: z.preprocess(blankToNull, isoDate.nullable()),
  baseline: num(-1e12, 1e12),
  target: num(-1e12, 1e12),
  unit: text(20),
  measurement: z.enum(["manual", "savings_total", "account", "habit_done", "metric_sum"]).default("manual"),
  sourceRef: text(60),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  status: z.enum(["planned", "active", "paused", "completed", "archived", "revised"]).default("active"),
  parentId: z.preprocess(blankToNull, z.coerce.number().int().nullable()).default(null),
  notes: text(4000),
});

export const habitSchema = z.object({
  id: z.coerce.number().int().optional(),
  name: z.string().trim().min(1).max(80),
  description: text(500),
  category: z.string().min(1).max(40).default("habits"),
  measurement: z.enum(["boolean", "quantity", "duration", "frequency", "rating", "select"]).default("boolean"),
  unit: text(20),
  target: num(0, 1e6),
  options: tags,
  cessation: z.preprocess((v) => v === "on" || v === true || v === "true", z.boolean()),
  reminderTime: clock,
  frequency: z.enum(["daily", "weekdays", "times_per_week"]).default("daily"),
  weekdays: z.preprocess((v) => (Array.isArray(v) ? v.map(Number) : typeof v === "string" ? v.split(",").filter(Boolean).map(Number) : []), z.array(z.number().int().min(0).max(6))),
  timesPerWeek: int(1, 7),
});

export const metricSchema = z.object({
  id: z.coerce.number().int().optional(),
  name: z.string().trim().min(1).max(60),
  description: text(300),
  category: z.string().min(1).max(40),
  unit: text(20),
  inputType: z.enum(["number", "scale", "boolean", "duration"]),
  min: num(-1e9, 1e9),
  max: num(-1e9, 1e9),
  precision: z.coerce.number().int().min(0).max(4).default(0),
  direction: z.enum(["up", "down", "neutral"]).default("neutral"),
  target: num(-1e9, 1e9),
  aggregation: z.enum(["sum", "average", "median", "min", "max", "latest", "completion"]).default("average"),
  chart: z.enum(["line", "bar", "area"]).default("line"),
  inCheckin: z.preprocess((v) => v === "on" || v === true || v === "true", z.boolean()),
}).refine((m) => m.min == null || m.max == null || m.min < m.max, { message: "Minimum must be below maximum", path: ["max"] });
