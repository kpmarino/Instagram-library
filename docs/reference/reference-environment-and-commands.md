# Environment and Commands

## Environment Variables

| Variable              | Use                              | Requirement                                          |
| --------------------- | -------------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`        | PostgreSQL connection            | Required for persistence/migrations                  |
| `INGESTION_API_TOKEN` | Single-user capture bearer token | Required for API capture; example value fails closed |

`.env` is ignored; `.env.example` is committed. `OWNER_PASSWORD_HASH` is required for browser sessions; `npm run auth:setup` creates it and writes a private `.local-login` file. Vite loads these three server-side keys for local development. `db:migrate` and `smoke:local` load `.env` if it exists, preserving shell-provided values. Production environment setup is not implemented.

## Commands

| Command                           | Effect                                            |
| --------------------------------- | ------------------------------------------------- |
| `npm ci`                          | Install locked dependencies                       |
| `npm run dev`                     | Loopback Vite server, port 3000                   |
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

Run `npm run capture:worker` from the same configured worktree as the app, after migrations and PostgreSQL/S3 startup. Keep the process running and computer awake. Duplicate workers exit; idle polling reads only local PostgreSQL. Queue state/cooldowns persist after restart. Restriction or storage failure pauses all work; inspect the stop reason and resolve the cause before manually resuming. See [Queue Reference](reference-capture-queue.md).

## Local Image Retry Diagnostics

`npm run capture:retry-images -- --job <run-uuid>` previews unresolved missing-image failures without modifying the database. Add `--apply` to create a paced retry job through the existing queue service. The command loads the worktree's `.env`, preserves existing shell values and closes its database pool. It requires local database access, retains prior media/reports, and never resumes a paused queue. Use `--help` for syntax without requiring a database. See [retry selection and operation](reference-capture-queue.md#retry-missing-images).
