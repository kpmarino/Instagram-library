# Planning Index

Planning records intent and decisions; technical references record implemented behavior.

| Document                                                 | Purpose                                      |
| -------------------------------------------------------- | -------------------------------------------- |
| [01 Problem and Goals](01_PROBLEM_GOALS.md)              | User problem and success criteria            |
| [02 Requirements](02_PRODUCT_REQUIREMENTS.md)            | Scope and origin/status of features          |
| [03 User Flows](03_USER_FLOWS.md)                        | Capture, browse, archive and import flows    |
| [04 Wireframes](04_WIREFRAMES.md)                        | Screen scope; design pending                 |
| [05 Design System](05_UI_DESIGN_SYSTEM.md)               | Tablet priorities; tokens pending            |
| [06 Data Model](06_DATA_MODEL.md)                        | Current model and future identity scope      |
| [07 Technical Specifications](07_TECH_SPECIFICATIONS.md) | Stack, boundaries, security and deployment   |
| [08 Implementation Plan](08_IMPLEMENTATION_PLAN.md)      | Phases and acceptance gates                  |
| [09 API Design](09_API_DESIGN.md)                        | REST capture and future mutation conventions |
| [10 Security Design](10_SECURITY_AUTH_DESIGN.md)         | Current token and future sessions            |
| [11 Migration](11_MIGRATION_STRATEGY.md)                 | Cloud-context consolidation boundary         |
| [12 Capabilities](12_CAPABILITY_INVENTORY.md)            | Implemented versus planned features          |

- [13 Personal Archive Capture](13_PERSONAL_ARCHIVE_CAPTURE.md): user constraints and proposed retrieval acceptance gates.

- [14 Instagram Acquisition Options](14_INSTAGRAM_ACQUISITION_OPTIONS.md): verified alternatives and unresolved source access.

## Decisions

- [ADR 001: TanStack Start](ADR-001-tanstack-start.md)
- [ADR 002: SavedItem](ADR-002-saved-item.md)
- [ADR 003: Media Storage](ADR-003-media-storage.md)
- [ADR 004: Capture API](ADR-004-capture-api.md)
- [Cloud Context Reconciliation](discussions/cloud-context-reconciliation.md)

`ADR_TEMPLATE.md` is intentionally retained as a reusable template. Draft plans do not grant authority to deploy, configure providers or send messages.

- [Owner Sessions and shadcn/ui](ADR-005-owner-session-and-shadcn.md) — implementation decision; pending human review.

- [15 Capture Queue and Library Controls](15_CAPTURE_QUEUE_AND_LIBRARY_CONTROLS.md): directly requested unattended previews, collection menus and browsing modes.

- [16 Color Workspace Requirements](16_COLOR_WORKSPACE_REQUIREMENTS.md): direct feature expansion and delivery/input boundaries.
- [17 Color Workspace Design](17_COLOR_WORKSPACE_DESIGN.md): gallery, color studio, settings and governance.
- [18 Instagram Video Review](18_INSTAGRAM_VIDEO_REVIEW.md): analysis and options only; implementation awaits review.

- [ADR 006: Color Workspace](ADR-006-color-workspace.md) — implementation decision; pending human review.

- [Library UI and Color Sets](19_LIBRARY_UI_AND_COLOR_SETS.md) — user-directed refinement and website import boundary.

- [Automatic Catalog Imports](20_AUTOMATIC_CATALOG_IMPORTS.md) — all-collections default and configurable listing/detail images.

- [Swatch Collections and Capture Metadata](21_SWATCH_COLLECTIONS_AND_CAPTURE_METADATA.md) — separate color reference lifecycle and verified source mapping.
- [Instagram Video Capture Options](22_INSTAGRAM_VIDEO_CAPTURE_OPTIONS.md) — observed blob player and review-only recording alternatives.

- [Browser Capture and Recording](23_BROWSER_CAPTURE_AND_RECORDING.md) — accepted manual recording, single-post carousel traversal and live local testing.

- [24 Capture Queue Recovery and Manual Control](24_CAPTURE_QUEUE_RECOVERY_AND_MANUAL_CONTROL.md): requirements/design for implemented direct cancellation, continue-and-report, video recovery/filtering and manual pacing overrides.

- [25 Collection Settings, Metadata and Palettes](25_COLLECTION_SETTINGS_METADATA_AND_PALETTES.md): accepted backlog for scoped settings, typed metadata, filters, bulk editing, palette purpose and optional advanced color analysis.

- [26 Engineering Quality and Security Review](26_ENGINEERING_QUALITY_AND_SECURITY_REVIEW.md): requested backlog for maintainability, shared primitives, intent-driven UX, dependency justification and placement, assertion quality and defensive security review.
