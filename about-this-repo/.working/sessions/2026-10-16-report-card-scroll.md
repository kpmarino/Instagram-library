# Report Card Scrolling Verification

- Date: 2026-10-16
- Status: Implemented and locally verified; human review pending.
- Scope: User clarified that the report card body should scroll beneath a static header.

The report summary and filter, selection and retry controls sit above one keyboard-focusable issue region capped at 60% of the dynamic viewport height. The surrounding activity history uses page scrolling. This supersedes the earlier report page-scrolling behavior recorded in the feature-flags session.

Desktop browser verification advanced the issue region from 0 to 985 pixels while the page stayed at 0 and the summary and controls stayed at 409.5 and 445.5 pixels. At a 390 × 844 mobile viewport, issue scrolling advanced from 985 to 1829 pixels while the page stayed at 506.5 and the summary and controls stayed at 86 and 122 pixels. Images showed 52 issues; Select all selected 52. Switching to Videos showed 43 and cleared selection. No retry was submitted.

Screenshots were saved and visually inspected in `/private/tmp/instagram-report-ui-2026-10-16/`: `card-scroll-final.png` and `card-scroll-mobile.png`. The temporary viewport override was reset afterward.

Validation: 181 tests passed; typecheck, production build, documentation checks and formatting checks passed.
