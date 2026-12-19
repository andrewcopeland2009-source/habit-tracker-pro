import Dexie, { type Table } from 'dexie';
import type {
  Attachment, Book, Category, Entry, Goal, Investment, InvestmentEvent, Journal, ProfitEntry,
  RecurringTemplate, Setting, Task, TaskEvent, Tracker, Transaction, Workout,
} from './types';

export const SCHEMA_VERSION = 1;

class AscendDB extends Dexie {
  categories!: Table<Category, string>;
  trackers!: Table<Tracker, string>;
  entries!: Table<Entry, string>;
  tasks!: Table<Task, string>;
  taskEvents!: Table<TaskEvent, string>;
  goals!: Table<Goal, string>;
  profit!: Table<ProfitEntry, string>;
  transactions!: Table<Transaction, string>;
  recurring!: Table<RecurringTemplate, string>;
  investments!: Table<Investment, string>;
  investmentEvents!: Table<InvestmentEvent, string>;
  books!: Table<Book, string>;
  workouts!: Table<Workout, string>;
  journal!: Table<Journal, string>;
  attachments!: Table<Attachment, string>;
  settings!: Table<Setting, string>;

  constructor() {
    super('ascend');
    this.version(SCHEMA_VERSION).stores({
      categories: 'id, parentId, order',
      trackers: 'id, categoryId, system, order',
      entries: 'id, trackerId, date, [trackerId+date]',
      tasks: 'id, categoryId, parentId, dueDate',
      taskEvents: 'id, taskId, date, &[taskId+date]',
      goals: 'id, categoryId',
      profit: 'id, date, source',
      transactions: 'id, date, type, category, recurringId',
      recurring: 'id',
      investments: 'id',
      investmentEvents: 'id, investmentId, date, linkedTxId',
      books: 'id, status',
      workouts: 'id, date',
      journal: 'date',
      attachments: 'id',
      settings: 'key',
    });
  }
}

export const db = new AscendDB();

/** Every table that holds user data, in a stable order (used by backup, restore and erase). */
export const TABLES = [
  'categories', 'trackers', 'entries', 'tasks', 'taskEvents', 'goals', 'profit', 'transactions', 'recurring',
  'investments', 'investmentEvents', 'books', 'workouts', 'journal', 'attachments', 'settings',
] as const;
export type TableName = (typeof TABLES)[number];

/**
 * Adds a record created from a form. Each form generates its record id when it opens, so a
 * double tap or a resubmission collides on the primary key instead of creating a duplicate.
 * Returns false when the record already existed.
 */
export async function addOnce<T>(table: Table<T, string>, rec: T): Promise<boolean> {
  try {
    await table.add(rec);
    return true;
  } catch (e) {
    if (e instanceof Dexie.ConstraintError || (e as { name?: string })?.name === 'ConstraintError') return false;
    throw e;
  }
}
