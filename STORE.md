# Chrome Web Store submission

Notes and ready-to-paste answers for the developer dashboard. Update when the
extension's behaviour changes — the store asks these again on every submission
that touches permissions.

## Package

```bash
bash tools/package.sh
```

Produces `archive/Pano-Fetch-<version>.zip` with `manifest.json` at the root.
The script refuses to overwrite an existing archive, so bump `version` in
`src/manifest.json` first. The store also rejects a version that is not higher
than the published one.

## Listing

**Name:** Pano fetch

**Summary (132 max):** Street View panorama fetcher.

**Single purpose:**

> Downloads the Google Street View panorama or photo sphere shown in the
> current tab as a single equirectangular image.

**Category:** Photos

**Screenshots:** `about/snapshot1.jpg`, `about/snapshot2.jpg` (640x400, an
accepted size). They still show the current popup, though the surrounding
browser chrome is from an older Chrome.

## Permission justifications

The dashboard asks for one per permission. These describe what the code
actually does.

**tabs**

> Reads the URL of the active tab to detect whether it is showing a Street View
> panorama or photo sphere, and enables the toolbar button when it is. No page
> content is read or modified, and no content scripts are injected.

**downloads**

> Saves the assembled panorama image to the user's Downloads folder. This is the
> extension's only output.

**offscreen**

> A Manifest V3 service worker has no DOM, so it cannot draw image tiles onto a
> canvas or produce a downloadable file. The extension opens an offscreen
> document to assemble the panorama and hand the result to the downloads API.

**storage**

> Remembers which panorama the active tab is showing, using
> chrome.storage.session, so the state survives the service worker being
> suspended. Nothing is written to disk and nothing persists after the browser
> closes.

**Host permissions** (`*.google.com`, `*.ggpht.com`, `*.googleusercontent.com`)

> Downloads panorama metadata and image tiles directly from Google's servers.
> google.com serves the panorama metadata; ggpht.com and googleusercontent.com
> serve the image tiles that are stitched into the final picture.

## Privacy practices

**Data collected:** none. The extension does not collect, transmit, sell or
share any user data. There is no analytics, no telemetry and no remote server
of its own. The only network requests are to Google, for the metadata and tiles
of the panorama the user has explicitly asked to download.

**Remote code:** none. All JavaScript is contained in the package. Earlier
versions loaded the Google Maps JavaScript API from maps.google.com; that is
gone, both because Manifest V3 forbids it and because it is no longer needed.

**Privacy policy:** required by the dashboard even when nothing is collected.
A short page stating the above is enough.

## Before submitting

- [ ] `version` in `src/manifest.json` is higher than the published version
- [ ] `bash tools/package.sh` succeeds and lists `manifest.json` at the root
- [ ] The zip loads unpacked in Chrome and downloads a panorama
- [ ] A large panorama (zoom 5) downloads completely, not just a small one

## Known risk

This extension reads undocumented Google endpoints rather than a public API.
That is what it has always done, and it is how the panorama tiles are obtained
at all — but it is worth going in aware that review outcomes for extensions in
this category are not guaranteed, and that the endpoints can change without
notice regardless of the store.
