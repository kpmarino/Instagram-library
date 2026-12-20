# Bulk Link Blocks

## Request and Review State

Keily requested allowing more than 100 pasted links and dividing the list into 100-link blocks to queue. The existing 100-link restriction was in Bulk add, so that is the implemented surface. Work remains local in the separate queue-recovery worktree, pending human review.

## Design and Boundaries

Applied the existing design-critique, design-system and frontend-app-builder refinement workflow. The rendered Bulk add dialog served as the visual reference. Its 100-link hard stop required manual splitting and provided no combined progress or resumable block state. The same Dialog, Fields, Textarea, Buttons, Alert, Spinner and semantic tokens now support a larger paste, queued-block preview, progress, combined results and Resume import after a rejected request. Results render 100 rows at a time to avoid mounting thousands of DOM nodes. This existing-system interaction refinement does not require a new generated concept.

Client planning accepts 10,000 entries / 2,000,000 characters. Valid normalized URLs are queued in original order in blocks of at most 100. Invalid rows remain in the local report with original line numbers. Long URLs split earlier to honor the unchanged 20,000-character server bound and a 30,000-byte encoded-text budget inside the 32 KiB JSON request bound. Collection UUID/action framing fits within the reserved margin. Server authorization and validation remain unchanged.

The source-independent planner, checkpoint runner and report merging live outside route/UI files. Exactly one block request is in flight. Completed checkpoints are retained in the open dialog; a transport/HTTP failure stops later requests and Resume retries the uncertain block safely. Duplicate-safe persistence preserves existing notes, titles and memberships, including across blocks and uncertain-response retries. Individual link failures continue through the remaining queue and remain available through Retry failed links.

The UI explicitly says to keep the dialog open. This is not a new durable database job: closing/reloading discards unsent blocks and in-memory progress, while committed links remain saved. No media download, scraping, AI work or migration is introduced.

## Verification

Automated tests exercise 100/101/251 boundaries, 10,000-entry acceptance, oversized paste rejection, unchanged server bounds, Unicode/JSON request-size limits, invalid-line mapping, sequential execution, individual failure continuation, partial network interruption/resume, duplicates across blocks and preserved metadata, plus incomplete server-response rejection. All 257 tests passed, as did type checking and production build. Documentation/format checks and final browser observations are recorded with local delivery.

Live Browser/IAB acceptance used 201 repeated copies of an already-saved post URL plus one invalid line. The preview showed 202 entries, 201 valid, one invalid and three blocks. Import progressed from block 1/3 to 3 complete, with zero saved, 201 already saved, one invalid and zero failed. Result page two retained the invalid original line 101; the final page showed lines 201–202. Edit list restored the input. No new posts or media were created by that check.

Desktop and 390 × 844 mobile screenshots were saved and inspected with view_image against the original rendered reference. Inspected modal hierarchy, semantic sage/neutral palette, Geist typography, textarea/result scrolling, bounded report pages, control spacing and responsive wrapping. Mobile document width was 375 within the 390-pixel viewport. The intended copy additions describe block scheduling, limits, progress and resume; the title, collection picker and main Import links/View library actions remain. No new palette or navigation was introduced. Keyboard editing returns focus to Links after clearing the completed checkpoint. Viewport overrides were reset. No material visual mismatch was found in the scoped refinement.

Resume failure paths use injected transport tests rather than deliberately interrupting live writes. Passed checks: npm test (257 tests in 33 files), npm run typecheck, npm run build, npm run docs:check, npm run format:check and git diff --check. Temporary QA screenshots are removed after verification. Human review remains pending.
