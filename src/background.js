// MV3 service worker.
//
// Two constraints shape this file. A service worker has no DOM, so it cannot
// stitch tiles onto a canvas or mint a blob URL — that work happens in an
// offscreen document. And the worker is torn down when idle, so nothing may be
// kept in a module-level variable across events; the detected panorama lives in
// chrome.storage.session instead.

import { parsePanoURL } from "./libs/PanomNom.module.js";

const OFFSCREEN_PATH = "offscreen.html";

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
  if (info.url || info.status === "complete") checkActiveTab();
});
chrome.windows.onFocusChanged.addListener(() => checkActiveTab());
// The worker may start cold, after the tab it needs to describe already exists.
chrome.runtime.onStartup.addListener(() => checkActiveTab());
chrome.runtime.onInstalled.addListener(() => checkActiveTab());

// --- offscreen document ----------------------------------------------------

let creating = null;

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
}

// --- messaging -------------------------------------------------------------

function relayToPopup(message) {
  // The popup is often closed. Nobody listening is not an error.
  chrome.runtime.sendMessage(message).catch(() => {});
}

async function startDownload(zoom) {
  const pano = await getPano();
  if (!pano) {
    relayToPopup({ type: "error", message: "No panorama in the current tab." });
    return;
  }

  await ensureOffscreen();
  relayToPopup({ type: "start" });

  chrome.runtime.sendMessage({ target: "offscreen", type: "load", pano, zoom });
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

    case "progress":
      relayToPopup(message);
      return false;

    case "result":
      relayToPopup({ type: "preparingDownload" });
      chrome.downloads
        .download({ url: message.url, filename: message.filename })
        .then(() => relayToPopup({ type: "done" }))
        .catch((e) => relayToPopup({ type: "error", message: e.message }))
        .finally(() => {
          // Free the blob once the download has been handed off.
          chrome.runtime
            .sendMessage({ target: "offscreen", type: "revoke", url: message.url })
            .catch(() => {});
        });
      return false;

    case "error":
      relayToPopup(message);
      return false;
  }

  return false;
});

checkActiveTab();
