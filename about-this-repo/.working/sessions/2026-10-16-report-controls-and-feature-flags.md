# Report Controls and Development Feature Flags

## Requests and Design Findings

The owner requested removal of nested report scrolling, a stationary report header, Select all and image/video filters. The subsequent request adds development login bypass with a full-login test override, useful debug/testing flags and admin control over global capabilities. A clarification about separate accounts received no answer during implementation; the delivered controls apply globally to the existing single-owner installation. Separate admin/member accounts are not implemented.

Applied design-critique, design-system and frontend-app-builder using its small existing-system UI exception; no new Image Gen concept was needed. The rendered baseline showed two nested vertical scrollers and a report squeezed into a narrow table cell. Information order is now run metadata, full-width report summary, sticky filter/selection/retry controls, then issues. Existing shadcn buttons, checkboxes, native selects, semantic background/border/muted text tokens and typography are retained. Type-filter changes clear selection; retry is a distinct action. Unknown evidence is not labelled as image, and mixed posts appear in both image/video filters.

## Delivery

Activity and current-log reports use page scrolling; activity report rows span the table width. The activity card/table wrappers permit viewport sticky positioning. The summary sticks at 0 pixels and controls at 36 pixels. Type classification combines stored content type/classification, retained video evidence and video recovery. Select all excludes successful/resolved issues and is limited to the current filter.

Feature resolution is centralized outside routes. Loopback local/development requests bypass owner login by default; explicit `LIBRARY_AUTH_REQUIRED=true` enables full sign-in testing. Tests default to authentication required. Production, unknown environments and non-loopback requests cannot use the bypass. Ingestion bearer tokens and browser pairing remain required. Local setup and the existing ignored local environment identify `LIBRARY_ENV=local` so workers share development defaults. The dev command loads all server environment settings before starting Vite.

Migration 0023 adds only `app_settings.feature_flags`. Administration stores global read-only, capture/retry, upload, editing, color and debug overrides independently of owner preferences/AI settings. Strict boolean inputs reject authentication overrides. Environment overrides lock corresponding controls and win over stored policy. Server APIs, bearer ingestion, media upload, local retry tooling and capture/catalog workers enforce capabilities. Debug-off stops subsequent detailed capture traces and hides their admin access. Existing in-flight work may finish; no queue state is reset by a policy change.

## Verification and Fidelity Ledger

- Existing reference: `/private/tmp/instagram-report-ui-2026-10-16/before-desktop.png`. After screenshots are saved alongside it. The baseline and implementation screenshots were inspected using `view_image`; these are local verification artifacts rather than committed owner-data snapshots.
- Layout: narrow report cell replaced with a full-width table row; repeated nested vertical scroll areas removed.
- Scroll: actual page scrolling reached `scrollY=985`; report summary stayed at 0 and controls at 36 pixels. No auto/scroll/hidden vertical-overflow ancestor remained.
- Interaction: image filter showed 52 issues; Select all selected 52. Switching to Videos showed 43 with zero selected; Select all then selected 43. No Retry action was invoked.
- Responsive behavior: desktop and a 390×844 mobile viewport were checked. Controls wrap within the page width; no horizontal document overflow was observed. Keyboard-accessible native filters and labelled checkboxes retain focus styles.
- Design system: typography, sage palette, borders, radii and existing button/checkbox/select controls match the baseline. New copy is limited to requested report and capability controls. No imagery or unrelated navigation changes were introduced.
- Authentication: anonymous local default endpoint returned 200; a separate temporary dev server with the full-login override returned 401 without a cookie and was stopped afterward. Production guard and origin checks are covered by integration tests.
- Administration: browser Save disabled editing; an actual local API edit request returned 403 before validation/persistence. The override was restored to the original empty default set after testing. These two setting changes remain in the audit history. No owner content was edited.
- 181 tests pass across 24 files; typecheck and production build pass. Tests cover read-only enforcement on APIs, uploads, bearer ingestion and both workers, feature persistence, environment precedence, production authentication and disabled detailed tracing.
- Documentation, formatting and Git whitespace checks pass. The additive migration applied successfully against local PostgreSQL. The existing 12 completed and two cancelled capture jobs remain unchanged; no retry or source capture was started.

## Runtime and Review

The preview and the known idle capture worker are restarted on the updated source/configuration. The temporary authentication-test server is stopped. No production deployment or GitHub changes are requested. Local commits and automated design/functional verification do not constitute human approval; review remains pending.
