# Changelog

## Unreleased

### Added

- The library can filter incomplete posts or missing videos and queue downloads for the selection. The local video command accepts a collection name.
- Saved posts support multiple related links and can show one of them in Quick View.
- Gallery cards and post details have media sliders with playback for archived videos and navigation by button, arrow key, or swipe.
- Added a browser-tab icon and a missing-page screen with a link back to the library.
- Added a local batch command for downloading published video files for eligible saved posts.

### Changed

- Local app startup launches the capture worker after the server starts listening.
- Project documentation uses Keily as the owner’s preferred name.
- Media sliders show videos first and preserve capture order within each media type.
- Post details place saved metadata beside the media on wide screens and below it on smaller screens. Post edits and selected-file settings have explicit save actions.
- The gallery fits four cards per row starting at 1536 CSS pixels and five starting at 1792 CSS pixels.
