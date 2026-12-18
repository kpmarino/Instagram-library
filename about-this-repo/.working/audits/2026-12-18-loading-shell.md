# Initial Shell and Refresh Loading

## Request and Review State

Keily reported an unstyled refresh flash and required the core interface to appear first, with the gallery filling afterward. Implemented in the separate queue-recovery worktree. Assistant verification is recorded here; human review remains pending.

## Findings and Design

Applied the existing design-critique, design-system and frontend-app-builder refinement process. This is an existing-system loading fix, with no new concept image or change to navigation, palette, typography or content hierarchy.

The application previously depended on a stylesheet discovered through its side-effect import and the development SSR stylesheet handoff. Appearance effects applied defaults before server settings arrived. The initial authentication response also changed a gallery-effect dependency and repeated the same request. The initial two short loading bars and missing account/queue space caused avoidable layout changes when cards and controls appeared.

The root now emits a direct render-blocking stylesheet link and font preload; the duplicate synthetic development stylesheet is disabled. A deterministic inline script restores synchronized appearance before body paint. A responsive six-card skeleton, account placeholder and queue-shaped loading state preserve core interface geometry. Pending counts use loading values. The gallery effect depends on signed-out status rather than the unknown-to-authenticated transition. Owner data still loads through authorized APIs.

## Evidence

- Automated tests cover the server-rendered shell without gallery data, restored custom colors/accessibility flags, current system dark mode, malformed/blocked browser storage, invalid CSS values and unsaved settings previews. The initial function-serialization approach produced a real hydration mismatch because development server/client formatting differed; it was replaced with a fixed script literal.
- The built production server returned HTTP 200 with the responsive loading shell, one existing hashed CSS asset, a font preload and the appearance script before the body. The running development document likewise contains one stylesheet, `/src/styles.css`.
- A temporary loopback preview served that production HTML with application scripts and module preloads omitted, retaining only the appearance bootstrap. Browser/IAB showed the complete styled shell with zero application module scripts and no gallery data at desktop and 390 × 844 mobile sizes. Computed body styling confirmed the Geist family and actual semantic background. This demonstrates styling and shell layout independent of hydration/data completion.
- Before/after desktop and mobile references were saved temporarily and inspected with view_image. Inspected hierarchy, card proportions, token colors, typography, spacing, loading counts and responsive wrapping. The fully loaded interface retains its existing design; new visible copy is limited to loading states. Viewport overrides were reset.
- Live browser refresh checks verify the gallery fills after the shell and the saved appearance survives subsequent refreshes. Fresh desktop and mobile refreshes after the deterministic script correction produced no console warnings or hydration errors and retained one stylesheet. No physical-device, throttled-network filmstrip or universal timing claim is made. Browser performance timing APIs were unavailable in this browser's read-only evaluation surface.

A browser with no cached appearance initially follows its system theme until authoritative settings arrive. Appearance caching is an optimization, not authentication, and contains no owner identity or item content. Network/server latency can still delay the document or gallery; the shell does not wait for gallery data. Temporary preview services and screenshots are removed after verification.

Passed checks: npm test (248 tests across 32 files), npm run typecheck, npm run build, npm run docs:check, npm run format:check and git diff --check. See the [implemented contract](../../../docs/reference/reference-browser-library.md#initial-rendering-and-refresh).

## Follow-up: Unused Font Preload Warning

Keily reported Chrome's unused Latin Geist preload warning. The stylesheet already requests the same font URL; the optional explicit font preload was removed. The render-blocking stylesheet, pre-paint appearance and reserved loading shell are retained. Font subset loading is left to CSS and actual text usage. Earlier preload observations above describe the initial implementation; this follow-up supersedes that part of the design. Verification checks the final document for no font preload while retaining its stylesheet and styled shell. Human review remains pending.

Keily also reported Edge's native image lazy-loading intervention notice. The first gallery row (up to three previews) now loads eagerly with high fetch priority, while later previews retain native lazy loading to bound initial media requests. The browser may still report its informational notice for later images; it is not an application exception. Verification checks the first/later preview loading attributes and the retained styled shell. No browser warning suppression was added.
