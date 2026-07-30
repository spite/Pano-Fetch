# Street View panorama fetcher.
Download equirectangular panorama from Street View directly from the Google Maps page.

Just go to maps.google.com, find a street view that you want to download and click the extension button. You can choose the quality from 1 (very low) to 5 (very high - might not be available for some locations). The extension will download the tiles and compose the equirectangular panorama and automatically download the final image.

## Requirements

Chrome 116 or later (Manifest V3, offscreen documents).

## Packaging a release

```bash
bash tools/package.sh
```

Writes `archive/Pano-Fetch-<version>.zip` for the Chrome Web Store. See
[STORE.md](STORE.md) for the listing text and permission justifications.

## Install from source

Load `src/` as an unpacked extension from `chrome://extensions` with Developer
mode enabled.

## Notes

Version 2.0 is a Manifest V3 rewrite. MV3 forbids remote code, so the extension
no longer loads the Google Maps JavaScript API; panorama metadata comes from the
same endpoint Google Maps itself uses. Photo spheres are supported alongside
Street View panoramas.

Google rate-limits tile downloads per client. Fetching several large panoramas
back to back may start returning errors; waiting a few minutes clears it.
