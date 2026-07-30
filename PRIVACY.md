# Privacy policy

_Pano fetch — Chrome extension. Last updated 30 July 2026._

## What this extension collects

Nothing.

Pano fetch does not collect, store, transmit, sell or share any personal
information. It has no server of its own, no account system, no analytics and
no telemetry.

## What it does with the pages you visit

When a tab is active, the extension reads that tab's URL to work out whether it
is showing a Google Street View panorama or photo sphere, and to extract the
panorama's identifier. This happens entirely on your own computer. The URL is
never sent anywhere, and it is not written to disk.

The identifier of the panorama in the current tab is held in
`chrome.storage.session` so the extension still knows what you are looking at
after Chrome suspends it in the background. That storage is cleared when you
close the browser.

The extension does not read or modify the contents of any page, and it does not
inject scripts into pages.

## Network requests

When you click a resolution in the extension's popup, it requests the metadata
and image tiles for that panorama directly from Google's servers
(`google.com`, `ggpht.com`, `googleusercontent.com`). Those requests are made
by your browser, to Google, and are subject to
[Google's privacy policy](https://policies.google.com/privacy).

No requests are made to anyone else, and none are made until you ask for a
download.

## The images you download

The assembled panorama is saved to your computer through Chrome's downloads
feature. It is not uploaded anywhere.

## Permissions

- **tabs** — read the active tab's URL to detect a panorama
- **downloads** — save the finished image to your Downloads folder
- **offscreen** — assemble the image, which a Manifest V3 service worker cannot do
- **storage** — remember the current panorama while the browser is open
- **host permissions** for Google's panorama and tile servers — fetch the imagery

## Changes

Any change to this policy will be published at the same address as this page.

## Contact

Jaume Sanchez — <https://www.clicktorelease.com> — [@thespite](https://twitter.com/thespite)
