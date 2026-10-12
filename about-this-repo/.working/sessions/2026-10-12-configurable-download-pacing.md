# Configurable Download Pacing

## Requested Behavior and Delivery

Kevin requested a 30-second default between objects, custom fixed or random-range settings, independent swatch pacing and a pacing-disable option when starting a download with the default on.

Settings → Media capture now supports fixed/random object spacing and independent fixed/random/off swatch website spacing. Defaults are fixed 30 seconds for objects and fixed two seconds for catalog requests. Durations accept whole seconds from 1 to 3,600; random minimum cannot exceed maximum. Object delays are sampled once after completion into a durable nextPostAt, rather than resampled while polling. Existing eligible timestamps remain unchanged.

Capture starts, single/selected refresh and catalog imports expose Use download pacing, checked by default and reset after successfully starting a new download. Migration 0019 stores the capture-job override; catalog jobs store it in options. Disabled jobs skip their own deliberate object/collection or catalog-request pauses. Requests remain sequential, with local polling/processing overhead and source restriction stops preserved. Already pending duplicate jobs retain their original choice; cancel/requeue to change it.

## Verification

113 tests passed across 15 files, including fixed defaults, inclusive random bounds, invalid ranges, durable sampling, per-job pacing-off deadlines and default-enabled catalog options. Type checking, production build, documentation/link, formatting and documentation-hub checks passed. Preview migration applied; capture and catalog workers restarted with the new settings support.

Browser tests persisted random 10–60 seconds and swatch Off, verified after reload, then restored fixed 30 seconds and fixed two seconds. Verified the download checkbox starts checked and toggles off/on without starting source requests.

## Review State

Implemented; pending human review. Local worktree commit only.
