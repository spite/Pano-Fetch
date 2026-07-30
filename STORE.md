# Chrome Web Store submission

Ready-to-paste answers for the Privacy practices tab. The dashboard asks for
these again on every submission that touches permissions, so keep them in step
with the code.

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

**Category:** Photos

**Screenshots:** `about/snapshot1.jpg`, `about/snapshot2.jpg` (640x400, an
accepted size). They still show the current popup, though the surrounding
browser chrome is from an older Chrome.

---

## Single purpose description

> Pano fetch downloads the Google Street View panorama or photo sphere shown in
> the current tab and saves it as a single equirectangular image. That is its
> only function. It adds a toolbar button that becomes active when the open tab
> is showing a panorama; clicking it downloads that panorama at the resolution
> the user picks.

## tabs

> The extension reads the URL of the active tab to determine whether that tab is
> showing a Street View panorama or photo sphere, and to extract the panorama
> identifier from the URL. That identifier is what the image tiles are requested
> by. Only the URL is used: no page content is read or modified, and no content
> scripts are injected.

## downloads

> The extension's only output is an image file. Once the panorama tiles have
> been downloaded and stitched together, chrome.downloads saves the finished
> equirectangular image to the user's Downloads folder. It is invoked only in
> response to the user clicking a resolution in the popup.

## offscreen

> Assembling a panorama means drawing image tiles onto a canvas and encoding the
> result as a PNG. A Manifest V3 service worker has no DOM, so it has neither a
> canvas nor URL.createObjectURL and cannot do this work. The extension opens an
> offscreen document, with the BLOBS reason, to stitch the tiles and produce the
> image file, which is then passed to the downloads API.

## storage

> chrome.storage.session records which panorama the active tab is showing, so
> the popup still shows the correct state after the service worker has been
> suspended and restarted. It holds only the panorama identifier derived from
> the tab URL. Nothing is written to disk, and nothing survives closing the
> browser.

## Host permissions

> Panorama metadata and image tiles are fetched directly from Google's servers.
> www.google.com returns the metadata describing a panorama's dimensions and
> tile layout; ggpht.com and googleusercontent.com serve the individual image
> tiles that are stitched into the final picture. These requests are made only
> for the panorama the user has explicitly asked to download.

## Remote code

Answer **"No, I am not using remote code."** If a justification is still
required:

> All JavaScript the extension executes is contained in the package. No scripts
> are loaded from remote servers, and no code is evaluated from strings. Earlier
> versions loaded the Google Maps JavaScript API from maps.google.com; that has
> been removed, both because Manifest V3 forbids it and because it is no longer
> needed. The only network requests are for image tiles and metadata, never for
> code.

## Data usage certification

Declare that **no user data is collected**, and tick the compliance
certification. None of the disclosure categories apply: the extension has no
server of its own, no analytics and no telemetry, and sends nothing anywhere
except requests to Google for the panorama the user chose.

Note on the "web history" category: the extension does read the active tab's
URL, but only on the user's device and only to find a panorama identifier. It
is never transmitted or stored off-device, so it is not collected data.

A privacy policy URL is required by the dashboard even when nothing is
collected. [PRIVACY.md](PRIVACY.md) is the text; it needs a public home, since
this repository is private and GitHub Pages will not serve it. The simplest
option is a page in the public spite.github.io repository, giving a URL like
https://spite.github.io/pano-fetch/privacy.html — the URL must stay reachable
for as long as the extension is listed.

---

## Before submitting

- [ ] `version` in `src/manifest.json` is higher than the published version
- [ ] `bash tools/package.sh` succeeds and lists `manifest.json` at the root
- [ ] The zip loads unpacked in Chrome and downloads a panorama
- [ ] A large panorama (zoom 5) downloads completely, not just a small one

## Known risk

This extension reads undocumented Google endpoints rather than a public API.
That is what it has always done, and it is how the tiles are obtained at all,
but it is worth going in aware that review outcomes for extensions in this
category are not guaranteed, and that the endpoints can change without notice
regardless of the store.
