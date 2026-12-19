/** Domain types shared by server queries, analytics and UI. */
import type { ISODate } from "./dates";

export type Mode = "personal" | "demo";
export type YesPartialNo = "yes" | "partial" | "no";

export interface SleepData {
  bedtime: string | null;
  sleepOnset: string | null;
  wakeTime: string | null;
  durationMin: number | null;
  quality: number | null;
  morningEnergy: number | null;
  recovery: number | null;
  notes: string | null;
}
export interface ActivityData {
  active: boolean | null;
  activityType: string | null;
  durationMin: number | null;
  enjoyment: number | null;
  energy: number | null;
  discomfort: number | null;
  recoveryNeeded: boolean | null;
  regularMeals: YesPartialNo | null;
}
export interface ProductivityData {
  jobHours: number | null;
  businessHours: number | null;
  learningHours: number | null;
  focusMin: number | null;
  screenMin: number | null;
  householdHours: number | null;
  tasksCompleted: number | null;
  tasksPlanned: number | null;
  distractions: string[];
  prioritiesDone: YesPartialNo | null;
  usedTaskList: boolean | null;
}
export interface WellbeingData {
  mood: number | null;
  stress: number | null;
  motivation: number | null;
  connection: number | null;
  satisfaction: number | null;
  enjoyment: number | null;
  meaningfulInteraction: boolean | null;
  relaxMin: number | null;
  stressors: string[];
  copingStrategies: string[];
}
export interface SocialData {
  socialMin: number | null;
  conversations: number | null;
  newExperience: boolean | null;
  commComfort: number | null;
  activities: string[];
  notes: string | null;
}
export interface JournalData {
  wentWell: string | null;
  heldBack: string | null;
  learned: string | null;
  adjustment: string | null;
  freeText: string | null;
  significantEvent: string | null;
}

/** One calendar day of check-in data. Sections are null when that step was not recorded. */
export interface DayRecord {
  date: ISODate;
  entryId: number;
  updatedAt: string;
  sleep: SleepData | null;
  activity: ActivityData | null;
  productivity: ProductivityData | null;
  wellbeing: WellbeingData | null;
  social: SocialData | null;
  journal: JournalData | null;
}

export type TxType = "income" | "expense" | "transfer" | "refund" | "savings";
export interface Tx {
  id: number;
  date: ISODate;
  amountCents: number;
  type: TxType;
  category: string;
  description: string | null;
  scope: "personal" | "business";
  businessId: number | null;
  accountId: number | null;
  notes: string | null;
  source: string;
  entryId: number | null;
}

export type HabitStatus = "done" | "partial" | "missed" | "na";
export interface Habit {
  id: number;
  name: string;
  description: string | null;
  category: string;
  measurement: "boolean" | "quantity" | "duration" | "frequency" | "rating" | "select";
  unit: string | null;
  target: number | null;
  options: string[];
  cessation: boolean;
  reminderTime: string | null;
  archived: boolean;
  sortOrder: number;
  createdAt: string;
  schedule: HabitSchedule;
}
export interface HabitSchedule {
  frequency: "daily" | "weekdays" | "times_per_week";
  weekdays: number[];
  timesPerWeek: number | null;
  effectiveFrom: ISODate;
}
export interface HabitRecord {
  habitId: number;
  date: ISODate;
  status: HabitStatus;
  value: number | null;
  cravings: number | null;
  trigger: string | null;
  note: string | null;
}
