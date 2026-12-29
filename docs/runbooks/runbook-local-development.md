# Local Development Troubleshooting

## Symptoms and Checks

| Symptom                   | Check                                                                | Recovery                                                       |
| ------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------- |
| Docker cannot connect     | `docker info`                                                        | Start your configured Docker runtime, then retry Compose       |
| Port 5432 busy            | `docker compose -p instagram-library ps` and local process inventory | Use an available local port consistently in Compose and `.env` |
| API returns 503           | Server token and database availability/migrations                    | Set a real token, start DB and apply migration                 |
| API returns 401           | Client Authorization header                                          | Use the configured token; do not print it in logs              |
| API returns 400/413/415   | Body/schema/content type                                             | Follow the API reference                                       |
| Missing vector extension  | PostgreSQL image/capability                                          | Use pgvector-capable runtime before migration                  |
| Git metadata write denied | Codex sandbox approval result                                        | Request scoped Git permission; keep development sandboxed      |

## Safe Recovery

Use `npm run db:stop` to stop the database without deleting its volume. Do not remove volumes, reset Git or overwrite user `.env` files as routine recovery.

## Verification

Run `npm test`, type check and build after functional fixes. The tests use embedded PostgreSQL; a successful suite does not demonstrate that the local Docker daemon or cloud runtime is healthy. Run `npm run smoke:local` against a dedicated PostgreSQL test database to exercise real HTTP imports and durable capture scheduling. It holds the worker advisory lock and refuses an already running capture worker; fixture URLs are never fetched.

## Escalation

Record exact error and redacted configuration in a dated working note. Do not paste tokens, connection credentials or private saved data into external issues.

## Colima Architecture Mismatch

If `colima start` reports Lima running under Rosetta, use `npm run runtime:start` in the local-testing checkout with staged native tools. The fallback is a compatible ARM64 runtime installation, not deleting the VM or database. Local staged binaries are ignored and do not replace system tools.

## Unattended Capture Worker

After migrations and PostgreSQL/S3 startup, `npm run dev` starts the worker with the app. To start it separately, run `npm run capture:worker` from the same configured worktree. Keep the process running and computer awake. Duplicate workers exit; idle polling reads only local PostgreSQL. Queue state/cooldowns persist after restart. Restriction or storage failure pauses all work; inspect the stop reason and resolve the cause before manually resuming. See [Queue Reference](../reference/reference-capture-queue.md).

Bulk add saves eligible Instagram links and durably queues media capture together. Its results report queued, already queued, disabled or review states. If a newly imported card stays Link only, check the media queue for a pause, active recording or access restriction. Add link and other record-only ingestion paths still require the existing collection or selected-post capture action.

When an agent starts the app inside a restricted macOS command sandbox, the web server can work while native Chrome cannot launch. Start `npm run dev` from a normal local terminal or with a narrowly approved native-process launch, keeping Chrome's own sandbox enabled. Verify a real queued capture and the worker's advisory lock, rather than treating HTTP 200 as proof that video capture works.

## Capture gallery and post viewer screenshots

Start the development server for the branch under review. Then run:

```bash
node scripts/test-library-sliders.mjs http://127.0.0.1:3000/ /tmp/library-slider-captures
```

The script uses local sample posts and media. It checks video playback, navigation by arrow and swipe, and the post editor’s cancel and save flows. It writes PNGs for the gallery, video and image slides, and the editor. Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome instead of Playwright Chromium.
