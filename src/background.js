// MV3 service worker.
//
// Two constraints shape this file. A service worker has no DOM, so it cannot
// stitch tiles onto a canvas or mint a blob URL — that work happens in an
// offscreen document. And the worker is torn down when idle, so nothing may be
// kept in a module-level variable across events; the detected panorama lives in
// chrome.storage.session instead.

import { parsePanoURL } from "./libs/PanomNom.module.js";

const OFFSCREEN_PATH = "offscreen.html";
const OFFSCREEN_READY_TIMEOUT = 3000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- detecting a panorama in the current tab -------------------------------

function readPano(url) {
  if (!url) return null;
  try {
    const { id, kind, tileBase } = parsePanoURL(url);
    return { id, kind, tileBase };
  } catch {
    // No panorama id in this URL: not an error, just an ordinary page.
    return null;
  }
}

async function setPano(pano) {
  await chrome.storage.session.set({ pano });
  await chrome.action.setIcon({
    path: pano ? "assets/icon.png" : "assets/appDisabledIcon.png",
  });
}

async function getPano() {
  const { pano } = await chrome.storage.session.get("pano");
  return pano ?? null;
}

async function checkActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await setPano(readPano(tab?.url));
}

chrome.tabs.onActivated.addListener(() => checkActiveTab());
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  // Background tabs navigating say nothing about the icon we should be showing.
  if (!tab.active) return;
  if (info.url || info.status === "complete") checkActiveTab();
});
chrome.windows.onFocusChanged.addListener((windowId) => {
  // Focus leaving Chrome entirely should not blank the icon.
  if (windowId !== chrome.windows.WINDOW_ID_NONE) checkActiveTab();
});
// The worker may start cold, after the tab it needs to describe already exists.
chrome.runtime.onStartup.addListener(() => checkActiveTab());
chrome.runtime.onInstalled.addListener(() => checkActiveTab());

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

async function startDownload(zoom) {
  const pano = await getPano();
  if (!pano) {
    tellPopup({ type: "error", message: "No panorama in the current tab." });
    return;
  }

  await ensureOffscreen();
  tellPopup({ type: "start" });

  chrome.runtime
    .sendMessage({ target: "offscreen", type: "load", pano, zoom })
    .catch(() => {
      tellPopup({
        type: "error",
        message: "Could not start the download. Try again.",
      });
    });
}

async function saveResult({ url, filename }) {
  tellPopup({ type: "preparingDownload" });
  try {
    await chrome.downloads.download({ url, filename });
    tellPopup({ type: "done" });
  } catch (e) {
    tellPopup({ type: "error", message: e.message });
  }
  // The blob is not revoked here. download() resolves when the download starts,
  // not when it finishes, and revoking a blob URL still being read can abort it.
  // The offscreen document releases it when the next panorama is loaded.
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Messages addressed to the offscreen document are not ours to handle.
  if (message?.target === "offscreen") return false;

  switch (message?.type) {
    case "getState":
      getPano().then((pano) => sendResponse({ pano }));
      return true;

    case "download":
      startDownload(message.zoom);
      return false;

    case "offscreenReady":
      readyResolvers.splice(0).forEach((resolve) => resolve());
      return false;

    case "result":
      saveResult(message);
      return false;
  }

  // progress and error are sent by the offscreen document and reach the popup
  // directly; relaying them here would deliver each one twice.
  return false;
});

checkActiveTab();
