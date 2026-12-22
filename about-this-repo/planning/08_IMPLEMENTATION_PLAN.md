# Implementation Plan

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft
**Last Updated:** 2026-10-09

## Executive Summary

Use small reviewable phases. Foundation is complete; the product is not released.

## Implementation Approach

Separate Git worktrees, sandboxed development, local commits. Use concrete acceptance criteria, not speculative calendar promises.

## Phases and Milestones

| Phase | Work                                          | Exit Criteria                                          | Status                |
| ----- | --------------------------------------------- | ------------------------------------------------------ | --------------------- |
| 0     | TanStack/schema/API foundation                | Tests, type check, build and schema verification       | Complete at `e045ece` |
| 1     | Documentation and cloud-context consolidation | Filled planning docs, links and lint valid             | Complete in PR #1     |
| 2     | Real database/runtime and session auth        | Container smoke, private sessions, token lifecycle     | Planned               |
| 3     | Tablet library/detail/capture                 | Save, browse, annotate and find on iPad/desktop        | Planned               |
| 4     | PWA, Shortcut and export import               | Device capture and duplicate-safe import verified      | Planned               |
| 5     | Archive queue/S3 and portable export          | Hash-verified assets, accurate failure states, restore | Planned               |
| 6     | AI/semantic search                            | Opt-in provenance-preserving enrichment                | Deferred              |

## Detailed Timeline

No dates assigned. Auth precedes private mutation UI; storage/retry design precedes archive jobs; export restore needs a stable data/asset manifest.

## Resource Plan

Owner: Keily. Modest cloud/API costs are acceptable; budget and providers are undecided.

## Technical Work Breakdown

Follow phase exit criteria. Do not make the documentation task an implicit authorization to implement all later features.

## Dependencies

Actual export sample, real device testing, identity/runtime/storage selection and real PostgreSQL verification.

## Risk Management

Keep source availability separate from archive availability. Make imports repeatable and jobs retryable. Revalidate platform/API research before implementation.

## Quality Assurance

Functional changes require tests/type check/build. Documentation requires lint, local-link validation and scaffold validation. Record limitations explicitly.

## Deployment Strategy

No public deployment or GitHub setup in this task. Future deployment requires auth, secret storage, backup/restore and worker operation checks.

## Communication Plan

Update the capability inventory and roadmap when a phase is complete. Record decisions in ADRs and working notes.

## Post-Launch

Review finding/capture usability, archive success, cost and restore behavior after a usable release exists.

## Change Control

Mark new product proposals as draft until accepted. Record scope changes before implementing provider-dependent features.

## Appendix

[Requirements](02_PRODUCT_REQUIREMENTS.md).

## Local Verification and CI Slice

The next authorized slice adds real-container/API smoke testing, repeatable private local setup and GitHub CI. Owner session auth and the responsive save/browse/edit workflow are now implemented on codex/library-ui for review. Physical-device testing remains pending. GitHub is connected and PR #1 is merged; production deployment is still out of scope.

## Browser Workflow Slice

The continued-build request authorizes owner login, capture, browse, literal substring search and title/notes editing, using shadcn/ui as the default component system. Local runtime and UI work remain reviewable in separate stacked branches. Token-management UI, offline PWA, imports, media and AI remain outside this slice.

## Bulk Paste Scope

Keily explicitly requested bulk link addition to use URLs extracted with an external AI tool. Implement paste-only batches, bounded input, per-entry outcomes and duplicate-safe retries within the existing private library. External AI integration, source scraping, metadata extraction, export-file import and media retrieval are not part of this request. Implementation is pending human review.

## Collection Settings, Metadata and Palettes Backlog

The December 20 user request adds collection settings, global inheritance, typed custom metadata and filters, improved bulk editing, palette purpose/associations, post palettes and code-based image/video color analysis with optional advanced AI. See [the requirements brief](25_COLLECTION_SETTINGS_METADATA_AND_PALETTES.md) for the accepted sequence and required verification evidence. The user accepted this as the current backlog, open to later additions, and then requested work begin. The settings/typed-definition foundation is implemented locally for review; subsequent slices follow the same priorities and discrete-change rules.

## Engineering Quality and Security Review Backlog

The user requested maintainability, dependency/supply-chain, test-quality and defensive security reviews. Deliver a prioritized findings report, package justification/alternatives register and proposed refactor/remediation slices, as specified in [the review backlog](26_ENGINEERING_QUALITY_AND_SECURITY_REVIEW.md). Review priority is security → test assertion quality → dependency necessity/exposure → maintainability/shared patterns, supporting the functionality → UI → UX product order. This backlog addition does not start the reviews or authorize implementation.

## Backlog Execution Rules

Functionality is the first priority, followed by UI and UX. Include the UI/UX necessary for each usable feature slice, then pursue broader refinements. Every code change must have discrete scope, explicit intent and relevant verification. A refactor must improve efficiency, complexity or safety; avoid unrelated cleanup and refactoring for its own sake. The grouped feature backlog and prioritized review backlog own the detailed requirements.
