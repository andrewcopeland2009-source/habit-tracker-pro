# Habit Tracker Pro

A pastel, spreadsheet-inspired habit planner built as an installable, offline-first Progressive Web App.

- **Today**: greeting, completion ring, daily habits with streaks, mood check-in, water and sleep, reflection preview, quick actions
- **Calendar**: monthly habit spreadsheet with a daily completion bar chart, sticky habit names, tap-to-toggle cells, per-habit statistics and a heatmap
- **Insights**: five progress rings, data-backed observations, statistics, daily, weekly, category, distribution, heatmap and streak charts, plus mood, sleep and water dashboards
- **Journal**: every daily reflection as a timeline, a calendar view, search, reflection stats and a favorites-enabled reminder collection
- **Goals**: weekly and monthly goals with progress, deadlines, categories and history
- **Daily reflection**: shown on the first open of each local calendar day (three gratitudes, two personal reminders, a final note), with drafts saved automatically and a temporary bypass

All data stays on your device: IndexedDB holds the records and localStorage holds preferences. There's no backend and no login.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm run icons      # regenerate icons/splash screens (needs Chromium; set CHROMIUM_PATH)
```

Stack: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide, `idb`, `vite-plugin-pwa` (Workbox).

## Deploy

The build is static. Set `BASE_PATH` to the URL path the app will be served from; it must start and end with `/`.

**GitHub Pages (included workflow):**

1. Push to `main`.
2. In the repo settings, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. `.github/workflows/deploy.yml` builds with `BASE_PATH=/<repo-name>/` and publishes to `https://<user>.github.io/<repo-name>/`.

**Netlify, Vercel, Cloudflare Pages or any root domain:** run `npm run build` (the default `BASE_PATH` is `/`) and publish `dist/`.

The service worker needs HTTPS, which all of these hosts provide. The app has a single route, so reloads always work.

## Install on iPhone

1. Open the deployed URL in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch it from the Home Screen. It runs full-screen with its own icon and splash screen, and it works offline after the first load.

## Notes and limitations

- **Back up your data.** Data is local to this browser or installed app. Clearing website data or deleting the Home Screen app can erase it. Go to Settings → Your data to export JSON (re-importable, validated on import) or CSV.
- **Reminders.** Without a push server, reminders fire only while the app is open or recently active. They use system notifications where permitted (on iOS 16.4+, this requires installing the app to the Home Screen) and fall back to in-app messages otherwise.
- **Demo data.** The demo lives in a separate IndexedDB database and never mixes with your records. A banner shows whenever it's active.
- **Dates.** All tracking uses local calendar days. Day arithmetic is done on calendar dates, so daylight-saving changes never break streaks.

---

# Calories

A private calorie and macro tracker in `calories/`. It has no accounts and no network calls, and all data stays on this device. It's built from the same toolchain as the habit tracker and ships as its own installable PWA at `<site>/calories/`. On GitHub Pages that's `https://<user>.github.io/<repo-name>/calories/`.

- **Today**: animated calorie ring (remaining / over), protein, carbs and fat bars, and Breakfast, Lunch, Dinner and Snacks cards. Tap an entry to change its portion, meal, nutrition, or delete it (with undo). The ••• menu on a meal can copy that meal from the previous day or save it as a custom meal.
- **Logging**: the + button picks the meal slot from the time of day. Search your saved foods and tap + to log one serving instantly, or tap the row to choose a portion. Foods with a weight serving ("100 g") take a weight. Type a number such as `450` to quick-add calories. Every food you log is remembered automatically and ranked by how often and how recently you use it. Star a food to pin it.
- **Library**: edit or delete saved foods, and build reusable custom meals.
- **Progress**: 7-day, 30-day and 12-week calorie charts against your target, days logged, on-target rate (within ±10%), streaks, a 20-week consistency heatmap, a calendar of previous days and a nutrition summary for any day.
- **Settings**: calorie and macro targets. Changes apply from today onward, so past days keep their targets. Export and import a JSON backup (validated before it replaces anything), and erase all data.

Data lives in `localStorage` (`kcal.data.v1`). It is written on every change, and the last good copy from the previous session is kept as a fallback. The app asks the browser for persistent storage. **Export a backup now and then**: clearing site data or deleting the Home Screen app erases it.

```bash
npm run dev:calories     # http://localhost:5174/calories/
npm run build:calories   # builds into dist/calories (npm run build builds both apps)
node scripts/generate-calorie-icons.mjs   # regenerate its icons
```

---

# ASCEND — Life in Numbers

A private, offline-first life logging and analytics PWA in `ascend/`, served at `<site>/ascend/` (on GitHub Pages: `https://<user>.github.io/<repo-name>/ascend/`). Built with React, TypeScript, Tailwind, Lucide, Recharts, Dexie (IndexedDB), dnd-kit and `vite-plugin-pwa`.

- **Today**: date navigation and calendar picker; daily completion score; money today (profit, income, expenses, invested) with monthly target; routine grouped into collapsible category sections; water, meals, workout, reading, skincare, tasks (overdue, today, anytime, upcoming), goals and reflection cards. Cards can be reordered, hidden and added (pin any tracker).
- **Quick log** (center + button): profit, expense, income, investment, water, meal, workout, reading, task, journal, or any tracker (searchable, filter by category, recently used first). Every form has a fixed record id so double taps can't create duplicates; most logs offer Undo.
- **Finances**: overview and recurring templates (never counted until confirmed), profit (manual or calculated mode, never summed; pre-tax/after-tax entries, two editable monthly targets, charts, heatmap, sources), income and expenses (search, filters, category breakdown, receipts, largest, trends), budgets, investments (contributions, withdrawals, returns, dated valuations, ROI only when data allows, planned $200 / 14 days funding, expense linking to avoid double counting).
- **Habits**: unlimited nested categories (drag or arrow reorder, rename, archive, delete-with-move, no circular nesting), category dashboards, tracker builder (yes/no, counter, quantity, duration, currency, rating, checklist; sum/latest/average/count; daily or weekly targets; schedules; reminders), tracker history with heatmaps and versioned definitions, tasks (one-time, recurring, subtasks, priorities, per-occurrence reschedule), goals (manual or linked to a tracker, profit, net cash flow or a book), workouts (PRs, progression) and reading library.
- **Analytics**: today, 7/30/90 days, this year, all time or custom; compare with the previous equal-length period; filter by category, tracker and business source; locally generated weekly/monthly summaries; consistency with explicit denominators.
- **Profile**: modules, units (oz/ml, lb/kg), week start, currency display, accent color, chart style, targets, finance categories, reminders, JSON backup/restore (validated, merge or replace, includes photos), CSV exports, erase.

Data rules: money is stored as integer cents; water in millilitres; dates are local calendar days with timestamps stored separately; "no entry", "recorded zero" and "excused" are distinct; past days with nothing recorded have no score rather than 0%; tracker targets, units and schedules are versioned so history keeps the definition it was recorded under.

```bash
npm run dev:ascend      # http://localhost:5175/ascend/
npm run build:ascend    # builds into dist/ascend (npm run build builds all three apps)
node scripts/generate-ascend-icons.mjs
```

**Install on iPhone:** deploy (see *Deploy* above), open `<site>/ascend/` in Safari → Share → Add to Home Screen. It runs full-screen and works offline after the first load. Reminders only fire while the app is open or recently used (no push server); system notifications need iOS 16.4+ and the Home Screen install. Data lives only on that device — export a backup from Profile → Backup & data regularly. There is no cloud sync and no app-level encryption.
