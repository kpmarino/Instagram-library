# Photo Library, Collections and Bulk Filing

## Scope and Review State

Kevin directly requested a photo-library layout, collections and moves, optional caption hashtag filtering, a detail box on card hover, and collection creation during bulk link upload. Implemented in the separate `codex/collections` worktree with sandboxing enabled. Review status: Pending human review. No GitHub push or Instagram request was made for this feature.

## Delivery

- shadcn Card/HoverCard/NativeSelect compositions replace the table with a responsive photo grid and collection navigation.
- Create a collection in the library, move dialog or bulk dialog. Bulk creation automatically selects the new collection.
- Explicit Move replaces collection memberships atomically; Unfiled clears filing. Metadata and archived files stay intact.
- Each new bulk URL and selected membership commit together. Canonical duplicates retain their existing metadata and memberships.
- Caption hashtags are derived from stored captions on read, with exact case-insensitive filtering and per-post counts. Manual user tags stay separate.
- Hover/focus details and the touch/keyboard Details viewer show source information, filing, notes, saved date and capture state. Local images and video counts use authenticated archive storage.
- Existing schema and migrations are reused. Application collection names reject case-insensitive collisions under a transaction advisory lock; the database uniqueness constraint remains case-sensitive.

## Verification

- `npm test`: 47 tests passed, including five collection/auth/filter/bulk-preservation/atomic-move regression tests.
- `npm run typecheck` and `npm run build`: passed.
- `npm run docs:check`, `npm run format:check`, and documentation-hub scaffold validation: passed.
- In-app browser: created a disposable collection inside Bulk add, imported one fixture, filtered to it, created a destination during Move, and verified the old collection became empty and the destination count became one.
- Verified #nails filtering finds the real captured post, its archived image loads at 2160×2880, and Details shows the caption/media. Focus navigation opens the detail surface; the grid has no horizontal overflow at the current browser width.
- Removed only the named verification item and two verification collections. The original six saved items and one archived asset remain.
- Dev server runs from `.worktrees/collections` at `http://127.0.0.1:3000/`.

## Limits

Local collections do not synchronize Instagram Saved collections or unsave posts. Automatic Instagram capture remains unimplemented. Hashtag facets scan local captions and the picker lists the first 100 alphabetically. Collection rename/delete and bulk moves are not part of this delivery. Creating a collection commits immediately even if the user later cancels import.
