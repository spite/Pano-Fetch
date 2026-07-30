// MV3 popup.
//
// There is no background page to reach into any more: chrome.extension
// .getBackgroundPage() does not exist, and the service worker may not even be
// running. State comes over messaging instead.

let preloader, bar, downloadPanel, errorPanel, errorText, preparing, done;

function setProgress(progress) {
  showProgress(true);
  bar.style.width = ((preloader.clientWidth - 6) * progress) / 100 + "px";
}

function showProgress(show) {
  preloader.style.opacity = show ? 1 : 0;
  preloader.style.display = show ? "block" : "none";
}

function showError(message) {
  downloadPanel.style.display = "none";
  errorPanel.style.display = "block";
  downloadPanel.style.opacity = 0;
  errorPanel.style.opacity = 1;
  if (message) errorText.textContent = message;
}

chrome.runtime.onMessage.addListener((msg) => {
  switch (msg?.type) {
    case "start":
      preparing.style.opacity = 0;
      done.style.opacity = 0;
      setProgress(0);
      break;
    case "progress":
      setProgress(msg.value);
      break;
    case "preparingDownload":
      showProgress(false);
      preparing.style.opacity = 1;
      done.style.opacity = 0;
      break;
    case "done":
      preparing.style.opacity = 0;
      done.style.opacity = 1;
      break;
    case "error":
      showProgress(false);
      preparing.style.opacity = 0;
      showError(msg.message);
      break;
  }
  return false;
});

function prepareDownloadLinks() {
  const ul = document.getElementById("links");
  ul.textContent = "";

  for (let zoom = 1; zoom < 6; zoom++) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "button";
    if (zoom === 1) a.classList.add("left");
    else if (zoom === 5) a.classList.add("right");
    else a.classList.add("middle");

    a.textContent = zoom;
    a.setAttribute("href", "#");
    a.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.runtime.sendMessage({ type: "download", zoom });
    });

    li.appendChild(a);
    ul.appendChild(li);
  }

  downloadPanel.style.opacity = 1;
  errorPanel.style.opacity = 0;
}

async function check() {
  const { pano } = (await chrome.runtime.sendMessage({ type: "getState" })) ?? {};

  if (pano) {
    downloadPanel.style.display = "block";
    errorPanel.style.display = "none";
    prepareDownloadLinks();
  } else {
    showError();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Inline handlers are not allowed under the MV3 content security policy.
  for (const link of document.querySelectorAll("a.external")) {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.tabs.create({ active: true, url: link.href });
    });
  }

  preparing = document.getElementById("preparing");
  done = document.getElementById("done");
  preloader = document.getElementById("preloader");
  downloadPanel = document.getElementById("downloadPanel");
  bar = document.getElementById("bar");
  errorPanel = document.getElementById("errorPanel");
  errorText = document.getElementById("errorText");

  check();
});
