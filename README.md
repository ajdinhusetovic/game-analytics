# Signal — personal game analytics

A private analytics dashboard for my own Roblox games, built to answer a practical question: **what happened while people played, without waiting for a delayed report?**

Signal combines a Luau SDK, a TypeScript/Fastify ingestion API, PostgreSQL reporting and a React dashboard. It is also a portfolio project demonstrating reliable event handling, SQL reporting and an explicit distinction between real data and design previews.

**Current scope:** one configured Roblox universe per deployment, with Studio and Production kept separate. No customer signup, subscription plans or billing. Multi-game support for the same owner is a planned milestone, not an implemented feature.

## What is implemented

- Automatic join, heartbeat and leave collection from a server-side Luau script.
- Authenticated ingestion, bounded payloads, schema/time validation and partial rejection acknowledgements.
- Transactional PostgreSQL writes and scoped event deduplication. Delayed or out-of-order events cannot reopen completed sessions or make old gameplay look live.
- Separate gameplay and upload timestamps, with collection freshness and incomplete-history warnings.
- SQL-based averages, exact medians, early-departure rates and distinct live-player estimates.
- Rolling 24-hour, 7-day and 30-day views with adjacent previous-period comparisons.
- Searchable session history with server-side filtering and keyset pagination.
- Checksummed database migrations and bounded retention cleanup.
- API/reporting tests, isolated PostgreSQL integration tests and a mocked Luau SDK harness.

Collection has been exercised in a published Roblox game. This is not a claim of load-tested capacity or guaranteed delivery.

**Design previews only:** gameplay funnels, release comparisons, retention cohorts, shop statistics and alerts. These remain explicitly fictional and never write events to the API. The UI's **Project & roadmap** page describes the implementation boundary.

## Architecture

```mermaid
flowchart LR
    Game[Roblox server / Luau SDK] -->|HTTPS batches + ingestion key| API[Fastify API]
    API -->|Validated transactional writes| DB[(PostgreSQL / Supabase)]
    Browser[React dashboard] -->|Read requests + owner token| API
    DB -->|SQL aggregates and paginated sessions| API
    API --> Browser
```

The Node service can serve the built dashboard and API from the same origin. A separate frontend host is optional. PostgreSQL credentials never go to the browser or Roblox SDK. Supabase is used as hosted PostgreSQL; Supabase Auth is not implemented.

## Run locally

Requires Node.js 22+ and npm.

```sh
npm ci
cp .env.example .env
npm run dev
```

Open the Vite URL printed in the terminal. The example workspace works without a dashboard credential. To read the local API, select **Connected game** and enter `local-dashboard-token`.

Without `DATABASE_URL`, the API uses **empty, disposable in-memory storage**. It is not seeded with fictional sessions. The frontend example workspace has its own fixtures and never submits them. In-memory collection resets on restart and is not a durable deployment.

For a single-service build:

```sh
npm run build
npm start
```

The service uses `PORT` (default 3001). The dashboard refreshes every 15 seconds.

## Configure PostgreSQL and a game

1. Set `DATABASE_URL` to a backend PostgreSQL connection string. Follow your provider's TLS guidance; do not disable certificate verification.
2. Set `ROBLOX_UNIVERSE_ID` to the experience's universe ID, not its place ID. In Studio, `game.GameId` identifies the universe.
3. Set distinct random `INGEST_KEY` and `DASHBOARD_TOKEN` values of at least 32 characters before deploying. Keep `.env` private.
4. Run `npm run db:migrate` from a trusted environment. The migration runner applies versioned SQL transactionally under an advisory lock and rejects changed migration checksums. Add a new migration rather than editing an applied one.
5. Deploy the service to HTTPS. `render.yaml` provides a deployment configuration. Set `NODE_ENV=production` and `HOST=0.0.0.0` on the host.

Tables have RLS enabled with no browser policies. The trusted backend database connection must have the privileges needed for collection and reporting. This setup is not per-user database authorization.

## Install the SDK

In **Connect your game**, enter the public API base URL and ingestion key to download a configured script. Alternatively, edit the placeholders in `sdk/Analytics.server.luau`.

Place it in a **Script in ServerScriptService**, enable **Allow HTTP Requests**, publish and join. Never put the ingestion key in a LocalScript or ReplicatedStorage. No in-game UI is created or changed.

- Studio Play tests appear under **Studio testing**; published gameplay appears under **Production**.
- The script sends heartbeats every 30 seconds, batches up to 100 events and keeps a bounded in-memory queue of 1,000 events.
- Temporary failures use backoff and jitter. Permanent errors are rejected or stop collection with warnings instead of retrying forever.
- Shutdown flushing is best effort. Crashes and long outages can lose queued events.
- Only session telemetry is implemented; the milestone examples in Setup are not callable SDK methods yet.

## Metric definitions

| Metric                   | Definition                                                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session                  | One Roblox server visit. Leaving and rejoining creates another session; teleports may also create separate visits.                                              |
| Historical window        | Visits whose start falls in the selected rolling 24-hour, 7-day or 30-day interval.                                                                             |
| Live players             | Distinct players in unfinished sessions with recent gameplay event timestamps, independent of the historical start window. Estimated over the last two minutes. |
| Average / median session | Confirmed completed visits only, using reported elapsed time. Includes idle time; not an active-play measurement.                                               |
| Early departures         | Completed visits shorter than 60 seconds divided by completed visits.                                                                                           |
| Interrupted              | Unfinished visit without a recent heartbeat. Excluded from completed-duration metrics.                                                                          |
| Previous period          | Adjacent interval of the same length, with the same environment and definitions.                                                                                |

Empty duration metrics are `null`, not zero. UTC chart buckets include partial edge buckets. Tracking coverage and legacy timestamp limitations are visible. An installation that began today cannot supply a full previous-week baseline.

D1/D7 retention is **not calculated by the backend yet**. Its examples use UTC calendar days and fully observed cohorts. Future first-seen tracking must distinguish “first seen by Signal” from “first-ever player.”

## API surface

| Endpoint            | Access                 | Purpose                                                             |
| ------------------- | ---------------------- | ------------------------------------------------------------------- |
| `GET /api/health`   | Public                 | Process health and storage mode; not a database connectivity probe. |
| `POST /api/events`  | `x-api-key`            | Versioned batch ingestion for the configured universe.              |
| `GET /api/overview` | Bearer dashboard token | Aggregated metrics by environment and range.                        |
| `GET /api/sessions` | Bearer dashboard token | Filtered session records and opaque pagination cursors.             |

The ingestion path accepts events up to 24 hours old and 30 seconds into the future. Successful writes are acknowledged after commit. Rejected individual events have explicit acknowledgement indices; identity conflicts roll back the batch. Pagination cursors expire after 24 hours and are bound to their filters. Pagination is not a frozen snapshot of changing session status.

## Data retention and operational limits

- Session details: **90 days**. Retry receipts: **2 days**, longer than the accepted replay window.
- The running server performs one bounded cleanup per hour, with no deletion at startup. Sleeping services do not run that timer. `npm run db:cleanup` runs one bounded pass manually.
- Each cleanup pass removes at most 10,000 expired rows per table. Sustained receipt creation above the cleanup drain rate requires a different policy or implementation.
- The API uses a five-connection database pool and per-process IP throttling. This is not distributed rate limiting or a validated traffic-capacity guarantee.
- A shared owner credential protects real reports. It is stored in browser sessionStorage. This is a personal tool, not a public multi-user service.
- Raw player IDs are currently stored in the private database. Never expose session records, credentials or database dumps in a portfolio demo. Per-game pseudonymization and deletion tooling are roadmap work.
- Delivery is best effort. Maintain database backups independently, monitor hosting usage, and load-test before connecting a busy game.

## Verification

```sh
npm test
npm run build

# Use a dedicated local/test database where possible.
# Tests create and drop only a uniquely named isolated schema.
TEST_DATABASE_URL=postgresql://... npm run test:db
# Explicitly allow the configured DATABASE_URL if no test URL is provided:
RUN_DATABASE_TESTS=1 npm run test:db

# Official Luau CLI required; mocked Roblox services, no live gameplay.
LUAU_BIN=/absolute/path/to/luau npm run test:sdk
```

GitHub Actions is configured to build and run API/reporting tests and PostgreSQL integration tests against a temporary PostgreSQL service. The Luau harness remains an explicit local check. A configured workflow is not evidence of a successful remote run.

Manual end-to-end check: join a published game, observe an active visit, leave and inspect the completed duration, then rejoin and confirm a new session. Check Studio isolation, delayed retries, and interrupted sessions separately. Never deliberately disrupt a public game for a test.

## Personal roadmap and portfolio

See [the roadmap](docs/ROADMAP.md) for the ordered milestones and honest résumé wording. The next technical milestone is measuring and improving collection efficiency, followed by support for multiple games under one private owner dashboard. Billing, public signup and AI summaries are outside this personal scope.
