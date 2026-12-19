CREATE TABLE `account_balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`date` text NOT NULL,
	`balance_cents` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `financial_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `acctbal_uq` ON `account_balances` (`account_id`,`date`);--> statement-breakpoint
CREATE TABLE `activity_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`active` integer,
	`activity_type` text,
	`duration_min` integer,
	`enjoyment` integer,
	`energy` integer,
	`discomfort` integer,
	`recovery_needed` integer,
	`regular_meals` text,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activity_entry_uq` ON `activity_records` (`entry_id`);--> statement-breakpoint
CREATE TABLE `benchmark_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`organization` text NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`publication_date` text,
	`dataset_year` text,
	`verification` text DEFAULT 'transcribed' NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `benchmarks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer,
	`kind` text NOT NULL,
	`category` text NOT NULL,
	`metric_key` text NOT NULL,
	`label` text NOT NULL,
	`definition` text NOT NULL,
	`unit` text NOT NULL,
	`demographic` text,
	`age_ranges` text,
	`region` text,
	`sample_info` text,
	`range_min` real,
	`range_max` real,
	`median` real,
	`distribution` text,
	`limitations` text,
	FOREIGN KEY (`source_id`) REFERENCES `benchmark_sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category` text NOT NULL,
	`monthly_limit_cents` integer NOT NULL,
	`discretionary` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budget_cat_uq` ON `budgets` (`category`);--> statement-breakpoint
CREATE TABLE `business_daily_stats` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`business_id` integer NOT NULL,
	`date` text NOT NULL,
	`orders` integer,
	`visitors` integer,
	`new_customers` integer,
	`attributed_ad_revenue_cents` integer,
	`hours` real,
	`custom` text,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bizstat_uq` ON `business_daily_stats` (`business_id`,`date`);--> statement-breakpoint
CREATE TABLE `business_milestones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`business_id` integer NOT NULL,
	`title` text NOT NULL,
	`due_date` text,
	`completed_at` text,
	`hours_spent` real,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `businesses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`start_date` text,
	`business_type` text,
	`status` text DEFAULT 'active' NOT NULL,
	`operating_budget_cents` integer,
	`goals` text,
	`notes` text,
	`custom_metrics` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `checkin_drafts` (
	`date` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `custom_metrics` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text NOT NULL,
	`unit` text,
	`input_type` text DEFAULT 'number' NOT NULL,
	`min` real,
	`max` real,
	`precision` integer DEFAULT 0 NOT NULL,
	`direction` text DEFAULT 'neutral' NOT NULL,
	`target` real,
	`aggregation` text DEFAULT 'average' NOT NULL,
	`chart` text DEFAULT 'line' NOT NULL,
	`in_checkin` integer DEFAULT true NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cm_key_uq` ON `custom_metrics` (`key`);--> statement-breakpoint
CREATE TABLE `daily_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`completed_steps` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_entries_date_uq` ON `daily_entries` (`date`);--> statement-breakpoint
CREATE TABLE `diagnostics` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`fingerprint` text NOT NULL,
	`system` text NOT NULL,
	`title` text NOT NULL,
	`severity` text NOT NULL,
	`observation` text NOT NULL,
	`metrics` text NOT NULL,
	`comparison` text,
	`confidence` text NOT NULL,
	`uncertainty` text,
	`action` text NOT NULL,
	`link` text,
	`state` text DEFAULT 'open' NOT NULL,
	`snoozed_until` text,
	`first_seen` text NOT NULL,
	`last_seen` text NOT NULL,
	`occurrences` integer DEFAULT 1 NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `diag_fp_uq` ON `diagnostics` (`fingerprint`);--> statement-breakpoint
CREATE TABLE `exercise_library` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`category` text,
	`unit` text DEFAULT 'kg' NOT NULL,
	`archived` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exlib_name_uq` ON `exercise_library` (`name`);--> statement-breakpoint
CREATE TABLE `exercise_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`title` text,
	`duration_min` integer,
	`exertion` integer,
	`recovery_feedback` text,
	`notes` text,
	`milestone` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `exsess_date_idx` ON `exercise_sessions` (`date`);--> statement-breakpoint
CREATE TABLE `exercise_sets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`exercise_id` integer NOT NULL,
	`set_index` integer NOT NULL,
	`reps` integer,
	`resistance` real,
	`duration_sec` integer,
	`rest_sec` integer,
	FOREIGN KEY (`session_id`) REFERENCES `exercise_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercise_library`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `exset_session_idx` ON `exercise_sets` (`session_id`);--> statement-breakpoint
CREATE TABLE `experiments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`hypothesis` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`baseline_days` integer DEFAULT 14 NOT NULL,
	`variables` text NOT NULL,
	`target_behavior` text NOT NULL,
	`notes` text,
	`results` text,
	`limitations` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `financial_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`type` text NOT NULL,
	`scope` text DEFAULT 'personal' NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `goal_milestones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`goal_id` integer NOT NULL,
	`title` text NOT NULL,
	`due_date` text,
	`completed_at` text,
	`is_next_action` integer DEFAULT false NOT NULL,
	`depends_on` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `goal_progress` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`goal_id` integer NOT NULL,
	`date` text NOT NULL,
	`value` real NOT NULL,
	`note` text,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `goal_prog_idx` ON `goal_progress` (`goal_id`,`date`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text NOT NULL,
	`start_date` text NOT NULL,
	`deadline` text,
	`baseline` real,
	`target` real,
	`unit` text,
	`measurement` text DEFAULT 'manual' NOT NULL,
	`source_ref` text,
	`priority` text DEFAULT 'medium' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`parent_id` integer,
	`related_metrics` text,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `habit_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`habit_id` integer NOT NULL,
	`date` text NOT NULL,
	`status` text NOT NULL,
	`value` real,
	`cravings` integer,
	`trigger_note` text,
	`note` text,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `habit_rec_uq` ON `habit_records` (`habit_id`,`date`);--> statement-breakpoint
CREATE INDEX `habit_rec_date_idx` ON `habit_records` (`date`);--> statement-breakpoint
CREATE TABLE `habit_schedules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`habit_id` integer NOT NULL,
	`frequency` text DEFAULT 'daily' NOT NULL,
	`weekdays` text,
	`times_per_week` integer,
	`effective_from` text NOT NULL,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `habit_sched_idx` ON `habit_schedules` (`habit_id`);--> statement-breakpoint
CREATE TABLE `habits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text DEFAULT 'habits' NOT NULL,
	`measurement` text DEFAULT 'boolean' NOT NULL,
	`unit` text,
	`target` real,
	`options` text,
	`cessation` integer DEFAULT false NOT NULL,
	`reminder_time` text,
	`archived` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `historical_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`detail` text,
	`link` text,
	`auto` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_date_idx` ON `historical_events` (`date`);--> statement-breakpoint
CREATE TABLE `journal_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer,
	`date` text NOT NULL,
	`went_well` text,
	`held_back` text,
	`learned` text,
	`adjustment` text,
	`free_text` text,
	`significant_event` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `journal_date_idx` ON `journal_entries` (`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `journal_entry_uq` ON `journal_entries` (`entry_id`);--> statement-breakpoint
CREATE TABLE `metric_observations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`metric_id` integer NOT NULL,
	`date` text NOT NULL,
	`value` real NOT NULL,
	FOREIGN KEY (`metric_id`) REFERENCES `custom_metrics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mobs_uq` ON `metric_observations` (`metric_id`,`date`);--> statement-breakpoint
CREATE TABLE `productivity_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`job_hours` real,
	`business_hours` real,
	`learning_hours` real,
	`focus_min` integer,
	`screen_min` integer,
	`household_hours` real,
	`tasks_completed` integer,
	`tasks_planned` integer,
	`distractions` text,
	`priorities_done` text,
	`used_task_list` integer,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prod_entry_uq` ON `productivity_records` (`entry_id`);--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text,
	`age_range` text,
	`time_zone` text DEFAULT 'UTC' NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`onboarded` integer DEFAULT false NOT NULL,
	`priorities` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `recurring_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`cadence` text NOT NULL,
	`next_due` text NOT NULL,
	`category` text DEFAULT 'bills' NOT NULL,
	`scope` text DEFAULT 'personal' NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `report_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scenarios` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`params` text NOT NULL,
	`baseline` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sleep_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`bedtime` text,
	`sleep_onset` text,
	`wake_time` text,
	`duration_min` integer,
	`quality` integer,
	`morning_energy` integer,
	`recovery` integer,
	`notes` text,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sleep_entry_uq` ON `sleep_records` (`entry_id`);--> statement-breakpoint
CREATE TABLE `social_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`social_min` integer,
	`conversations` integer,
	`new_experience` integer,
	`comm_comfort` integer,
	`activities` text,
	`notes` text,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_entry_uq` ON `social_records` (`entry_id`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`type` text NOT NULL,
	`category` text DEFAULT 'uncategorized' NOT NULL,
	`description` text,
	`scope` text DEFAULT 'personal' NOT NULL,
	`business_id` integer,
	`account_id` integer,
	`notes` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`entry_id` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`account_id`) REFERENCES `financial_accounts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tx_date_idx` ON `transactions` (`date`);--> statement-breakpoint
CREATE INDEX `tx_business_idx` ON `transactions` (`business_id`);--> statement-breakpoint
CREATE INDEX `tx_entry_idx` ON `transactions` (`entry_id`);--> statement-breakpoint
CREATE TABLE `wellbeing_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_id` integer NOT NULL,
	`mood` integer,
	`stress` integer,
	`motivation` integer,
	`connection` integer,
	`satisfaction` integer,
	`enjoyment` integer,
	`meaningful_interaction` integer,
	`relax_min` integer,
	`stressors` text,
	`coping_strategies` text,
	FOREIGN KEY (`entry_id`) REFERENCES `daily_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wb_entry_uq` ON `wellbeing_records` (`entry_id`);