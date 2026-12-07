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

**Summary (132 max):** Save Street View panoramas and photo spheres from Google Maps as one 360° image, up to 16384 × 8192.

The store takes the summary from `description` in `src/manifest.json`; keep the two the same.

**Description:**

```text
Pano fetch saves the Street View panorama or photo sphere you're looking at in Google Maps as one equirectangular image, the format 360° viewers, 3D and VR tools expect.

HOW IT WORKS
• Open a panorama or photo sphere in Google Maps. The Pano fetch button lights up.
• Click it and pick a size, from 1 (1024 × 512) to 5 (16384 × 8192, 134 megapixels).
• The stitched PNG is saved to your Downloads folder.

SIZES
Recent Street View imagery goes up to 16384 × 8192, and older panoramas to 13312 × 6656. Photo spheres are whatever size their photographer uploaded. When one has fewer sizes, size 5 saves the largest it has, and the popup tells you which size you got.

PRIVATE BY DESIGN
Pano fetch reads only the tab's address, and only contacts Google when you pick a size. No accounts, no analytics, nothing stored.

NEW IN 2.0.1
• A redesigned popup that follows your light or dark theme
• Reopening the popup mid-download shows its progress
• Size 5 works on photo spheres with fewer sizes
• Photo spheres load even from old Google Maps links

Built on PanomNom.js: https://github.com/spite/PanomNom.js
```

**Category:** Photos

**Screenshots:** `store/screenshot-1.png` to `store/screenshot-4.png` (1280x800).

**Small promo tile:** `store/promo-small-440x280.png`

**Marquee promo tile:** `store/promo-marquee-1400x560.png`

**Homepage URL:** https://spite.github.io/Pano-Fetch/

All of these images are rendered from `store/src/assets.html`, using real
panoramas in `store/src/img`:

```bash
python3 store/src/render.py
```

The same run copies the screenshots, the hero panorama and the viewer to the
landing page in `docs/` (`SITE` overrides where).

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

## Host permissions

> Panorama metadata and image tiles are fetched directly from Google's servers.
> www.google.com/maps/photometa returns the metadata describing a panorama's
> dimensions and tile layout; geo0.ggpht.com and lh3.ggpht.com serve Street View
> and photo sphere tiles. googleusercontent.com is needed for newer photo
> spheres, whose tiles are served from a media address that appears in the Google
> Maps page URL and is only known at the moment of the request, so it cannot be
> narrowed to a fixed subdomain. These requests are made only for the panorama
> the user has explicitly asked to download.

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

**Privacy policy URL:**

> https://spite.github.io/Pano-Fetch/privacy.html

[PRIVACY.md](PRIVACY.md) is the source text; the published page is
`docs/privacy.html`, served by GitHub Pages with the landing page. Keep the two in
step, and keep the URL reachable for as long as the extension is listed — a dead policy link is grounds for removal.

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
