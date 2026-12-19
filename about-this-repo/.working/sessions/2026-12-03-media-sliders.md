# Gallery and post media sliders

- **Date** 2026-12-03
- **Source** AI + Developer
- **Review status** Pending human review

The gallery cards and post viewer use the same media navigation. Videos appear before images, with capture order preserved within each type. The slider supports buttons, arrow keys, and touch swipes. Only the current slide mounts its media.

The post viewer places the slider beside the caption and saved metadata on desktop. On smaller screens the content stacks. The header opens the existing editor through an explicit Edit button. Capture and upload controls remain available under their disclosure, and media settings use an explicit save.

Type checking, 234 tests, the production build, and documentation and formatting checks passed. Access to the running app was denied, the separate dev server was blocked from binding a port, and the Playwright browser could not launch in the execution environment. The Playwright fixture and PNG capture workflow are documented in the [local development runbook](../../../docs/runbooks/runbook-local-development.md). Rendered verification and screenshot capture remain pending.
