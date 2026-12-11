# REPX

An installable, offline-first gym tracker (PWA). It starts completely empty: there are no seeded exercises, workouts or statistics. Everything shown comes from what you log, and it is stored only in this browser's LocalStorage.

## Run

```bash
npm install
npm run dev        # development server (service worker disabled)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally, with the service worker active
```

To try it on a phone on the same Wi-Fi, run `npm run build && npm run preview` and open the printed network URL. Installing and offline mode need **HTTPS** (or `localhost`), so for real installs deploy `dist/` to any static host such as Netlify, Vercel, Cloudflare Pages or GitHub Pages.

**Deep links:** configure the host to serve `index.html` for unknown paths (e.g. `/history`). After the first visit, the service worker handles this itself.

### Cloudflare

- **Pages** (Workers & Pages → Create → Pages → Connect to Git): build command `npm run build`, output directory `dist`. No `404.html` is shipped, so Pages serves `index.html` for app routes automatically; `public/_headers` sets caching.
- **Workers** (Workers & Pages → Create → Import a repository): build command `npm run build`, deploy command `npx wrangler deploy`. `wrangler.jsonc` serves `dist/` with single-page-app routing.
- Node 22 is pinned in `.node-version`.

## Install

- **Android / desktop Chrome or Edge:** an **Install App** card appears on Home (and in Settings) when the browser offers installation.
- **iPhone / iPad:** Home and Settings show a 4-step guide: open in Safari → Share → Add to Home Screen → Add.
- Install prompts are hidden when the app is already running installed (standalone).

## Features

- **Workouts:** log sets with large weight/rep controls, rest timer, and a comparison with your last session.
- **Templates:** save a routine (Workout tab → Templates, or History → a workout → Save as template) and start it in one tap from Home → Quick start. Sets show as "Set 2 of 4" and the last weights are pre-filled.
- **Personal records:** beating your best weight or estimated 1RM for an exercise triggers a celebration (sound + vibration) and marks the set with a PR badge in the workout and in History. Only exercises with earlier history count.
- **Training calendar:** Home shows a month calendar of training days plus a weekly streak (weeks run Monday–Sunday). Tap a highlighted day to open that workout.
- **Weekly goal:** pick the weekdays you plan to train (Home → Set a weekly goal, or Settings → Weekly goal). The streak card shows progress (e.g. 1/3), this week's planned, trained and missed days, and a goal streak. Training on an unplanned day still counts.
- **Share card:** finishing a workout shows a 1080×1350 summary image (stats, exercises, best sets, PRs, streak). Share it to WhatsApp or Instagram, or save the image. Any past workout can be shared from History.
- **Achievements:** 37 badges (bronze/silver/gold) for consistency, strength milestones (e.g. 100 kg bench), session and lifetime volume, PRs and habits. They're calculated from your saved data (nothing extra is stored), so badges from older workouts unlock with their real dates. New badges appear in the finish sheet and on the share card; the full trophy shelf is under Progress → Awards.
- **Monthly recap:** during the first week of a month, Home offers last month's recap (workouts, training days, volume, PRs, most-trained exercise, heaviest set, badges, change vs the previous month) as a shareable image. Any month can be opened from the calendar.
- **Supplements:** add what you take (quick picks for creatine, whey, vitamins, omega-3, …) with an optional dose, times per day, timing and "only on training days". Tick doses off on Home or on the Supplements screen, fill in earlier days, and see a 7-day strip, 30-day adherence and a daily streak. Pausing a supplement hides it from the checklist but keeps its history.
- **Body measurements** (Progress → Body): weight (kg) plus chest, arms, upper belly, belly, lower belly (waist) and quads in **inches**, for any date you choose. One entry per date; tap an entry to edit it.
- **Exercise library:** 880 exercises with step-by-step instructions and a looping start/end-position animation, from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain). Search it from Home → Exercise library or while adding an exercise to a workout. It is a reference catalogue only: nothing is added to "My exercises" or your stats until you use it.

## Data

| Key | Contents |
| --- | --- |
| `gym-tracker:v1:data` | exercises, finished workouts, body measurements, settings |
| `gym-tracker:v1:active-workout` | the in-progress workout, saved on every change |
| `gym-tracker:v1:backup-before-import` | safety copy made before a "Replace" restore |
| `gym-tracker:v1:unreadable-<time>` | data that could not be parsed, kept instead of deleted |

- Every change is saved immediately; an unfinished workout (including a running rest timer) is restored after a refresh or relaunch.
- Storage full or unavailable shows a warning banner; nothing is deleted silently.
- **Settings → Data & backup:** JSON export, JSON restore (merge, or replace with confirmation), PDF export, and erase (with confirmation).

## Project layout

```
src/lib/storage.ts     versioned LocalStorage access, error handling, corrupt-data recovery
src/lib/store.tsx      app state + actions (auto-saves)
src/lib/stats.ts       totals, previous-workout comparison, progress series
src/lib/backup.ts      JSON backup/restore/merge, file saving (share sheet on iOS)
src/lib/pdf.ts         PDF reports (lazy-loaded, still precached for offline)
src/screens/           Home, Workout, History, Progress, Settings
scripts/generate-icons.mjs   builds all icons + iOS launch images (npm run icons)
scripts/e2e.mjs        acceptance tests in real Chrome (npm run e2e)
scripts/import-exercises.mjs  rebuilds the exercise library from a free-exercise-db download
src/data/exercise-library.json, public/exercise-media/  generated library data and animation frames
```

## Tests

```bash
npm test                     # unit tests (vitest)
npm run build && npm run e2e # 98 end-to-end acceptance checks + screenshots in e2e-output/
```

The E2E suite uses your installed Google Chrome (`E2E_CHANNEL=msedge` to use Edge instead).
On Windows, run the tests from a path with an uppercase drive letter (`D:\gym`, not `d:\gym`). Otherwise Vitest loads itself twice and reports "failed to find the runner".

## Exercise library source

`src/data/exercise-library.json` and `public/exercise-media/` are generated from free-exercise-db at commit `1932bd8` (Unlicense). To refresh them, download that repository and run `node scripts/import-exercises.mjs <path-to-download>`. Photos are resized to 480px WebP; they are cached on the device as they are viewed, so exercises you have opened once also work offline.
