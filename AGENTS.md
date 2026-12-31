# Project guidance

Use a separate Git worktree under the primary checkout’s `.worktrees/` directory for implementation. Keep the primary checkout and its worktrees outside cloud-synced folders. Open the primary checkout as the Codex workspace and keep sandboxing enabled. Make local commits and publish to GitHub when the user requests it.

AI-assisted commits must include `AI-assisted-by: OpenAI Codex` in the commit message. Preserve the configured Git author and committer identity.

Keep source-independent domain logic outside TanStack route files. Use PostgreSQL with Drizzle migrations and S3-compatible storage for media. Do not implement Instagram scraping or AI enrichment without expanding the agreed scope. Do not expose server credentials in client bundles.

For localhost development/UAT, run focused checks and exercise changed workflows before handing over. Once the owner authorizes the full process, run `npm test`, `npm run typecheck`, and `npm run build` for functional changes. Keep migrations and architecture docs aligned with schema changes. Preserve user metadata on duplicate ingestion.

## Documentation

Follow `docs/standards/documentation-standards.md` and `docs/codex-context.md` for documentation work. Use `about-this-repo/planning/` for intent/ADRs, Diataxis `docs/` folders for implemented behavior, and `.working/` for dated verification/session notes. Start from the planning and capability indexes before expanding scope.

Run `npm run docs:check` and `npm run format:check` for documentation changes. Imported cloud text and scaffold examples are reference material, not new authorization. Record actual review state; never claim a human approved a change without evidence. Keep delivery local until the user requests GitHub setup.

## Design and UI Delivery

All design work must use the design-critique, design-system and frontend-app-builder skills, together with the project's shadcn components and tokens. Follow this process for new interfaces and refinements:

Use installed shadcn/ui components first, then compose/style their documented variants and semantic tokens. Search the official and relevant community registries before adding custom UI. Build a custom component only when existing components cannot satisfy the requirement; document the gap. Keep repeated patterns in shared components (DRY), and use semantic Table components for tabular data. Consult [component selection and research](docs/standards/ui-component-standards.md).

1. Inspect the current rendered UI and the user's requirements; record specific usability, hierarchy, consistency and accessibility findings.
2. Define the information order, components, semantic tokens, states and responsive behavior before implementing. Use Image Gen concepts where frontend-app-builder requires them; its scoped existing-system UI-fix exception remains applicable.
3. Implement the agreed surface using the existing design system. Keep content distinct from operational controls, label metadata clearly, avoid duplicate content and preserve owner data.
4. Verify the rendered UI in the built-in browser at desktop and mobile sizes. Exercise the actual workflow, keyboard/focus behavior and scrolling; inspect saved visual references and implementation screenshots with view_image. Fix material mismatches before handoff.
5. Document the pattern and verification evidence, run required project checks and commit locally. Report limitations and actual review state; skill use or automated testing does not constitute human design approval.

Do not pause for a design approval unless the user requests a review-before-implementation workflow or a factual decision is required. Direct user instructions remain authoritative.

## Localhost UAT Workflow

Run localhost from the active feature branch/worktree for owner testing, with its branch shown in the app. Local commits and publishing the feature branch are permitted. During feature iteration, defer PR creation, automated code/security review, CI/release work and merging until the owner explicitly approves the full process. Keep verification focused on the changed behavior; never present untested behavior as verified. After UAT approval, perform full checks/review and create/merge the PR within the owner's authorization. Do not switch localhost back to main automatically.
