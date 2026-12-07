// MV3 service worker.
//
// A service worker has no DOM, so it cannot stitch tiles onto a canvas or mint
// a blob URL — that work happens in an offscreen document.
//
// The worker is also torn down when idle, so nothing may be kept in a
// module-level variable across events. Rather than cache the detected panorama
// somewhere that survives, it is read back from the active tab's URL whenever
// it is needed: that is the authoritative answer anyway, and it avoids storing
// anything at all.

import { parsePanoURL } from "./libs/PanomNom.module.js";

const OFFSCREEN_PATH = "offscreen.html";
const OFFSCREEN_READY_TIMEOUT = 3000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- detecting a panorama in the current tab -------------------------------

// Only Google Maps pages show panoramas: google.<tld>/maps/… or maps.google.<tld>.
function isMapsURL(url) {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (protocol !== "https:") return false;
    const tld = "(?:com|[a-z]{2}|co\\.[a-z]{2}|com\\.[a-z]{2})";
    if (new RegExp(`^maps\\.google\\.${tld}$`).test(hostname)) return true;
    return new RegExp(`^(?:www\\.)?google\\.${tld}$`).test(hostname) && pathname.startsWith("/maps");
  } catch {
    return false;
  }
}

function readPano(url) {
  if (!url || !isMapsURL(url)) return null;
  try {
    const { id, kind, tileBase } = parsePanoURL(url);
    return { id, kind, tileBase };
  } catch {
    // No panorama id in this URL: not an error, just an ordinary page.
    return null;
  }
}

async function activePano() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return readPano(tab?.url);
}

async function refreshIcon() {
  const pano = await activePano();
  await chrome.action.setIcon({
    path: pano ? "assets/icon.png" : "assets/appDisabledIcon.png",
  });
}

chrome.tabs.onActivated.addListener(() => refreshIcon());
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  // Background tabs navigating say nothing about the icon we should be showing.
  if (!tab.active) return;
  if (info.url || info.status === "complete") refreshIcon();
});
chrome.windows.onFocusChanged.addListener((windowId) => {
  // Focus leaving Chrome entirely should not blank the icon.
  if (windowId !== chrome.windows.WINDOW_ID_NONE) refreshIcon();
});
// The worker may start cold, after the tab it needs to describe already exists.
chrome.runtime.onStartup.addListener(() => refreshIcon());
chrome.runtime.onInstalled.addListener(() => refreshIcon());

// --- offscreen document ----------------------------------------------------

let creating = null;
let readyResolvers = [];

async function hasOffscreen() {
  // getContexts is Chrome 116+; fall back to the older probe.
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
    });
    return contexts.length > 0;
  }
  return chrome.offscreen.hasDocument?.() ?? false;
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;

  // createDocument resolves once the document loads, but the job message is
  // only safe to send once its listener is installed. The document says so.
  const ready = new Promise((resolve) => readyResolvers.push(resolve));

  // Concurrent calls must not both try to create it.
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_PATH,
        reasons: ["BLOBS"],
        justification:
          "Stitch panorama tiles onto a canvas and produce a downloadable image.",
      })
      .catch((e) => {
        // Losing a race to another caller is fine; the document exists either way.
        if (!/single offscreen/i.test(e.message)) throw e;
      })
      .finally(() => {
        creating = null;
      });
  }
  await creating;

  // Don't hang forever if the signal never arrives.
  await Promise.race([ready, sleep(OFFSCREEN_READY_TIMEOUT)]);
}

// --- messaging -------------------------------------------------------------

// sendMessage reaches every other extension context, so anything the offscreen
// document sends already arrives at the popup. Only messages that originate
// here need sending on.
function tellPopup(message) {
  // The popup is usually closed. Nobody listening is not an error.
  chrome.runtime.sendMessage(message).catch(() => {});
}

// The popup listens too but never answers, so only the offscreen document's
// reply counts. No reply means its listener is not installed yet.
async function sendJob(job) {
  try {
    return await chrome.runtime.sendMessage({ target: "offscreen", type: "load", ...job });
  } catch {
    return undefined;
  }
}

async function startDownload(zoom) {
  const pano = await activePano();
  if (!pano) {
    tellPopup({ type: "error", message: "No panorama in the current tab." });
    return;
  }

  await ensureOffscreen();

  let reply = await sendJob({ pano, zoom });
  if (!reply) {
    await sleep(500);
    reply = await sendJob({ pano, zoom });
  }

  if (reply?.busy) {
    tellPopup({ type: "busy" });
  } else if (!reply?.accepted) {
    tellPopup({ type: "error", message: "Could not start the download. Try again." });
  }
  // An accepted job reports its own start, progress and result.
}

async function saveResult({ url, filename, zoom, requested }) {
  tellPopup({ type: "preparingDownload" });
  try {
    await chrome.downloads.download({ url, filename });
    tellPopup({ type: "done", zoom, requested });
  } catch (e) {
    console.error(e);
    tellPopup({ type: "error", message: "Chrome could not save the image." });
    releaseBlob(url);
  }
}

function releaseBlob(url) {
  chrome.runtime
    .sendMessage({ target: "offscreen", type: "release", url })
    .catch(() => {});
}

// download() resolves when the download starts, and revoking a blob URL still
// being read can abort it, so the blob is released once the download ends for
// good: an interruption the user can resume still needs it.
chrome.downloads.onChanged.addListener(async ({ id, state }) => {
  if (state?.current !== "complete" && state?.current !== "interrupted") return;
  const [item] = await chrome.downloads.search({ id });
  if (item?.byExtensionId !== chrome.runtime.id || !item.url.startsWith("blob:")) return;
  if (item.state === "interrupted" && item.canResume) return;
  releaseBlob(item.url);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Messages addressed to the offscreen document are not ours to handle.
  if (message?.target === "offscreen") return false;

  switch (message?.type) {
    case "getState":
      activePano().then((pano) => sendResponse({ pano }));
      return true;

    case "download":
      startDownload(message.zoom).catch((e) => {
        console.error(e);
        tellPopup({ type: "error", message: "Could not start the download. Try again." });
      });
      return false;

    case "offscreenReady":
      readyResolvers.splice(0).forEach((resolve) => resolve());
      return false;

    case "result":
      saveResult(message);
      return false;
  }

  // start, progress, encoding and error are sent by the offscreen document and
  // reach the popup directly; relaying them here would deliver each one twice.
  return false;
});

refreshIcon();
