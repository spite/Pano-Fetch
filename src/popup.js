// MV3 popup.
//
// There is no background page to reach into any more: chrome.extension
// .getBackgroundPage() does not exist, and the service worker may not even be
// running. State comes over messaging instead.

const $ = (id) => document.getElementById(id);
let buttons = [];

function setStatus(text, kind = "") {
  const status = $("status");
  status.textContent = text;
  status.className = kind;
}

// Determinate while tiles download; indeterminate while the image is encoded and saved.
function setProgress(value) {
  const track = $("track");
  track.hidden = value === null;
  track.classList.toggle("indeterminate", value === "busy");
  if (typeof value === "number") {
    $("bar").style.width = `${value}%`;
    track.setAttribute("aria-valuenow", Math.round(value));
  } else {
    $("bar").style.width = "";
    track.removeAttribute("aria-valuenow");
  }
}

// While a panorama downloads, the buttons are disabled and the size in progress is marked.
function setBusy(busy, zoom) {
  for (const b of buttons) {
    b.disabled = busy;
    b.classList.toggle("active", busy && Number(b.dataset.zoom) === zoom);
  }
}

let activeZoom = null;

function showLoading(zoom, progress) {
  activeZoom = zoom ?? activeZoom;
  setBusy(true, activeZoom);
  setProgress(progress);
  setStatus(`Downloading size ${activeZoom}… ${Math.round(progress)}%`);
}

function showEncoding() {
  setBusy(true, activeZoom);
  setProgress("busy");
  setStatus("Preparing the image…");
}

chrome.runtime.onMessage.addListener((msg) => {
  switch (msg?.type) {
    case "start":
      showLoading(msg.zoom, 0);
      break;
    case "progress":
      showLoading(null, msg.value);
      break;
    case "encoding":
    case "preparingDownload":
      showEncoding();
      break;
    case "done":
      setBusy(false);
      setProgress(null);
      setStatus(
        msg.zoom < msg.requested
          ? `Saved at size ${msg.zoom}, the largest this photo sphere has.`
          : "Saved to your Downloads folder.",
        "done"
      );
      break;
    case "busy":
      // A job already running reports its own progress; this popup just missed its start.
      setBusy(true, activeZoom);
      if ($("track").hidden) setStatus("Already downloading a panorama. Wait for it to finish.");
      break;
    case "error":
      setBusy(false);
      setProgress(null);
      setStatus(msg.message || "Could not download this panorama.", "error");
      break;
  }
  return false;
});

// The offscreen document answers if a download is running; nobody answering means none is.
async function jobStatus() {
  try {
    return (await chrome.runtime.sendMessage({ target: "offscreen", type: "status" })) ?? null;
  } catch {
    return null;
  }
}

async function init() {
  buttons = [...document.querySelectorAll(".sizes button")];
  for (const b of buttons) {
    b.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "download", zoom: Number(b.dataset.zoom) }).catch(() => {});
    });
  }

  // Inline handlers are not allowed under the MV3 content security policy.
  for (const link of document.querySelectorAll("a.external")) {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.tabs.create({ active: true, url: link.href });
    });
  }

  const [{ pano } = {}, job] = await Promise.all([
    chrome.runtime.sendMessage({ type: "getState" }).catch(() => ({})),
    jobStatus(),
  ]);

  if (!pano) {
    $("icon").src = "assets/appDisabledIcon.png";
    $("kind").textContent = "Nothing to download here";
    $("none").hidden = false;
    return;
  }

  $("kind").textContent = pano.kind === "photo-sphere" ? "Photo sphere" : "Street View panorama";
  $("panel").hidden = false;

  if (job?.busy) {
    if (job.stage === "encoding") {
      activeZoom = job.zoom;
      showEncoding();
    } else {
      showLoading(job.zoom, job.progress);
    }
  }
}

document.addEventListener("DOMContentLoaded", init);
