# Post Details Redesign and Standing Design Process

## Delivery

Applied design-critique, design-system and frontend-app-builder to Kevin’s explicit modal brief. The existing-system UI-fix exception avoided an unnecessary raster concept; the written audit and user-specified hierarchy formed the reference. The modal now starts with labelled author and adjacent Original post, shows the source description once, labels interactive hashtags, keeps saved/collection metadata together, and presents media ahead of settings. Capture status, completeness and upload tools sit in a collapsed Capture & uploads section.

The description has a bounded independent scroller. Header/footer stay outside the modal-body scroller. Per-media controls retain existing workflow, alt text, visibility and color-matching behavior. Distinct custom titles remain visible; automatically derived caption titles are suppressed visually. Owner data and source captions are unchanged.

AGENTS.md now requires the three-skill design process for all future design work: critique, system definition, implementation and browser/visual/accessibility verification. Approval pauses remain user-directed; automated verification is not human approval. The pattern is documented in the technical reference.

## Critique and Fidelity Ledger

| Comparison          | Original evidence                                                           | Final treatment and verification                                                                                 |
| ------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Attribution         | Author buried below repeated caption                                        | Labelled author in fixed header, source action beside it                                                         |
| Copy hierarchy      | Caption first line repeated in title and body; floating capture instruction | Caption once; distinct title only; operational copy moved into its controls                                      |
| Hashtags            | Unlabelled plain paragraph                                                  | Labelled buttons with grouped matching/similar menus; exact filter closes modal and selects the tag              |
| Operational content | Partial/archive messages and upload fields interleaved with post            | Separate collapsed Capture & uploads disclosure with labelled status/count                                       |
| Spacing/container   | Single overflowing grid with editing controls ahead of imagery              | Fixed header/footer, one body scroller, media before per-file settings                                           |
| Palette/typography  | Existing semantic neutral shadcn theme                                      | Same theme, fonts and component variants; no new decorative assets or colors                                     |
| Responsive behavior | Footer negative margins caused overflow in first QA pass                    | Margins reset for unpadded modal; 390×844 check showed scrollWidth equal to clientWidth                          |
| Caption scrolling   | Potential competing caption/body scroll                                     | Long existing 920-character caption tested: caption reached its 202-pixel scroll limit while body stayed at zero |

The allowed visible order is Author/source, optional distinct Title, Description, Hashtags, optional Your notes, Collections/Saved, Media, Capture & uploads. The removed copy is the duplicate caption title and floating capture instruction. No unrelated visible sections were added. Image Gen was intentionally omitted under the small existing-design-system exception; this is not a generated-concept fidelity claim.

## Verification

132 tests, typecheck and production build passed. Added real SSR regressions for duplicate caption titles and absent/custom metadata; Vitest now includes TSX tests and resolves the project alias so these tests run. Browser/IAB verified the hierarchy, disclosure placement, exact hashtag filtering, description overscroll containment and desktop/mobile rendering with no warnings/errors. QA discovered and fixed active tags missing from the limited facet list, and footer margins causing mobile overflow. The source action has link semantics and its expected post href; Escape dismissed the modal. The latest clarification separates normal image refresh, browser-assisted still/slide capture and video recording, with post type labelled in capture status. App-managed browser rendering remains requested, not implemented.

Original reference: `/private/tmp/instagram-details-before.png`. Final desktop: `/private/tmp/instagram-details-after.png`. Mobile: `/private/tmp/instagram-details-mobile-final.png`. The original and revised screenshots were directly inspected with view_image; no temporary QA route, seeded owner data or generated asset was added.

The port-3001 preview was restarted with the UI change after confirming its process belonged to this worktree and that the capture queue was paused. The worker and queue were not restarted/resumed; no source capture was initiated. The source queue remains paused because no uncropped public media was exposed. Temporary port-3002 QA is stopped before handoff. Human review pending; local delivery only.

Final native IAB review at 390×844 confirmed a 349-pixel modal, no horizontal page overflow and visible fixed Close footer. The verified mobile evidence is the final filename above; earlier interim captures were superseded.
