# LIFE//OS

A local-first personal optimization and performance system. It runs on your own computer and stores everything in a local SQLite database. There are no accounts, no telemetry and no paid services.

> **Do not publish this application publicly** or expose its port to a network without explicit authorization. It is built for one local user and listens on `127.0.0.1` only.

## Requirements

- Node.js 20 or newer (LTS recommended). On Windows, install it from nodejs.org. Windows 10 and 11 are supported.
- The SQLite driver (`better-sqlite3`) ships prebuilt binaries for Windows, macOS and Linux. If npm has to compile it, install the "Desktop development with C++" workload from Visual Studio Build Tools.

## Install & run (Windows PowerShell, macOS or Linux)

```bash
cd lifeos
npm install
npm run build
npm start            # http://127.0.0.1:3777
```

For development with hot reload, run `npm run dev`.

The first visit opens onboarding. To explore first, choose **Explore the demonstration profile first** there, or later go to Settings → Data & backups. The demo is about 90 days of synthetic data in a **separate database file** and is never mixed with your records. A banner is shown on every screen while it is active.

## Where your data lives

| What | Default location |
| --- | --- |
| Personal database | `lifeos/data/lifeos.db` |
| Demo database | `lifeos/data/lifeos-demo.db` |
| Backups | `lifeos/data/backups/` |

To store data elsewhere, set `LIFEOS_DATA_DIR`:
- PowerShell: `$env:LIFEOS_DATA_DIR="D:\LifeOS"; npm start`
- bash: `LIFEOS_DATA_DIR=~/lifeos-data npm start`

Settings → Data & backups shows the exact paths in use. `data/` is git-ignored.

### Backups, export and deletion
- **Create backup** takes a consistent snapshot using SQLite's online backup API.
- **Download backup** can be encrypted with a password (AES-256-GCM, scrypt key derivation). There is no password recovery.
- **Restore** accepts a `.db` backup, an encrypted `.lifeos` file or a JSON export. Files are checked first (header, `PRAGMA integrity_check`, required tables). A safety copy of the current database is always saved before anything is replaced.
- **Export** gives full JSON or CSV tables (daily records, transactions, habits).
- **Delete records** (type `DELETE`) and **factory reset** (type `RESET`) both make a backup first.

## Privacy & security notes

- The optional password lock hashes your password with scrypt and gates the interface. **It does not encrypt the database file.** Anyone with access to the file can read it. Use encrypted backups, or OS-level disk encryption, if that matters to you.
- Optional AI interpretation is **disabled by default**. It can use a local Ollama server or an OpenAI-compatible endpoint. Before anything is sent, the app shows the exact payload and asks for consent. Journal text is excluded unless you turn it on. API keys stay on the local server and are never sent to the browser. AI output is labelled as interpretation and never changes records.
- Fonts and all assets are bundled locally. The app makes no external requests unless you configure AI.

## What's inside

18 modules: Command Center, interactive 3D Life Core (12 systems, history playback, 2D fallback), Health & Recovery, Physical Performance, Financial Intelligence, Business Operations, Productivity, Mental Wellbeing, Social, Habits, Longevity Factors (evidence map with sources), Goal Management, Benchmark Intelligence, Optimization Lab (scenarios plus personal experiments), System Diagnostics (rule-based, deduplicated) with a correlation engine, Historical Timeline with a reconstructed past-date view, the Nightly Check-In, and Settings. Weekly and monthly reports are printable.

Analytics principles:
- Skipped values are stored as `null` and are never treated as zero.
- Money is stored as integer cents.
- Correlations need at least 20 paired observations by default, and show n, ρ, r and a confidence interval. They never claim causation.
- Percentiles are shown only when a cited distribution exists.
- Projections are labelled and list their assumptions.
- There are no life-expectancy, "biological age" or appearance scores.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` / `npm start` | Run locally on 127.0.0.1:3777 |
| `npm run build` | Production build (includes lint and type check) |
| `npm run typecheck` | TypeScript only |
| `npm test` | Vitest suite (calculations, persistence, backup/restore, analytics) |
| `npm run db:generate` | Generate a new Drizzle migration after editing `src/db/schema.ts` |

Migrations in `drizzle/` run automatically when the database is opened.

## Stack

Next.js 15 (App Router, server actions), React 19, TypeScript, Tailwind CSS, Motion, Three.js with React Three Fiber and Drei, Recharts, Lucide, SQLite via better-sqlite3, Drizzle ORM, Zod and Vitest.
