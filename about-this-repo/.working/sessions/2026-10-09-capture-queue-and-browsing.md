# Capture Queue and Library Controls Verification

**Date:** 2026-10-09
**Source:** AI + Developer
**Review status:** Pending human review
**AI engine:** Codex

## Requested Scope

Direct requests: unattended collection downloads with explicit start and meaningful pauses, collection three-dot actions, numbered pages with ellipses and optional infinite scrolling. Work performed in `.worktrees/capture-queue`, branch `codex/capture-queue`, with sandboxing enabled and local delivery.

## Evidence

The public-page worker captured exposed media from the already-selected `swaggy_nailbox/p/DdpyCRfAWhg` post against local PostgreSQL/private S3. It used a disposable one-post collection/job, removed after verification. The post remains partial because full carousel completeness was not verified. Successful preview bytes remain archived; the existing owner/source metadata was preserved. The library contained 106 real items and two assets after the test. No other posts were fetched, no account cookies/private API were used, and no Instagram saves were modified.

The live library showed five pages for 106 items, six cards on page five and disabled Next. Infinite mode appended from 25 to 50 cards through both Load more and automatic scroll-boundary loading. Quick add preselected Nails; its menu exposed Rename, Quick add links, Move items, Pin and Delete collection. The delete dialog explicitly preserved posts/media; it was cancelled without deleting the real collection. Ellipsis ranges are covered by unit cases for first/middle/last pages of a twenty-page result.

Queue migrations 0002 and pinned migration 0003 were applied locally. Tests cover persistent completion-based cooldowns, one active collection, duplicate queue scopes, zero source calls while paused, metadata preservation, restriction/redirect checks, checksum storage and retention of successful files after partial storage failure. Collection move/delete tests preserve item/asset rows. Local media cleanup is limited to disposable verification groups/jobs; user links and archived files remain.

## Required Checks

`npm test` (56 tests), `npm run typecheck`, `npm run build`, `npm run docs:check`, `npm run format:check` and documentation-hub validation are required before the local commit. All passed on the final functional files; documentation-hub confirmed the expected scaffold is present.

## Limits

Public previews only; no complete carousel/private-session capture, Saved feed sync, AI enrichment or automatic Instagram unsaving. The worker must remain running and the computer awake. Pauses are activity limits and do not guarantee protection from restrictions. Any source/storage failure globally pauses work pending explicit review/resume. No GitHub push or human approval is claimed.
