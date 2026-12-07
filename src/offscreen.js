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

const TOO_LARGE = "TOO_LARGE";

function friendlyError(e) {
  switch (e?.code) {
    case ErrorCodes.RATE_LIMITED:
      return "Google is rate limiting requests. Wait a few minutes and try again.";
    case ErrorCodes.ZERO_RESULTS:
      return "Google has no panorama for this location.";
    case ErrorCodes.INVALID_ZOOM:
      return "This panorama is not available at that size. Try a smaller one.";
    case ErrorCodes.NETWORK:
      return "Could not reach Google. Check your connection and try again.";
    case ErrorCodes.BAD_METADATA:
    case ErrorCodes.NEEDS_MAPS_URL:
      return "Google did not describe this panorama. Reload it in Maps.";
    case ErrorCodes.NO_IMAGE:
      if (e.status === 403) return "Google refused the image. Reload it in Maps.";
      if (e.status >= 400 && e.status < 500) return "This size is not available here. Try a smaller one.";
      return "Part of the image failed to download. Try again.";
    case TOO_LARGE:
      return "The image was too large to save. Try a smaller size.";
    default:
      return "Could not download this panorama.";
  }
}

async function load({ id, kind, tileBase }, zoom) {
  // Photo spheres are served from a different host, and the newer ones from a
  // media id carried in the page URL or reported by photometa.
  const isPhotoSphere = kind === "photo-sphere";
  const loader = isPhotoSphere
    ? new GooglePhotoSphereLoader()
    : new GoogleStreetViewLoader();

  loader.onProgress((value) => {
    job.progress = value;
    send({ type: "progress", value });
  });

  if (!isPhotoSphere) {
    await loader.load(id, zoom);
    return { canvas: loader.canvas, zoom };
  }

  // Photo spheres often have fewer than five sizes: past the top, use the largest there is.
  try {
    await loader.load(id, zoom, { tileBase });
    return { canvas: loader.canvas, zoom };
  } catch (e) {
    if (e?.code !== ErrorCodes.INVALID_ZOOM || !(e.maxZoom < zoom)) throw e;
    job.zoom = e.maxZoom;
    job.progress = 0;
    send({ type: "start", zoom: e.maxZoom });
    await loader.load(id, e.maxZoom, { tileBase });
    return { canvas: loader.canvas, zoom: e.maxZoom };
  }
}

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) return resolve(blob);
      const error = new Error("Could not encode the image.");
      error.code = TOO_LARGE;
      reject(error);
    }, "image/png");
  });
}

// Blob URLs handed to chrome.downloads, each kept until its download has ended.
const objectURLs = new Set();

function release(url) {
  if (objectURLs.delete(url)) URL.revokeObjectURL(url);
}

// The job in progress, if any. A second click while one panorama is still
// downloading would interleave progress reports and waste requests against a
// rate-limited endpoint; a popup opened mid-job asks for it to catch up.
let job = null;

async function run(pano, zoom) {
  job = { zoom, stage: "loading", progress: 0 };
  send({ type: "start", zoom });
  try {
    const result = await load(pano, zoom);
    job.stage = "encoding";
    send({ type: "encoding" });
    const blob = await toBlob(result.canvas);
    const url = URL.createObjectURL(blob);
    objectURLs.add(url);

    const safeId = String(pano.id).replace(/[^A-Za-z0-9_-]/g, "_");
    send({
      type: "result",
      url,
      filename: `panorama-${safeId}-${result.zoom}.png`,
      zoom: result.zoom,
      requested: zoom,
    });
  } catch (e) {
    console.error(e);
    send({ type: "error", message: friendlyError(e) });
  } finally {
    job = null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "offscreen") return false;

  switch (message.type) {
    case "load":
      // Answered at once, so the service worker knows the job was taken.
      if (job) {
        sendResponse({ accepted: false, busy: true });
      } else {
        sendResponse({ accepted: true });
        run(message.pano, message.zoom);
      }
      return false;

    case "status":
      sendResponse(job ? { busy: true, ...job } : { busy: false });
      return false;

    case "release":
      release(message.url);
      return false;
  }
  return false;
});

// The service worker waits for this before sending a job: createDocument can
// resolve before this listener is installed.
send({ type: "offscreenReady" });
