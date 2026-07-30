// Does the work the service worker cannot: a service worker has no DOM, so no
// canvas to stitch onto and no URL.createObjectURL to hand the result to
// chrome.downloads.
//
// No Google Maps API here either. MV3 forbids remote code, so the library
// reads panorama metadata from photometa instead.

import {
  GoogleStreetViewLoader,
  GooglePhotoSphereLoader,
  ErrorCodes,
} from "./libs/PanomNom.module.js";

function send(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

function friendlyError(e) {
  switch (e?.code) {
    case ErrorCodes.RATE_LIMITED:
      return "Google is rate limiting tile requests. Wait a few minutes and try again.";
    case ErrorCodes.ZERO_RESULTS:
      return "Google has no panorama for this location.";
    case ErrorCodes.INVALID_ZOOM:
      return "This panorama is not available at that size.";
    case ErrorCodes.NO_IMAGE:
      return "A tile failed to download. Try a smaller size.";
    default:
      return e?.message ?? "Could not download this panorama.";
  }
}

async function load({ id, kind, tileBase }, zoom) {
  // Photo spheres are served from a different host, and the newer ones only
  // from a media id carried in the page URL.
  const isPhotoSphere = kind === "photo-sphere";
  const loader = isPhotoSphere
    ? new GooglePhotoSphereLoader()
    : new GoogleStreetViewLoader();

  loader.onProgress((value) => send({ type: "progress", value }));

  if (isPhotoSphere) {
    await loader.load(id, zoom, { tileBase });
  } else {
    await loader.load(id, zoom);
  }

  return loader.canvas;
}

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      blob ? resolve(blob) : reject(new Error("Could not encode the image."));
    }, "image/png");
  });
}

// The blob URL of the previous panorama. It is released when the next one
// starts rather than when its download begins: chrome.downloads.download
// resolves as soon as the download starts, and revoking a blob URL that is
// still being read can abort it.
let lastObjectURL = null;

// A second click while one panorama is still downloading would interleave
// progress reports and waste requests against a rate-limited endpoint.
let busy = false;

chrome.runtime.onMessage.addListener((message) => {
  if (message?.target !== "offscreen") return false;
  if (message.type !== "load") return false;

  if (busy) {
    send({
      type: "error",
      message: "Already downloading a panorama. Wait for it to finish.",
    });
    return false;
  }

  (async () => {
    busy = true;
    try {
      if (lastObjectURL) {
        URL.revokeObjectURL(lastObjectURL);
        lastObjectURL = null;
      }

      const canvas = await load(message.pano, message.zoom);
      const blob = await toBlob(canvas);
      lastObjectURL = URL.createObjectURL(blob);

      send({
        type: "result",
        url: lastObjectURL,
        filename: `panorama-${message.pano.id}-${message.zoom}.png`,
      });
    } catch (e) {
      send({ type: "error", message: friendlyError(e), code: e?.code });
    } finally {
      busy = false;
    }
  })();

  return false;
});

// The service worker waits for this before sending a job: createDocument can
// resolve before this listener is installed.
send({ type: "offscreenReady" });
