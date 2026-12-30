# Dedicated Signed-In Capture Browser

## User Scope and Existing Findings

The owner explicitly requested a dedicated signed-in browser for bulk and queued
age/login-restricted videos, with committed changes and PR review. Signing into
the built-in browser had proved selected posts accessible, but the worker used a
separate fresh signed-out context. Import scheduling was already integrated by
PR 7; this change extends the existing capture runtime rather than adding another
import or media pipeline.

The previous Media capture page had pacing controls followed by the manual browser
helper guide; it offered no account setup/status. See [before](before.jpg).
The scoped existing-system UI exception in frontend-app-builder applies: reuse
the installed Field, Button and Alert compositions and semantic tokens. No Image
Gen concept, custom primitive, dependency or redesign was needed. Design-critique,
design-system and docs-writer practices are applied; none implies human approval.

## Information Order and States

Place Instagram capture account before pacing settings. Present purpose, current
profile mode, explicit Open/Finish actions, then queue/resume guidance. Preserve
the pacing and helper sections below. Mode controls save independently of pacing.

Distinguish checking/unavailable, isolated signed-out mode, an open setup window,
saved dedicated profile, and launch failure. A saved profile is not labelled as a
verified login. Buttons wrap on mobile, have explicit names and use existing
variants. Status changes are announced politely; errors use the existing Alert.
No account identity, cookie, token, profile path or debugging endpoint is returned
by the status API.

## Runtime and Security

Both browser-backed capture paths share the browser factory. Enabled profiles use
an app-owned persistent context with Chrome's sandbox on. Disabled/unconfigured
profiles use fresh contexts. Corrupt configuration and open/busy setup fail closed;
no account session is silently copied into another browser. Chrome's native
profile lock is authoritative for exclusive access.

Open setup pauses the queue. The CLI opens Instagram's login page for manual
sign-in, then saves only non-secret mode metadata after Chrome closes. Finish
signals only the exact child process owned by this server. Authentication,
same-origin protection, loopback/development gating and feature policy are enforced.
No schema migration or account credentials in application storage is introduced.

## Verification

An isolated PostgreSQL preview and empty temporary profile exercised Open, native
Chrome launch, Finish, persisted mode after reload, signed-out/saved mode toggles,
keyboard activation and mobile wrapping/scrolling. Its queue was verified paused;
the owner's database, queue and browser sessions were not changed by QA. No real
account credentials were entered in the test profile.

The real Chrome fixture script verifies persistent account cookies across browser
restarts, setup/capture exclusion, native profile contention, authenticated file
discovery, bulk → queue → video recording → archived checksum, independent decode,
expired-session restriction with queue pause and preservation of stored media,
and signed-out isolation. Native fixture sessions do not contact Instagram.

Unit/API coverage includes storage ownership/permissions, unrelated/symlink
rejection, corrupt/missing config, failed setup, local-only status, owner/Origin
checks, caller-path rejection, feature controls and denial in production.
Existing render/recording regression scripts and required project checks are run
before handoff; actual command results and PR review outcomes accompany delivery.

Completed checks: 311 tests across 39 files, typecheck, production build,
documentation lint/links, formatting and live PostgreSQL/API smoke checks passed.
The real-browser suites passed 25 rendering scenarios, 6 recording scenarios and
5 session-fixture capture sessions. The temporary QA server, database and empty
profile were removed after verification.

Desktop and 390 × 844 mobile screenshots are retained as [desktop](desktop.jpg)
and [mobile](mobile.jpg). Saved references and the baseline were inspected with
`view_image`. The dark QA theme is the inherited system theme; primary owner
preferences were not copied or changed. All new controls are reachable and the
existing settings hierarchy is preserved.

## Limits and Review State

Live eligible-account capture is unverified until the owner signs into the new
dedicated profile and a real restricted post is queued. The built-in browser's
existing login cannot substitute for that step. Existing byte/time limits and
source restrictions remain. No claim of human approval, account eligibility or
batch completeness is made. PR code/security review state is recorded in GitHub.
