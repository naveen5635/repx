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

## Data

| Key | Contents |
| --- | --- |
| `gym-tracker:v1:data` | exercises, finished workouts, settings |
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
```

## Tests

```bash
npm test                     # unit tests (vitest)
npm run build && npm run e2e # 76 end-to-end acceptance checks + screenshots in e2e-output/
```

The E2E suite uses your installed Google Chrome (`E2E_CHANNEL=msedge` to use Edge instead).
On Windows, run the tests from a path with an uppercase drive letter (`D:\gym`, not `d:\gym`). Otherwise Vitest loads itself twice and reports "failed to find the runner".
