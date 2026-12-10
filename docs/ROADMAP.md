# Personal project roadmap

Signal is a tool for my own games, a friend's games, and a portfolio project. The goal is a small set of correct, useful reports with engineering decisions that can be explained and verified. No subscriptions or public signup.

The plan: use it on two real games for several weeks. Only if we both keep opening it after updates does a small invite-only beta make sense.

## 1. Establish a measured collection budget

- Create a local traffic generator for joins, heartbeats, leaves, duplicates and out-of-order delivery.
- Test sustained and burst traffic separately; vary players per Roblox server and session duration.
- Record accepted events/second, rejection/error rate, acknowledgement latency, database size and measured network usage.
- Batch SQL operations and reduce heartbeat receipt overhead while preserving idempotency and event-time freshness.
- Make cleanup keep pace with the tested workload; verify data retention and reporting during cleanup.

Done when a reproducible benchmark documents its machine, database, workload, results and limitations. Do not present assumed byte counts or peak CCU as measured capacity.

## 2. Multiple games and accounts — done

- Invite-only accounts; the first account is the owner and creates invites.
- A game registry with display names, universe IDs and hashed, rotatable per-game ingestion keys.
- A game selector and game-scoped reports; another user's game reads as not found.
- Integration tests proving a key cannot write to another universe and users cannot read each other's games.

Still open: per-game pseudonymous player identifiers and a player-deletion path, with a deliberate migration for existing data.

## 3. Record builds and named releases

- Add place ID, place version and SDK version to compatible ingestion contracts.
- A build is a place/version pair. A named release may group several builds and routine fixes.
- Sessions on an old server keep their original build attribution after a newer publish.
- Use comparable windows and show sample sizes, missing coverage and observed differences without causal claims.

Done when a publish followed by a bug fix can be inspected both separately and as a named release.

## 4. Implement one real journey and retention

- Stable first-seen player records that survive session cleanup; label them “first seen by Signal.”
- Explicit server-confirmed custom milestone events with bounded properties and deduplication.
- Ordered funnels with a documented observation window and denominator.
- UTC D1 retention with incomplete cohorts marked as maturing. Add D7 only after the same rules are verified.

Done when a real player journey can be followed from join to a selected goal and a later return, with tested counts.

## 5. Optional useful additions

- Purchase analytics integrated with the game's existing receipt handler, using stable transaction identifiers for deduplication.
- A lightweight personal digest after reliable real-data reports exist.
- Public portfolio walkthrough with fictional data, responsive screenshots and a short architecture case study.

## Portfolio evidence

Keep evidence concrete: architecture, contracts, migration strategy, tests, benchmark output, known failure cases and screenshots. Public demo visitors should use frontend fixtures, never a live dashboard token or real player records.

Résumé wording supported by the existing implementation:

> Built Signal, a full-stack game analytics application using React, TypeScript, Fastify, PostgreSQL and a Luau SDK; implemented transactional event ingestion, retry deduplication, SQL-based reporting and paginated session history.

> Added invite-only accounts and a multi-game registry with hashed, universe-scoped ingestion keys, scrypt password hashing and cookie sessions, covered by end-to-end API tests against PostgreSQL.

> Added checksummed database migrations, API/reporting tests, isolated PostgreSQL integration tests and a mocked SDK harness to verify delayed uploads, session lifecycle and failure handling.

Do not claim customer adoption, throughput improvements, active-play detection, AI insights, production-scale capacity or implemented funnels/retention without evidence. Add quantified results only after the corresponding benchmark or real usage is recorded.
