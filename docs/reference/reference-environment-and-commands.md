# Environment and Commands

## Environment Variables

| Variable              | Use                              | Requirement                                          |
| --------------------- | -------------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`        | PostgreSQL connection            | Required for persistence/migrations                  |
| `INGESTION_API_TOKEN` | Single-user capture bearer token | Required for API capture; example value fails closed |

`.env` is ignored; `.env.example` is committed. `OWNER_PASSWORD_HASH` is required for browser sessions; `npm run auth:setup` creates it and writes a private `.local-login` file. `npm run dev` loads server environment values from `.env` before starting Vite, preserving shell-provided overrides. `db:migrate` and `smoke:local` load `.env` if it exists, preserving shell-provided values. Production environment setup is not implemented.

## Commands

| Command                           | Effect                                            |
| --------------------------------- | ------------------------------------------------- |
| `npm ci`                          | Install locked dependencies                       |
| `npm run dev`                     | Loopback Vite server and capture worker           |
| `npm run build`                   | Build client and SSR artifacts                    |
| `npm test`                        | Unit/HTTP/embedded PostgreSQL integration tests   |
| `npm run typecheck`               | TypeScript validation                             |
| `npm run format` / `format:check` | Prettier formatting/check                         |
| `npm run db:generate`             | Generate Drizzle migration                        |
| `npm run db:migrate`              | Apply migrations using existing shell environment |
| `npm run docs:lint`               | Markdownlint, including agent/config docs         |
| `npm run docs:links`              | Local Markdown target validation                  |
| `npm run docs:check`              | Combined documentation checks                     |

`docker compose up -d` starts the local database. No production start/deploy command is selected yet.

## Local Runtime and CI

| Command                 | Effect                                                      |
| ----------------------- | ----------------------------------------------------------- |
| `npm run auth:setup`    | Preserve/configure owner login and a private local password |
| `npm run local:setup`   | Create private `.env` once with random capture token        |
| `npm run runtime:start` | Start Colima, preferring staged native tools if available   |
| `npm run db:up`         | Start/wait for shared `instagram-library` Compose database  |
| `npm run db:stop`       | Stop that Compose project without deleting data             |
| `npm run smoke:local`   | Real PostgreSQL and live API smoke on port 3101             |

The stable Compose project name keeps the database volume consistent across worktrees. CI runs the standard checks and smoke against a disposable PostgreSQL/pgvector service. It uses Node 24, read-only repository permissions, SHA-pinned actions and no production secrets.

## Unattended Capture Worker

After migrations and PostgreSQL/S3 startup, `npm run dev` starts the worker with the app. To start it separately, run `npm run capture:worker` from the same configured worktree. Keep the process running and computer awake. Duplicate workers exit; idle polling reads only local PostgreSQL. Queue state/cooldowns persist after restart. Restriction or storage failure pauses all work; inspect the stop reason and resolve the cause before manually resuming. See [Queue Reference](reference-capture-queue.md).

## Local Image Retry Diagnostics

`npm run capture:retry-images -- --job <run-uuid>` previews unresolved missing-image failures without modifying the database. Add `--apply` to create a paced retry job through the existing queue service. The command loads the worktree's `.env`, preserves existing shell values and closes its database pool. It requires local database access, retains prior media/reports, and never resumes a paused queue. Use `--help` for syntax without requiring a database. See [retry selection and operation](reference-capture-queue.md#retry-missing-images).

## Feature Environment Overrides

`LIBRARY_ENV` optionally selects `local`, `development`, `test` or `production`; otherwise `NODE_ENV` is used. An actual `NODE_ENV=production` always wins. Missing/unrecognized environments require login. Login bypass applies only to loopback requests in local/development; tests require login by default. `LIBRARY_AUTH_REQUIRED=true` forces sign-in testing; explicit false can enable bypass in a local test environment. Production and non-loopback authentication cannot be disabled.

`LIBRARY_FEATURE_READ_ONLY`, `LIBRARY_FEATURE_CAPTURE`, `LIBRARY_FEATURE_UPLOADS`, `LIBRARY_FEATURE_EDITING`, `LIBRARY_FEATURE_COLORS` and `LIBRARY_FEATURE_DEBUG_TOOLS` accept `true`, `false`, `1` or `0`. A supplied environment override locks that control in Administration. Other values are rejected. Environment overrides win over database overrides, then defaults. Read-only defaults off; content capabilities default on; debug tools default off in production and on in local/development/test. Restart the relevant process after changing environment values. Database overrides are read on requests and worker ticks. See [feature-control setup](../how-to/how-to-control-development-features.md).

## Rendered Capture Runtime and Test

`CAPTURE_BROWSER_CHANNEL` selects an installed Playwright Chromium browser channel for the capture worker; the default is `chrome`. `msedge` uses an installed Edge; `chromium` requires Playwright's Chromium installation. The browser runs headless with its sandbox enabled. It uses fresh contexts by default, or the explicitly enabled app-owned profile. No personal browser profile or remote-debugging connection is accepted by the worker. Browser startup failure pauses as a local failure rather than reverting to an initial-HTML capture.

`npm run test:render` exercises the actual renderer in Chrome against intercepted fixture pages. It verifies delayed JavaScript image insertion, exact signed-link byte downloads, render deadlines, deleted pages, access restriction, redirects, abort and cleanup without visiting Instagram or changing owner data. It requires the selected browser to be installed and allowed to launch by the host OS. `npm test` covers parser/policy and database integration without launching a browser. See the [queue contract](reference-capture-queue.md#rendered-page-acquisition).

## Carousel Timing Defaults

Normal worker carousel actions pause a random 6–10 seconds after each Next/Previous click. DOM polling and the inter-file CDN gap are one second; the image stable interval is one second and terminal-control settling is two seconds. Per-slide readiness is bounded to ten seconds, traversal to eight minutes and the source/storage operation to ten minutes. These defaults live in `src/domain/media/capture-timing.ts`; no environment flag disables navigation pacing. Tests can inject a pause recorder at the internal adapter boundary, and the browser smoke includes a real sampled navigation pause. Owner-configured post/collection pacing and restriction stops remain separate.

## Dedicated Capture Session

`npm run capture:login` pauses the configured queue and opens the dedicated native Instagram sign-in window. Close it after signing in; source eligibility is checked during capture. The local Settings → Media capture controls provide Open, Finish and mode selection. See [account setup](../how-to/how-to-use-signed-in-capture.md).

`CAPTURE_BROWSER_STATE_DIR` is server-only local storage configuration, defaulting to `.local-tools/capture-browser/` under the primary Git checkout (shared across worktrees). It must be a dedicated empty/app-owned directory; the Chrome profile is its `instagram-profile` child. Mode metadata and setup PID state contain no account credentials. Browser data stays private and ignored by Git.

`npm run test:capture-session` exercises real Chrome against intercepted account-gated fixtures and an isolated embedded database. It proves session persistence and bulk/queue recording without personal cookies, live account credentials or source requests. The existing browser regression scripts remain required when changing acquisition behavior.
