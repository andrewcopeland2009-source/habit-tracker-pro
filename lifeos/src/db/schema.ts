/**
 * LIFE//OS relational schema.
 *
 * Conventions
 * - Daily records use a local calendar date string `YYYY-MM-DD` (in the user's configured time zone).
 * - Timestamps are ISO-8601 UTC strings.
 * - Money is stored as integer cents. Never floats.
 * - Nullable columns mean "not recorded". Null is never treated as zero.
 * - Derived analytics are computed at read time from raw input (see src/analytics); nothing derived
 *   is persisted except diagnostics state and explicit report snapshots.
 */
import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
const id = () => integer("id").primaryKey({ autoIncrement: true });
const createdAt = () => text("created_at").notNull().default(now);
const updatedAt = () => text("updated_at").notNull().default(now);

/* ───────────────────────── profile & settings ───────────────────────── */

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(), // always 1
  name: text("name"),
  ageRange: text("age_range"), // e.g. "13-17", "18-25" ... or null
  timeZone: text("time_zone").notNull().default("UTC"),
  currency: text("currency").notNull().default("USD"),
  onboarded: integer("onboarded", { mode: "boolean" }).notNull().default(false),
  priorities: text("priorities"), // JSON string[]
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(), // JSON
  updatedAt: updatedAt(),
});

/* ───────────────────────── daily check-in ───────────────────────── */

export const dailyEntries = sqliteTable(
  "daily_entries",
  {
    id: id(),
    date: text("date").notNull(),
    completedSteps: text("completed_steps"), // JSON string[]
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("daily_entries_date_uq").on(t.date)],
);

export const checkinDrafts = sqliteTable("checkin_drafts", {
  date: text("date").primaryKey(),
  payload: text("payload").notNull(),
  updatedAt: updatedAt(),
});

export const sleepRecords = sqliteTable(
  "sleep_records",
  {
    id: id(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dailyEntries.id, { onDelete: "cascade" }),
    bedtime: text("bedtime"), // HH:MM local
    sleepOnset: text("sleep_onset"),
    wakeTime: text("wake_time"),
    durationMin: integer("duration_min"), // derived on write from times; null if insufficient
    quality: integer("quality"), // 1-10
    morningEnergy: integer("morning_energy"),
    recovery: integer("recovery"),
    notes: text("notes"),
  },
  (t) => [uniqueIndex("sleep_entry_uq").on(t.entryId)],
);

export const activityRecords = sqliteTable(
  "activity_records",
  {
    id: id(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dailyEntries.id, { onDelete: "cascade" }),
    active: integer("active", { mode: "boolean" }),
    activityType: text("activity_type"),
    durationMin: integer("duration_min"),
    enjoyment: integer("enjoyment"),
    energy: integer("energy"),
    discomfort: integer("discomfort"),
    recoveryNeeded: integer("recovery_needed", { mode: "boolean" }),
    regularMeals: text("regular_meals"), // yes | partial | no
  },
  (t) => [uniqueIndex("activity_entry_uq").on(t.entryId)],
);

export const productivityRecords = sqliteTable(
  "productivity_records",
  {
    id: id(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dailyEntries.id, { onDelete: "cascade" }),
    jobHours: real("job_hours"),
    businessHours: real("business_hours"),
    learningHours: real("learning_hours"),
    focusMin: integer("focus_min"),
    screenMin: integer("screen_min"), // recreational
    householdHours: real("household_hours"),
    tasksCompleted: integer("tasks_completed"),
    tasksPlanned: integer("tasks_planned"),
    distractions: text("distractions"), // JSON string[]
    prioritiesDone: text("priorities_done"), // yes | partial | no
    usedTaskList: integer("used_task_list", { mode: "boolean" }),
  },
  (t) => [uniqueIndex("prod_entry_uq").on(t.entryId)],
);

export const wellbeingRecords = sqliteTable(
  "wellbeing_records",
  {
    id: id(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dailyEntries.id, { onDelete: "cascade" }),
    mood: integer("mood"),
    stress: integer("stress"),
    motivation: integer("motivation"),
    connection: integer("connection"),
    satisfaction: integer("satisfaction"),
    enjoyment: integer("enjoyment"),
    meaningfulInteraction: integer("meaningful_interaction", { mode: "boolean" }),
    relaxMin: integer("relax_min"),
    stressors: text("stressors"), // JSON string[]
    copingStrategies: text("coping_strategies"), // JSON string[]
  },
  (t) => [uniqueIndex("wb_entry_uq").on(t.entryId)],
);

export const socialRecords = sqliteTable(
  "social_records",
  {
    id: id(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => dailyEntries.id, { onDelete: "cascade" }),
    socialMin: integer("social_min"),
    conversations: integer("conversations"),
    newExperience: integer("new_experience", { mode: "boolean" }),
    commComfort: integer("comm_comfort"), // 1-10 self-reported
    activities: text("activities"), // JSON string[]
    notes: text("notes"),
  },
  (t) => [uniqueIndex("social_entry_uq").on(t.entryId)],
);

export const journalEntries = sqliteTable(
  "journal_entries",
  {
    id: id(),
    entryId: integer("entry_id").references(() => dailyEntries.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    wentWell: text("went_well"),
    heldBack: text("held_back"),
    learned: text("learned"),
    adjustment: text("adjustment"),
    freeText: text("free_text"),
    significantEvent: text("significant_event"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("journal_date_idx").on(t.date), uniqueIndex("journal_entry_uq").on(t.entryId)],
);

/* ───────────────────────── physical performance ───────────────────────── */

export const exerciseLibrary = sqliteTable(
  "exercise_library",
  {
    id: id(),
    name: text("name").notNull(),
    category: text("category"), // strength | cardio | mobility | sport | other
    unit: text("unit").notNull().default("kg"), // resistance unit
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("exlib_name_uq").on(t.name)],
);

export const exerciseSessions = sqliteTable(
  "exercise_sessions",
  {
    id: id(),
    date: text("date").notNull(),
    title: text("title"),
    durationMin: integer("duration_min"),
    exertion: integer("exertion"), // RPE 1-10
    recoveryFeedback: text("recovery_feedback"),
    notes: text("notes"),
    milestone: text("milestone"),
    createdAt: createdAt(),
  },
  (t) => [index("exsess_date_idx").on(t.date)],
);

export const exerciseSets = sqliteTable(
  "exercise_sets",
  {
    id: id(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => exerciseSessions.id, { onDelete: "cascade" }),
    exerciseId: integer("exercise_id")
      .notNull()
      .references(() => exerciseLibrary.id),
    setIndex: integer("set_index").notNull(),
    reps: integer("reps"),
    resistance: real("resistance"),
    durationSec: integer("duration_sec"),
    restSec: integer("rest_sec"),
  },
  (t) => [index("exset_session_idx").on(t.sessionId)],
);

/* ───────────────────────── finance ───────────────────────── */

export const financialAccounts = sqliteTable("financial_accounts", {
  id: id(),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // asset | liability
  type: text("type").notNull(), // cash | checking | savings | investment | credit | loan | other
  scope: text("scope").notNull().default("personal"),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const accountBalances = sqliteTable(
  "account_balances",
  {
    id: id(),
    accountId: integer("account_id")
      .notNull()
      .references(() => financialAccounts.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    balanceCents: integer("balance_cents").notNull(),
  },
  (t) => [uniqueIndex("acctbal_uq").on(t.accountId, t.date)],
);

export const businesses = sqliteTable("businesses", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  startDate: text("start_date"),
  businessType: text("business_type"),
  status: text("status").notNull().default("active"), // idea | active | paused | closed
  operatingBudgetCents: integer("operating_budget_cents"),
  goals: text("goals"),
  notes: text("notes"),
  customMetrics: text("custom_metrics"), // JSON {key,label,unit}[]
  createdAt: createdAt(),
});

export const transactions = sqliteTable(
  "transactions",
  {
    id: id(),
    date: text("date").notNull(),
    amountCents: integer("amount_cents").notNull(), // always positive; direction from type
    type: text("type").notNull(), // income | expense | transfer | refund | savings
    category: text("category").notNull().default("uncategorized"),
    description: text("description"),
    scope: text("scope").notNull().default("personal"), // personal | business
    businessId: integer("business_id").references(() => businesses.id, { onDelete: "set null" }),
    accountId: integer("account_id").references(() => financialAccounts.id, { onDelete: "set null" }),
    notes: text("notes"),
    source: text("source").notNull().default("manual"), // manual | checkin | import
    entryId: integer("entry_id").references(() => dailyEntries.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("tx_date_idx").on(t.date),
    index("tx_business_idx").on(t.businessId),
    index("tx_entry_idx").on(t.entryId),
  ],
);

export const budgets = sqliteTable(
  "budgets",
  {
    id: id(),
    category: text("category").notNull(),
    monthlyLimitCents: integer("monthly_limit_cents").notNull(),
    discretionary: integer("discretionary", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [uniqueIndex("budget_cat_uq").on(t.category)],
);

export const recurringItems = sqliteTable("recurring_items", {
  id: id(),
  name: text("name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  cadence: text("cadence").notNull(), // weekly | monthly | yearly
  nextDue: text("next_due").notNull(),
  category: text("category").notNull().default("bills"),
  scope: text("scope").notNull().default("personal"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const businessDailyStats = sqliteTable(
  "business_daily_stats",
  {
    id: id(),
    businessId: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    orders: integer("orders"),
    visitors: integer("visitors"),
    newCustomers: integer("new_customers"),
    attributedAdRevenueCents: integer("attributed_ad_revenue_cents"),
    hours: real("hours"),
    custom: text("custom"), // JSON record<key, number>
  },
  (t) => [uniqueIndex("bizstat_uq").on(t.businessId, t.date)],
);

export const businessMilestones = sqliteTable("business_milestones", {
  id: id(),
  businessId: integer("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  dueDate: text("due_date"),
  completedAt: text("completed_at"),
  hoursSpent: real("hours_spent"),
});

/* ───────────────────────── habits ───────────────────────── */

export const habits = sqliteTable("habits", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category").notNull().default("habits"),
  measurement: text("measurement").notNull().default("boolean"), // boolean | quantity | duration | frequency | rating | select
  unit: text("unit"),
  target: real("target"),
  options: text("options"), // JSON string[] for select
  cessation: integer("cessation", { mode: "boolean" }).notNull().default(false),
  reminderTime: text("reminder_time"),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const habitSchedules = sqliteTable(
  "habit_schedules",
  {
    id: id(),
    habitId: integer("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    frequency: text("frequency").notNull().default("daily"), // daily | weekdays | times_per_week
    weekdays: text("weekdays"), // JSON number[] 0=Sun
    timesPerWeek: integer("times_per_week"),
    effectiveFrom: text("effective_from").notNull(),
  },
  (t) => [index("habit_sched_idx").on(t.habitId)],
);

export const habitRecords = sqliteTable(
  "habit_records",
  {
    id: id(),
    habitId: integer("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    status: text("status").notNull(), // done | partial | missed | na
    value: real("value"),
    cravings: integer("cravings"), // cessation: 0-10
    trigger: text("trigger_note"),
    note: text("note"),
  },
  (t) => [uniqueIndex("habit_rec_uq").on(t.habitId, t.date), index("habit_rec_date_idx").on(t.date)],
);

/* ───────────────────────── goals ───────────────────────── */

export const goals = sqliteTable("goals", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category").notNull(),
  startDate: text("start_date").notNull(),
  deadline: text("deadline"),
  baseline: real("baseline"),
  target: real("target"),
  unit: text("unit"),
  measurement: text("measurement").notNull().default("manual"), // manual | savings_total | account | habit_done | metric_sum
  sourceRef: text("source_ref"), // e.g. account id, habit id, metric key
  priority: text("priority").notNull().default("medium"),
  status: text("status").notNull().default("active"), // planned | active | paused | completed | archived | revised
  parentId: integer("parent_id"),
  relatedMetrics: text("related_metrics"), // JSON string[]
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const goalMilestones = sqliteTable("goal_milestones", {
  id: id(),
  goalId: integer("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  dueDate: text("due_date"),
  completedAt: text("completed_at"),
  isNextAction: integer("is_next_action", { mode: "boolean" }).notNull().default(false),
  dependsOn: integer("depends_on"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const goalProgress = sqliteTable(
  "goal_progress",
  {
    id: id(),
    goalId: integer("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    value: real("value").notNull(),
    note: text("note"),
  },
  (t) => [index("goal_prog_idx").on(t.goalId, t.date)],
);

/* ───────────────────────── custom metrics ───────────────────────── */

export const customMetrics = sqliteTable(
  "custom_metrics",
  {
    id: id(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    category: text("category").notNull(),
    unit: text("unit"),
    inputType: text("input_type").notNull().default("number"), // number | scale | boolean | duration
    min: real("min"),
    max: real("max"),
    precision: integer("precision").notNull().default(0),
    direction: text("direction").notNull().default("neutral"), // up | down | neutral
    target: real("target"),
    aggregation: text("aggregation").notNull().default("average"),
    chart: text("chart").notNull().default("line"),
    inCheckin: integer("in_checkin", { mode: "boolean" }).notNull().default(true),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("cm_key_uq").on(t.key)],
);

export const metricObservations = sqliteTable(
  "metric_observations",
  {
    id: id(),
    metricId: integer("metric_id")
      .notNull()
      .references(() => customMetrics.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    value: real("value").notNull(),
  },
  (t) => [uniqueIndex("mobs_uq").on(t.metricId, t.date)],
);

/* ───────────────────────── benchmarks ───────────────────────── */

export const benchmarkSources = sqliteTable("benchmark_sources", {
  id: id(),
  organization: text("organization").notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  publicationDate: text("publication_date"),
  datasetYear: text("dataset_year"),
  verification: text("verification").notNull().default("transcribed"), // transcribed | user_imported | verified
  notes: text("notes"),
});

export const benchmarks = sqliteTable("benchmarks", {
  id: id(),
  sourceId: integer("source_id").references(() => benchmarkSources.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // recommendation | population | custom
  category: text("category").notNull(),
  metricKey: text("metric_key").notNull(), // e.g. sleep.duration_h
  label: text("label").notNull(),
  definition: text("definition").notNull(),
  unit: text("unit").notNull(),
  demographic: text("demographic"),
  ageRanges: text("age_ranges"), // JSON string[] matching profile.ageRange
  region: text("region"),
  sampleInfo: text("sample_info"),
  rangeMin: real("range_min"),
  rangeMax: real("range_max"),
  median: real("median"),
  distribution: text("distribution"), // JSON {p: number, value: number}[] — percentiles only if present
  limitations: text("limitations"),
});

/* ───────────────────────── diagnostics, experiments, scenarios ───────────────────────── */

export const diagnostics = sqliteTable(
  "diagnostics",
  {
    id: id(),
    code: text("code").notNull(), // e.g. REC-002
    fingerprint: text("fingerprint").notNull(),
    system: text("system").notNull(),
    title: text("title").notNull(),
    severity: text("severity").notNull(), // info | opportunity | attention | important
    observation: text("observation").notNull(),
    metrics: text("metrics").notNull(), // JSON {label,value}[]
    comparison: text("comparison"),
    confidence: text("confidence").notNull(), // low | moderate | high
    uncertainty: text("uncertainty"),
    action: text("action").notNull(),
    link: text("link"),
    state: text("state").notNull().default("open"), // open | acknowledged | dismissed | snoozed | resolved
    snoozedUntil: text("snoozed_until"),
    firstSeen: text("first_seen").notNull(),
    lastSeen: text("last_seen").notNull(),
    occurrences: integer("occurrences").notNull().default(1),
    active: integer("active", { mode: "boolean" }).notNull().default(true), // condition still detected
  },
  (t) => [uniqueIndex("diag_fp_uq").on(t.fingerprint)],
);

export const experiments = sqliteTable("experiments", {
  id: id(),
  name: text("name").notNull(),
  hypothesis: text("hypothesis").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  baselineDays: integer("baseline_days").notNull().default(14),
  variables: text("variables").notNull(), // JSON string[] of variable keys
  targetBehavior: text("target_behavior").notNull(),
  notes: text("notes"),
  results: text("results"),
  limitations: text("limitations"),
  status: text("status").notNull().default("active"), // planned | active | completed | abandoned
  createdAt: createdAt(),
});

export const scenarios = sqliteTable("scenarios", {
  id: id(),
  name: text("name").notNull(),
  params: text("params").notNull(), // JSON
  baseline: text("baseline").notNull(), // JSON snapshot of baseline at save time
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ───────────────────────── history & reports ───────────────────────── */

export const historicalEvents = sqliteTable(
  "historical_events",
  {
    id: id(),
    date: text("date").notNull(),
    category: text("category").notNull(), // checkin | goal | finance | business | habit | milestone | target | pattern | custom | experiment
    title: text("title").notNull(),
    detail: text("detail"),
    link: text("link"),
    auto: integer("auto", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("events_date_idx").on(t.date)],
);

export const reportSnapshots = sqliteTable("report_snapshots", {
  id: id(),
  kind: text("kind").notNull(), // weekly | monthly
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  payload: text("payload").notNull(),
  createdAt: createdAt(),
});
