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

chrome.runtime.onMessage.addListener((message) => {
  if (message?.target !== "offscreen") return false;

  if (message.type === "revoke") {
    URL.revokeObjectURL(message.url);
    return false;
  }

  if (message.type === "load") {
    (async () => {
      try {
        const canvas = await load(message.pano, message.zoom);
        const blob = await toBlob(canvas);
        send({
          type: "result",
          url: URL.createObjectURL(blob),
          filename: `panorama-${message.pano.id}-${message.zoom}.png`,
        });
      } catch (e) {
        send({ type: "error", message: friendlyError(e), code: e?.code });
      }
    })();
  }

  return false;
});
