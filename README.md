# TrainMesh UI

TrainMesh brings your smartwatch data into a private training history. This
repository contains the web app: activity browsing, maps and charts, a training
calendar, performance tools, and chat about your training.

The app uses React 19, TypeScript, React Router 7 in SPA mode, and Vite. Live data
comes from the FastAPI backend in [trainmesh-core](../trainmesh-core/README.md).
You can also run a sample workspace without a backend.

Garmin is the currently supported sync provider, and manual uploads accept
`.fit` activity files up to 20 MiB. Other smartwatch providers and file formats
need additional backend support.

## Get running

Use Node.js 24 and npm, matching CI and the Docker build. Commands below run from
`trainmesh-ui/` unless a different directory is shown.

### Try the UI with sample data

```bash
npm ci
VITE_DATA_MODE=demo npm run dev
```

Open the local URL printed by Vite, normally
[http://localhost:5173](http://localhost:5173). No account, API key, or frontend
`.env` file is needed. The **Demo data** badge identifies the sample workspace.

Demo connections and import statuses are simulated. Selecting a file stores its
name, size, and preview status in browser local storage; the app does not read,
upload, or save its contents. Previews do not add real activities. Demo maps,
charts, records, and performance results use illustrative data, and AI chat does
not send messages.

You can also select demo mode by opening `/?demo=1`. The adapter is chosen when
the page loads, so changing modes requires a full reload. **Reset preview** on
Sources & imports clears simulated connections, import previews, and demo
performance settings; it leaves display preferences alone.

### Run the full application

Keep the UI and backend repositories next to each other. With Docker Desktop
and Compose running:

```bash
cd ../trainmesh-core
docker compose up --build -d
docker compose run --rm api trainmesh create-account athlete@example.com "Athlete Name" Asia/Jakarta
```

The account command prompts for a password. There is no public signup. Open
[http://localhost:8080](http://localhost:8080) and sign in. The API runs database
migrations at startup; the worker handles imports and provider synchronization.
nginx serves the UI and forwards `/api` to the backend on the same origin.

The Compose project is `trainmesh`, with `trainmesh:core` and `trainmesh:ui`
images. Existing installations using the old Docker names should follow the
backend's [upgrade instructions](../trainmesh-core/README.md#upgrade-from-the-old-docker-names)
to keep their database and uploaded files.

### Develop against live data

```bash
npm ci
npm run dev
```

Live mode is the default. Vite forwards `/api` to `http://127.0.0.1:8000`, so an
API must be reachable there. Set the backend's `TRAINMESH_PUBLIC_ORIGIN` to the
exact Vite origin so login and mutations pass origin validation. The regular
Compose stack only publishes the web port, `8080`; it does not publish the API
port.

For hot reload against Compose, create `/tmp/trainmesh-ui-dev.compose.yaml`:

```yaml
services:
  api:
    environment:
      TRAINMESH_PUBLIC_ORIGIN: http://localhost:5173
    ports:
      - "127.0.0.1:8000:8000"
```

Start the stack with that local override, then run Vite from this repository:

```bash
cd ../trainmesh-core
docker compose -f compose.yaml -f /tmp/trainmesh-ui-dev.compose.yaml up --build -d
cd ../trainmesh-ui
npm run dev -- --host localhost --port 5173 --strictPort
```

Open `http://localhost:5173` to sign in. Browser requests still go to `/api` on
the UI's origin; the proxy handles the hop to the backend. Keep that hostname
throughout login and navigation so cookies and origin validation agree. Start
Compose without the override to return to the regular UI on port `8080`. Live
mode never substitutes sample data after an API error.

## Configuration

| Setting | Where it belongs | Effect |
| --- | --- | --- |
| `VITE_DATA_MODE=demo` | Vite process, or Docker build argument | Selects the sample adapter; omitted or `live` uses HTTP |
| `?demo=1` | URL on a fresh page load | Selects the sample adapter for that page session |
| `/api` proxy target | `vite.config.ts` for development; `nginx.conf` for Docker | Development targets `127.0.0.1:8000`; nginx targets `api:8000` |
| `TRAINMESH_PUBLIC_ORIGIN` | Backend environment | Must match the browser origin for login and mutations; normally `http://localhost:8080`, or `http://localhost:5173` for Vite |
| `TRAINMESH_CREDENTIAL_ENCRYPTION_KEY` | Backend environment | Enables encrypted storage for provider credentials |
| `TRAINMESH_GEMINI_API_KEY` | Backend environment | Enables the current AI chat provider |

`VITE_` variables are included in browser code. Keep provider keys, AI keys,
session secrets, and encryption keys in the backend. See the backend README for
[provider setup](../trainmesh-core/README.md#connection-and-synchronization) and
[AI configuration](../trainmesh-core/README.md#ai-training-chat).

The km/mi preference, desktop sidebar state, and map style are saved in browser
local storage. Chat messages stay in memory and clear on reload or **New chat**.

## Pages

| Route | What you can do |
| --- | --- |
| `/login` | Sign in with a provisioned athlete account |
| `/` | Review training totals, volume, comparisons, and recent activities by date range and sport |
| `/activities` | Search and filter activity history, then load more results |
| `/activities/:activityId` | View sessions, laps, route replay, sensor charts, and effort; rename, export JSON, or delete an activity |
| `/calendar` | Browse a year of training and open a month or activity |
| `/performance` | Review Relative Effort and set maximum heart rate |
| `/performance/race-prediction` | Estimate road race times, with optional race-result and weekly-distance overrides |
| `/performance/pace-calculator` | Compare steady-pace finish times and splits through 50K |
| `/hall-of-fame` | Find all-time running bests for 1K, 5K, 10K, half marathon, and marathon |
| `/sources` | Connect the sync provider, upload activity files, track jobs, download originals, and review duplicates |

The desktop sidebar can collapse to an icon rail. Mobile navigation opens with
labels. **Performance** expands to its three pages and starts expanded when one
of them is opened directly. **Chat with AI** uses a right panel at widths of
1280px and above, and a drawer on smaller screens.

## How the features work

### Overview and calendar

The overview opens on this month and all sports. Week, month, and year presets
cover the start of the current calendar period through today in the athlete's
time zone. Comparisons use the full previous calendar period. Weeks start on
Monday. Custom ranges include both dates and compare with the immediately
preceding range of the same length.

Date and sport filters update totals, comparisons, chart points, and recent
activities together. The imported-activity count covers all history for the
selected sport. The sport stays selected when dates change.
Ascent compares the total recorded elevation gain for each period. If the
previous period has zero or no recorded ascent, the card displays +100% for a
positive total and 0% for a zero total.
Weekly and monthly charts include empty days and leave future days empty; the
year chart groups distance by month. A filter change keeps the previous view
visible while loading, cancels superseded requests, and offers retry on failure.

Apply a custom date range to enable **Share** beside **Apply range**. The recap
includes the four summary metrics, their comparison or completeness notes, the
applied dates and sport, and the TrainMesh logo. Choose Midnight, Daylight, or
Track and export a Feed (1080 × 1350) or Story (1080 × 1920) PNG. TrainMesh
renders the preview and image in the browser. Compatible browsers also offer
**Share image** to open the device share menu.

Calendar starts on the current year in the athlete's time zone. The year view
shows weekly active time, twelve month cards, and totals. Select a month for a
Monday–Sunday grid, then an activity for its detail page. Links such as
`/calendar?year=2026&month=1` work with refresh and browser back/forward. Entries
keep their recorded activity-local dates, and multiple activities on a day stay
separate. The month grid scrolls horizontally on small screens.

### Activity detail, charts, and maps

Activities keep ordered sessions, including separate legs for multisport
recordings. Active, elapsed, and moving time have different meanings. Unknown
measurements display as unavailable. Pace and speed prefer recorded average
speed, falling back to active time and distance where appropriate for the sport.
Calories use recorded totals in kcal. Renaming an activity saves a local title
in the backend; subsequent provider edits do not overwrite it.

Sensor charts show elevation, pace or speed, heart rate, power, stride length,
and cadence when available. Charts share pointer and slider inspection, use an
elapsed-time axis, and can expand independently. Running cadence displays in spm;
cycling cadence displays in rpm. Missing sensors are omitted, pauses stay gaps,
and isolated readings remain visible. Performance condition is not available
from the current integration.

Maps use Leaflet with OpenStreetMap as **Standard Map**. **Positron**, **Liberty**,
and **Dark** use a lazily loaded MapLibre layer with OpenFreeMap. No map key is
configured in this app; backgrounds need network access. Attribution stays
visible, and changing styles preserves the route, view, and replay state.

Routes use the backend's `routeSegments`, keeping recording gaps and multisport
legs separate. Speed colors run from blue to red and can be switched off.
Playback starts paused, supports 1×/2×/4×/8×, follows recorded timing between
points, and stops at the finish. No GPS produces an empty state; a single point
has no playback. A failed background does not remove the recorded route.

### Performance tools

**Relative Effort** combines active duration and intensity across sports. Set a
known maximum heart rate first; live accounts start without one. A saved 1–10
perceived-exertion rating on activity detail overrides heart rate, and **Use
heart rate** clears the override. Missing duration or intensity stays unscored.

The report contains six Monday–Sunday weeks, daily totals, activity links, and
incomplete-data indicators. The selected week is stored in `?week=YYYY-MM-DD`.
The suggested range is 75–150% of the preceding three full weeks' mean, including
rest weeks. It needs history covering that baseline, no unscored baseline
activities, and a positive mean.

These are TrainMesh estimates. Heart-rate zones starting at 50/60/70/80/90% of
maximum earn 1/2/3/4/5 points per active minute; below 50% earns zero. Pauses,
missing readings, and gaps over 15 seconds are excluded. Sample coverage must
reach 80% of every leg; otherwise the backend uses recorded average heart rate
and active duration and labels the result as an estimate. Perceived-exertion
scores use active minutes × rating ÷ 2.

**Race Prediction** shows 5K, 10K, half-marathon, and marathon estimates. Automatic
selection uses the fastest Riegel-equivalent 10K from eligible elapsed-time best
efforts in the last 90 days. Explicit trail and indoor runs, 1K efforts, and
summary-only activities cannot supply the reference. The source activity and
date remain visible.

Riegel uses `T2 = T1 × (D2 / D1)^1.07`; a matching distance keeps the reference
time. Marathon extrapolation uses Vickers–Vertosick Model 1 when weekly mileage
is available, with the Riegel baseline shown for comparison. Default mileage is
recorded running distance across the preceding eight complete weeks divided by
eight, including rest weeks. Incomplete distance or insufficient history leaves
it unavailable. Athletes can save a race result and optional weekly distance;
**Use automatic** clears both. Manual references older than 90 days show an age
notice. The backend owns the live calculations and documents the
[methods and sources](../trainmesh-core/README.md#race-prediction).

**Pace Calculator** runs entirely in the browser. It compares the entered pace
with paces 30 and 60 seconds faster and slower per selected unit, omitting
non-positive paces. Race rows include 5K, 10K, 10 mile, half marathon, marathon,
and 50K; **Show all splits** adds kilometer or mile splits. It uses exact race
distances and 1.609344 km per mile, rounds displayed times to the nearest second,
and preserves finish times when switching units. Inputs reset on reload.

### Running personal bests

Hall of Fame uses the fastest fixed-distance segments in recorded distance
samples, including segments within longer runs and running legs of multisport
activities. Elapsed time includes pauses. The backend interpolates distance
crossings and splits calculations at missing distances, recording gaps over
15 seconds, or distance resets. Half marathon is 21,097.5 m; marathon is 42,195 m.

Deleted activities are excluded. Summary-only imports cannot set segment records,
and missing distances show **No record yet**. Demo records are illustrative.

### Imports and provider sync

Sources & imports accepts one `.fit` file at a time, with an optional IANA time
zone override such as `Asia/Jakarta`. Leaving it empty uses the athlete's profile
time zone. The backend enforces the 20 MiB file limit and parses files in the
worker. The page polls pending jobs, shows safe errors, and offers retry for
transient failures. Original downloads remain authenticated.

Exact uploads are deduplicated by the backend. Similar activities appear for
review with **Link sources** and **Keep separate** actions. Deleting one source
allows the backend to recalculate the activity from remaining sources; deleting
an activity removes it from visible history.

Garmin Personal API is the enabled synchronization integration. After configuring
the backend encryption key, submit the athlete's personal key on this page. The
password field clears on submission; the key is neither saved in browser storage
nor returned by the API. Connecting queues available history, and the backend
worker checks hourly by default even when the browser is closed.

The connection card shows progress, failures, summary-only counts, and sync times,
with **Sync now**, **Replace key**, and **Disconnect** actions. Revoked keys need
replacement without ending the TrainMesh session. Disconnect removes saved
credentials and retains history. Deleted synced data stays excluded from future
syncs. Connections remain tied to the original provider account; later remote
edits and deletions are not mirrored.

Summary-only sources preserve known totals without inventing sessions, laps, or
sensor data. Manual upload works without a provider key. This is a personal-use
integration; adding another provider requires its own backend implementation and
permissions.

### Training chat

Live chat uses the backend's Gemini adapter. Without a configured key, the panel
shows setup guidance. It supports suggested questions, follow-ups, Enter to send,
Shift+Enter for a newline, error recovery, and **New chat**. Conversations survive
navigation, closing the panel, and layout changes in memory.

Requests include the distance unit and bounded conversation history: up to 19
turns and 32,000 characters, with a 4,000-character limit for a new message. A
failed send restores the draft. The client allows one pending request and times
out after 60 seconds. The backend adds recent training summaries and can query
nine read-only MCP tools for history, activity details, laps, bounded sensor/GPS
samples, records, and performance reports. It uses the current session; the web
app needs no separate MCP token or client setup.

The panel explains that messages and requested training data, including location
when needed, are sent to the AI provider. Model calls and tool execution stay on
the backend. Demo mode sends no chat requests and creates no simulated answers.

## Working in the code

| Location | Responsibility |
| --- | --- |
| `app/routes.ts`, `app/routes/` | Route registration, page components, and client loaders |
| `app/root.tsx` | Document layout, unit provider, login layout, app shell, loading view, and root error boundary |
| `app/components/app-shell.tsx` | Navigation, account controls, distance units, and chat layout |
| `app/components/ui.tsx` | Shared cards, headings, activity rows, and sport icons |
| `app/lib/types.ts` | Activity, calendar, performance, import, connection, chat, and `TrainingDataSource` contracts |
| `app/lib/data-source.ts` | One-time selection of the live or demo adapter |
| `app/lib/http-data-source.ts` | Same-origin requests, CSRF headers, API errors, and session expiry handling |
| `app/lib/demo-data-source.ts`, `app/lib/activities.ts` | Sample history, simulated connections/imports, and demo state |
| `app/lib/dashboard.ts`, `app/lib/calendar.ts`, `app/lib/format.ts` | Date ranges, grouping, completeness, and display formatting |
| `app/lib/performance.ts`, `app/lib/demo-performance.ts`, `app/lib/demo-race-prediction.ts` | Demo performance calculations and preview settings |
| `app/lib/race-prediction.ts`, `app/lib/pace-calculator.ts` | Race form helpers and browser-only pace calculations |
| `app/components/activity-charts.tsx`, `app/components/relative-effort-chart.tsx` | Sensor and effort charts |
| `app/components/activity-map.tsx`, `app/lib/route-map.ts` | Route drawing, speed colors, and replay interpolation |
| `app/components/map-style-control.tsx`, `app/lib/openfreemap-layer.ts` | Background selection and the Leaflet/MapLibre adapter |
| `app/components/ai-chat-sidebar.tsx`, `app/lib/use-ai-chat.ts` | Chat rendering, focus handling, history, and request lifecycle |
| `app/components/garmin-connection.tsx`, `app/lib/providers.ts` | Current provider controls, names, and capabilities |
| `app/lib/unit-context.tsx`, `app/styles/app.css` | Distance preference, CSS tokens, and responsive styles |
| `tests/`, `e2e/` | Vitest component/helper tests and Playwright browser flows |

Pages use `TrainingDataSource` rather than calling the API directly. The HTTP
adapter sends same-origin cookies, copies `trainmesh_csrf` into `X-CSRF-Token`
for mutations, and redirects expired sessions to `/login`. The session cookie is
HttpOnly. JSON responses use camelCase; errors use
`{ "error": { "code": "stable_code", "message": "Safe message." } }`.

Overview, calendar, records, and performance pages request compact reports rather
than downloading every activity and stream. Activity detail requests the richer
session, lap, sensor, and route data. Keep this split when adding features;
`getOverview` is the current overview API, while `getDashboard` remains in the
contract for the older dashboard response.

For a new page or data feature:

1. Define the types and data-source method in `app/lib/types.ts`, and agree on the
   backend response if it needs live data.
2. Implement both adapters. A demo implementation can show an explicit unavailable
   state when simulating the feature would be misleading.
3. Register the route in `app/routes.ts`, add navigation in `app-shell.tsx`, and
   use a client loader for initial remote data. Pass an abort signal where the
   contract supports it and revalidate after saved changes.
4. Reuse the shared formatting, components, and CSS tokens. Include loading,
   empty, error, retry, keyboard, and mobile behavior.
5. Add focused coverage for the changed behavior and update these docs. More
   detailed repository rules live in [AGENTS.md](AGENTS.md).

Use “smartwatch data” or “activity data” for general product descriptions. Use a
provider name or format where it matters: connection setup, `.fit` requirements,
API identifiers, and source provenance.

## Checks and tests

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

`typecheck` generates React Router types before running TypeScript. Vitest runs in
jsdom with `tests/setup.ts`; ESLint includes React Hooks and accessibility rules.
CI runs all five commands on Node.js 24.

Playwright uses installed Google Chrome (`channel: "chrome"`). If needed, install
it with `npx playwright install chrome`; CI uses
`npx playwright install --with-deps chrome`.

The default browser suite starts two Vite servers:

| Project | Port | Coverage |
| --- | --- | --- |
| `demo` | `4173` | Sample workspace, navigation, filters, calendar, charts, maps, performance, and responsive layouts |
| `garmin` | `4174` | Live HTTP adapter with mocked API responses for provider controls, chat, calendar, records, and performance |

The `garmin` project name does not imply a real provider connection. Tests with
`-live` in their names mock API responses. The real stack flow is
`e2e/live-stack.spec.ts`, which is skipped by default.

Run a focused check while developing:

```bash
npm test -- tests/calendar.test.tsx
npm run test:e2e -- e2e/calendar.spec.ts --project=demo
npm run test:e2e -- e2e/chat-live.spec.ts --project=garmin
```

To exercise the real Compose stack, export these variables in your shell:

| Variable | Value |
| --- | --- |
| `TRAINMESH_LIVE_BASE_URL` | Running stack URL, usually `http://localhost:8080` |
| `TRAINMESH_LIVE_EMAIL` | Provisioned test athlete email |
| `TRAINMESH_LIVE_PASSWORD` | Test athlete password |
| `TRAINMESH_LIVE_FIT` | Absolute path to the first multisport fixture |
| `TRAINMESH_LIVE_SIMILAR_FIT` | Absolute path to a similar recording that triggers duplicate review |

Then run:

```bash
npm run test:e2e -- e2e/live-stack.spec.ts
```

Use a dedicated, empty test account and matching fixtures. This test imports two
files, links duplicates, checks detail and overview, downloads a JSON export, and
deletes the activity. Setting `TRAINMESH_LIVE_BASE_URL` disables automatic test
servers and the default project split; target this spec explicitly.

## Build and deployment

`npm run build` writes the static app to `build/client/`. `npm run preview`
serves that output locally; live pages still need a reachable API.

The Dockerfile builds with Node.js 24 and serves with nginx on port `8080`.
nginx sends application routes to `index.html`, proxies `/api/` to `api:8000`,
and allows multipart framing above the backend's 20 MiB file limit. Keep the SPA
fallback when changing hosting so direct links and refreshes continue to work.
`VITE_DATA_MODE` is a build-time choice; changing a running container's environment
does not rebuild the browser bundle. The full stack builds the UI in live mode.

## Common development issues

| Symptom | Check |
| --- | --- |
| Vite opens but live data fails | The API must be reachable at `127.0.0.1:8000`; regular Compose exposes only `8080` |
| Login repeatedly returns to `/login` | Use one hostname, check the backend public origin and cookie settings, and confirm the athlete is provisioned |
| Login or saved changes fail with `csrf_failed` | Match `TRAINMESH_PUBLIC_ORIGIN` to the browser's exact scheme, hostname, and port; recreate the API after changing it |
| Sample data appears unexpectedly | Check `VITE_DATA_MODE` and `?demo=1`, then reload or rebuild as appropriate |
| New route types cannot be found | Run `npm run typecheck` to regenerate `.react-router/types/` |
| Browser tests fail before opening a page | Install Chrome and check ports `4173` and `4174` for stale servers |
| Provider or AI controls show setup guidance | Configure the corresponding backend keys and recreate the API; provider sync also needs the worker |
| Old activities lack GPS, sensors, calories, or records | Follow the backend recovery instructions for `backfill-gps`, `backfill-sensors`, `backfill-calories`, or `backfill-best-efforts` |
| Map background is blank | Check tile access or select another map style; preserve the recorded route overlay |

Missing source measurements stay unavailable after recovery if the original
recording did not contain them. Backend migrations, storage, backups, and
recovery commands are documented in [trainmesh-core](../trainmesh-core/README.md).
