# Engineering Quality and Security Review Backlog

**Project:** Instagram Library
**Owner:** Keily
**Status:** User-requested backlog addition; reviews not started
**Last Updated:** 2026-12-22

## Outcome and Scope

Make the app easier to understand, maintain and troubleshoot while reducing unnecessary code, dependencies and exposure to tampered packages. Review whether tests demonstrate the intended behavior and assess application security.

The user explicitly requested these additions to the accepted backlog. This document schedules future review work; it contains no audit findings, completed refactors or claim that the application is secure. The existing [collection, metadata and palette backlog](25_COLLECTION_SETTINGS_METADATA_AND_PALETTES.md) remains in effect. Functionality has first precedence, followed by UI and UX. Reviews support those priorities; broad refactoring must not delay unrelated functional delivery.

## Review Priorities and Relationship to Product Work

| Review order | Focus                                          | Why it comes first or next                                                                  |
| ------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1            | Defensive security                             | Identify concrete exposure and unsafe handling that can block affected work                 |
| 2            | Test assertion quality                         | Establish that checks detect the intended failures before changing behavior or dependencies |
| 3            | Dependency necessity and supply chain exposure | Reduce justified package exposure using evidence and reliable regression checks             |
| 4            | Maintainability and shared primitives          | Target demonstrated complexity, inefficiency or unsafe duplication                          |

These are review priorities, not authorization for an app-wide rewrite before feature work. Start with affected surfaces and high-impact findings. Confirmed security/data-preservation problems take precedence in their affected slice; routine cleanup follows the functionality → UI → UX product order.

## Rules for Discrete, Intentional Changes

- State the concrete problem and intended outcome for every code change. Bound the scope so it can be reviewed, verified and reverted independently; separate unrelated changes.
- Justify each refactor by an improvement in efficiency, complexity or safety. Record evidence or a concrete before/after case, tradeoffs and verification; avoid refactoring for its own sake.
- Consolidate duplicated components or patterns only when doing so improves those outcomes without obscuring intent or coupling unrelated features.
- Preserve behavior and owner data during refactors. Make any intended behavior change explicit and verify it separately.
- Apply these rules across features, UI/UX, dependency changes, tests and security remediation. Neither reducing lines nor reducing package/test counts is a success criterion on its own.

## Review Priority 1 — Defensive Security

- Review authentication and session handling, authorization of reads/mutations/media, development login bypass boundaries, input validation, output handling and exposure of secrets in bundles, responses or logs.
- Review URL retrieval and browser/capture boundaries, redirects and SSRF protections, file/media validation and resource limits, private S3 access, database access and migrations, workers and browser-helper trust boundaries.
- Review dependency/install/build/CI exposure alongside application code and runtime configuration. Include backup/export handling and future AI credential/data boundaries where relevant.
- Produce findings with severity, affected code/configuration, evidence, impact, remediation and verification. Record limitations and distinguish confirmed issues from hypotheses; avoid exposing credentials or private owner content in evidence.
- Keep review activity bounded to authorized local/fixture environments. External penetration testing and production changes require separate scope.

## Review Priority 2 — Test Assertion Quality

- Review the tests against actual requirements and failure modes. Check that assertions prove the intended outcome rather than mirroring implementation details, accepting an overly broad result or merely proving that a mock was called.
- Identify false confidence from mocks, fixtures, snapshots, swallowed errors, missing awaits and tests that would still pass if the relevant behavior were broken.
- Assess meaningful negative cases, boundaries, data preservation, authorization and integration coverage. Use focused fault injection or mutation checks where useful to demonstrate that an assertion detects the failure it claims to cover.
- Identify redundant, brittle or low-value tests and missing high-value assertions. Recommend keeping, strengthening, consolidating or removing tests based on behavior coverage and maintenance cost, not a target test count.
- Preserve distinct regression coverage when consolidating tests; record the requirement or real failure each important assertion protects.

## Review Priority 3 — Dependency Necessity, Placement and Supply Chain Exposure

- Inventory direct dependencies and the relevant transitive dependency chains. Trace actual use through app code, server runtime, workers, build tooling, tests, scripts and generated assets.
- Determine which installed packages reach the production client, production server or external runtime, and which are used only during development, build or testing. Absence from a client bundle does not by itself establish that a package is unused.
- Identify unused packages, duplicate capabilities and packages that belong in development dependencies. Assess whether development-only tools can move to a global installation or an isolated tool environment, as requested, and record the tradeoffs.
- Do not assume moving a tool globally reduces supply chain risk: include its remaining execution privileges, version control, reproducibility, CI compatibility and contributor setup in the recommendation. Keep project-required tooling reproducible; recommend a placement based on evidence.
- Review whether each dependency is truly needed. Compare keeping it with existing platform APIs, a small maintainable local implementation or removal. Include security, correctness, accessibility, compatibility and future maintenance costs; avoid replacing mature security-sensitive components with ad hoc code.
- Prefer changes that reduce unnecessary dependency and subdependency exposure and make failures easier to trace and fix locally. Evaluate dependency upgrades against local fixes where appropriate; do not equate fewer packages with a completed security review.
- Examine lockfile integrity, package provenance where available, installation scripts, resolution sources, update practices and controls against tampered packages. Verify current advisory and maintainer information when the review runs.

### Required Package Register

Document each direct package and material transitive risk or duplication finding. Include:

| Field                  | Required evidence                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Package and role       | Why it exists; direct dependency or transitive parent chain                         |
| Actual consumers       | Source files, scripts, configuration or generated assets using it                   |
| Execution scope        | Production client/server/worker, build, development, tests or unused                |
| Justification          | Required behavior and why the dependency is proportionate                           |
| Dependency cost        | Relevant subpackages, install-time execution and security/maintenance exposure      |
| Alternative            | Platform or local code approach, effort, limitations and tradeoffs                  |
| Placement and decision | Keep, move to development/global/isolated tooling, replace or remove; rationale     |
| Verification           | Checks proving removal/reclassification preserves required behavior and clean setup |

## Review Priority 4 — Maintainability, Shared Primitives and Intent-Driven UX

- Review code for compactness, complexity, maintenance cost and redundant patterns that perform substantially the same work. Favor readable, traceable code; fewer lines alone are not evidence of improvement.
- Identify React components that share structure and behavior but express different concepts. Assess shared components, primitives and composition so common interactions have one clear implementation while domain-specific intent remains explicit.
- Apply the same review to repeated validation, mutations, data transformations and state handling. Keep source-independent domain logic outside route files.
- Use intent-driven UX to assess whether controls and flows express what the owner is trying to accomplish, with consistent behavior across related surfaces.
- Document worthwhile consolidations and cases where an abstraction would add complexity or couple unrelated behaviors. Preserve owner data, accessibility and current workflows in any later refactor.

## Delivery Evidence and Follow-Up

The review should deliver a prioritized findings report, package register, test-to-behavior assessment and proposed refactor/remediation slices. Each recommendation should explain the problem, the smallest useful change, expected benefit, tradeoffs and verification.

Track confirmed security findings separately from maintainability preferences. Record remaining risk and follow-up decisions; a clean automated scan or passing tests do not establish comprehensive security.

Any implementation requires a separate request. Functional changes need `npm test`, `npm run typecheck` and `npm run build`, plus relevant focused checks. Dependency changes need clean-install, build and runtime verification appropriate to affected consumers. UI changes follow the project's required design skills and rendered workflow verification. Documentation changes need `npm run docs:check` and `npm run format:check`.
