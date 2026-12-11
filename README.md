# Signal — personal game analytics

A small analytics dashboard for Roblox games, built to answer a practical question: **what happened while people played, without waiting for a delayed report?**

Signal combines a server-side Luau SDK, a TypeScript/Fastify ingestion API, PostgreSQL reporting and a React dashboard. It runs as one invite-only workspace: I use it for my own games and a friend uses it for theirs, each from their own account. It is also a portfolio project about reliable event handling, SQL reporting and an honest line between real data and design previews.

## What is implemented

- **Collection.** A server Script sends joins, 30-second heartbeats and leaves in batches of up to 100, with a bounded queue, retries with backoff and best-effort shutdown flushing.
- **Reliable ingestion.** Schema, payload-size and timestamp validation; partial rejection acknowledgements; transactional writes; event-ID deduplication. Delayed, repeated or out-of-order events cannot reopen a finished session or make old gameplay look live.
- **Reporting.** SQL-calculated average and exact median duration, early departures and live players; 24-hour, 7-day and 30-day ranges with previous-period comparisons; searchable session history with keyset pagination; Studio and Production kept apart.
- **Accounts and games.** Invite-only accounts. Each user registers games from the dashboard and gets a per-game ingestion key and a pre-configured script. Keys are hashed, scoped to one universe and rotatable. Reports are only visible to the game's owner.
- **Operations.** Checksummed migrations, bounded retention cleanup, data-freshness and incomplete-history indicators.
- **Tests.** Unit tests, PostgreSQL integration tests on isolated schemas, and a mocked Luau SDK harness.

Collection has been exercised in a published Roblox game. Throughput has **not** been load-tested yet.

**Design previews only:** player journeys and funnels, release comparisons, retention, purchases and alerts. They use clearly labeled fictional data and never write to the API.

## Design

The dashboard uses a "build plate" theme: content sits on white tiles over a studded baseplate, with a firm bottom edge instead of soft shadows. Colors carry meaning: blue for actions, yellow for live data, red for problems, green for improvements. The live player count is the one loud element, a yellow brick that snaps when the number changes. Layout rules live in `web/styles/app.css`; colors, type and surfaces in `web/styles/theme.css`.

## Architecture

```mermaid
flowchart LR
    Game[Roblox server / Luau SDK] -->|HTTPS batches + game key| API[Fastify API]
    API -->|Validated transactional writes| DB[(PostgreSQL)]
    Browser[React dashboard] -->|Login cookie| API
    DB -->|SQL aggregates, paginated sessions| API
    API --> Browser
```

One Node service serves both the API and the built dashboard from the same origin. Database credentials never reach the browser or the Roblox SDK.

```text
server/
  index.ts           Startup: config, database pool, hourly cleanup
  app.ts             Fastify app: error handling, rate limits, routes, static dashboard
  config.ts          Environment variables (infrastructure only)
  routes/            HTTP endpoints: ingest, auth, games, invites, health
  ingest/            Batch validation, ingestion keys, transactional writes
  reports/           Metric definitions, overview and session-browsing SQL
  accounts/          Users, logins, invites, password and token hashing
  games/             Game registry and ingestion keys
  http/              Cookies, authentication, rate limiting, error responses
  db/                Connection pool, transactions, migration runner
  retention/         Bounded cleanup of expired rows
web/
  App.tsx            Auth gate, layout and page routing
  api.ts             Typed API client
  pages/             Working pages (overview, activity, connect, games, settings, project)
  previews/          Design previews with fictional data
  layout/ components/ hooks/ data/ styles/
shared/contracts.ts  Types and validation shared by API, dashboard and tests
sdk/                 Luau server script
db/                  Versioned SQL migrations
tests/               PostgreSQL integration tests and the SDK harness
```

## How accounts and games work

1. **Owner account.** The first account needs the deployment's `SETUP_CODE` and becomes the workspace owner.
2. **Invites.** The owner creates single-use invite codes (Settings → Invites, valid 7 days). Nobody can sign up without one.
3. **Games.** Any user registers a game with its **universe ID** (`game.GameId`, not the place ID). Signal shows a new ingestion key once, with the script already filled in. A universe can only be registered once.
4. **Uploads.** The script sends the key in `x-api-key`. The API looks up its SHA-256 hash and only accepts batches for that game's universe.

Passwords are hashed with scrypt. Login tokens, invite codes and ingestion keys are random 128–256-bit values stored only as SHA-256 hashes. The login cookie is `HttpOnly`, `SameSite=Lax` and `Secure` in production, and changes are only accepted as JSON.

## Run locally

Requires Node.js 22+ and PostgreSQL (or Docker).

```sh
npm ci
docker compose up -d          # local PostgreSQL 16 on 127.0.0.1:5432
cp .env.example .env
npm run db:migrate
npm run dev
```

Open the Vite URL, create the owner account with `SETUP_CODE` from `.env`, then register a game. Roblox servers cannot reach `localhost`, so live collection needs a deployed HTTPS address. The **example workspace** works without an account.

## Deploy

`render.yaml` describes a single Render web service; any Node host with HTTPS works (for example a VPS behind Caddy).

1. Set `DATABASE_URL` to a PostgreSQL connection string. Follow your provider's TLS guidance; do not disable certificate verification.
2. Set `SETUP_CODE` to a random value of at least 32 characters, `NODE_ENV=production`, `HOST=0.0.0.0` and `TRUST_PROXY=true` behind a proxy.
3. Run `npm run db:migrate` from a trusted machine before starting a version with new migrations. The runner applies them in one transaction under an advisory lock and refuses changed files: add a new migration instead of editing one.
4. Start the service, create the owner account, register your games and install their scripts.

### Upgrading a deployment from before accounts

Earlier versions authenticated one universe with `INGEST_KEY` and `ROBLOX_UNIVERSE_ID` and protected the dashboard with `DASHBOARD_TOKEN`.

1. Keep `INGEST_KEY` and `ROBLOX_UNIVERSE_ID` set for now; installed scripts keep uploading.
2. Run `npm run db:migrate`, add `SETUP_CODE` and `TRUST_PROXY=true`, remove `DASHBOARD_TOKEN`, and deploy.
3. Create the owner account and register the same universe ID. Its existing history appears immediately.
4. Install the script with the game's new key, then remove `INGEST_KEY` and `ROBLOX_UNIVERSE_ID`.

## Install the SDK

In the dashboard, open **Games → Register a game**, then download the configured script. Put it in a **Script in ServerScriptService**, enable **Allow HTTP Requests**, publish and join. Never put the key in a LocalScript or ReplicatedStorage.

- Studio play tests appear under **Studio testing**; published gameplay under **Production**.
- Temporary failures use backoff and jitter. A rejected key (`401`/`403`) stops collection with a warning in Output.
- Shutdown flushing is best effort. Crashes and long outages can lose queued events.

## Metric definitions

| Metric                   | Definition                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Session                  | One Roblox server visit. Leaving and rejoining creates another session; teleports may also create separate visits.         |
| Historical window        | Visits whose start falls in the selected rolling 24-hour, 7-day or 30-day interval.                                        |
| Live players             | Distinct players in unfinished sessions with a gameplay event in the last two minutes, independent of the selected window. |
| Average / median session | Completed visits only, using reported elapsed time. Includes idle time; not an active-play measurement.                    |
| Early departures         | Completed visits shorter than 60 seconds divided by completed visits.                                                      |
| Interrupted              | Unfinished visit without a recent heartbeat. Excluded from duration metrics.                                               |
| Previous period          | The adjacent interval of the same length, with the same environment and definitions.                                       |

Empty duration metrics are `null`, not zero. Chart buckets are UTC. A report is marked partial when collection began inside the comparison window.

## API

| Endpoint                                     | Access                 | Purpose                                         |
| -------------------------------------------- | ---------------------- | ----------------------------------------------- |
| `GET /api/health`                            | Public                 | Process liveness (does not probe the database). |
| `POST /api/events`                           | Game key (`x-api-key`) | Versioned batch ingestion for that game.        |
| `GET /api/auth/setup-status`, `GET /me`      | Public                 | Whether the owner account exists; current user. |
| `POST /api/auth/register`, `login`, `logout` | Public / signed in     | Accounts and login cookie.                      |
| `GET`, `POST /api/games`                     | Signed in              | List or register games.                         |
| `PATCH`, `DELETE /api/games/:id`             | Game owner             | Rename, or delete with all collected data.      |
| `POST /api/games/:id/key`                    | Game owner             | Issue a new ingestion key; the old one stops.   |
| `GET /api/games/:id/overview`, `sessions`    | Game owner             | Aggregated report and paginated sessions.       |
| `GET`, `POST`, `DELETE /api/invites`         | Workspace owner        | Invite codes.                                   |

Ingestion accepts events up to 24 hours old and 30 seconds in the future, acknowledges after commit and reports rejected events by index. Pagination cursors expire after 24 hours and are bound to their filters.

## Limits and known gaps

- **Shared capacity.** All games share one server and one database. Each event currently costs two queries; batching them is the next milestone.
- **Rate limits are per process.** Uploads: 120 requests/minute per game server and 6,000 per game. Dashboard: 300 requests/minute per IP. Login and sign-up: 10 attempts per IP every 5 minutes.
- **Universe ownership is not verified** against Roblox. Registration is invite-only and each universe can only be registered once.
- **Retention.** Session details: 90 days. Retry receipts: 2 days. Cleanup runs hourly while the server is up, at most 10,000 rows per table per pass; `npm run db:cleanup` runs it on demand.
- **Privacy.** Raw Roblox user IDs are stored. Never expose session records, credentials or database dumps in a public demo; pseudonymization is roadmap work.

## Verification

```sh
npm test                 # unit tests, no database needed
npm run build            # type check, dashboard and server bundles

# Integration tests create and drop a uniquely named schema per test file.
TEST_DATABASE_URL=postgresql://signal:signal@127.0.0.1:5432/signal npm run test:db

# Official Luau CLI required; mocked Roblox services, no live gameplay.
LUAU_BIN=/absolute/path/to/luau npm run test:sdk
```

GitHub Actions runs the unit tests, the build and the integration tests against a temporary PostgreSQL service.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md). Next: measure the collection pipeline with a reproducible load test, then batch writes and reduce heartbeat storage based on the results.
