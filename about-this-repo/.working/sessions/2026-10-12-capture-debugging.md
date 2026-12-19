# Capture Debugging — 2026-10-12

## Request and Design Review

Keily requested admin diagnostics showing what was attempted before capture errors. The existing operation audit mixes unrelated events and exposes only a stop message; it does not explain candidate selection. Following design-critique, design-system and frontend-app-builder, the chosen scoped extension uses a named Administration section, local-only Refresh log, compact attempt summaries and intentional disclosures for ordered steps. Existing Button/Badge components and semantic Tailwind tokens apply. No new theme or generated concept is needed for this small extension within the existing system.

## Implementation

Source-independent trace types and limits live in the media domain. The public connector emits fetch, identity, selector, candidate and selection steps; the worker emits archive/storage/final steps and stores bounded JSON in the existing audit_events table outside its transaction. No migration, credentials, raw HTML, signed queries or automatic retries are introduced. Detailed traces cannot be reconstructed for historical attempts. Browser helper diagnostics and rendered normal capture remain separate outstanding work.

## Verification and Review

Automated verification includes cropped-only selection traces, signed URL redaction, bounded event counts and a PGlite failure proving trace persistence after rollback with no automatic retry. Final command and browser verification results are recorded after completion. Human review is pending; no claim of approval is made.

IAB verified Settings → Administration, local-only Refresh log and the existing paused queue stop reason without starting a capture. Desktop and 390×844 screenshots were inspected with view_image; mobile had no horizontal page overflow. Evidence: `/private/tmp/instagram-capture-debugging.png` and `/private/tmp/instagram-capture-debugging-mobile.png`. Populated trace rendering is covered by an SSR fixture test; no synthetic trace was inserted in the preview database.

The port-3001 Vite preview was verified by lsof (PID 59517, same worktree) and restarted as exec session 35935. Temporary port-3002 Vite session 90492 was stopped. The paused capture worker session 71900 remains running with its prior module until permission arrives to restart it, because earlier monitor instructions explicitly prohibited worker restarts. No queue resumption or Instagram request was initiated.

Final verification: 137 tests, typecheck, production build, docs:check, format:check and documentation-hub validation passed. Image dimension inspection reads metadata only and never resizes or crops downloaded bytes. Explicit crop rejection is distinguished from unsupported/invalid URLs.
