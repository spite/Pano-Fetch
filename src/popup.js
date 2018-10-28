var download, preloader, bar, downloadPanel, errorPanel, preparing;

function setProgress(progress) {
  showProgress(true);
  bar.style.width = (preloader.clientWidth - 6) * progress / 100 + 'px';
}

function showProgress(show) {
  preloader.style.opacity = (show == true) ? 1 : 0;
  preloader.style.display = (show == true) ? 'block' : 'none';
}

var port = chrome.runtime.connect({ name: 'popup' });
port.onMessage.addListener(function(msg) {

  console.log(msg);

  switch (msg.action) {
    case 'start':
      preparing.style.opacity = 0
      done.style.opacity = 0
      showProgress(true);
      break;
    case 'setProgress':
      setProgress(msg.value);
      break;
    case 'preparingDownload':
      showProgress(false);
      preparing.style.opacity = 1
      done.style.opacity = 0
      break;
    case 'done':
      preparing.style.opacity = 0
      done.style.opacity = 1
      break;
  }
});

var tabId = null;
chrome.tabs.query({ active: true }, function(tabs) {
  tabId = tabs[0].id;
  port.postMessage({ action: 'start', tab: tabs[0] });
});

function prepareDownloadLinks(panoId) {

  var ul = document.getElementById('links');
  for (var j = 1; j < 6; j++) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.className = 'button';
    if (j == 1) a.classList.add('left');
    else if (j === 5) a.classList.add('right');
    else a.classList.add('middle');

    a.textContent = j;
    (function(z) {
      a.addEventListener('click', function(e) {
        port.postMessage({ action: 'load', zoom: z, tab: tabId });
        e.preventDefault();
      })
    })(j);
    a.setAttribute('href', '#');
    li.appendChild(a);
    ul.appendChild(li);
  }

  downloadPanel.style.opacity = 1;
  errorPanel.style.opacity = 0;

}

function check() {

  var page = chrome.extension.getBackgroundPage()
  var id = page.currentPanoId;

  if (id) {
    downloadPanel.style.display = 'block';
    errorPanel.style.display = 'none';
    prepareDownloadLinks(id);
  } else {
    downloadPanel.style.display = 'none';
    errorPanel.style.display = 'block';
    downloadPanel.style.opacity = 0;
    errorPanel.style.opacity = 1;
  }

}

document.addEventListener('DOMContentLoaded', function() {

  var links = document.querySelectorAll('a.external');
  for (var i = 0; i < links.length; i++) {
    (function() {
      var ln = links[i];
      var location = ln.href;
      ln.onclick = function() {
        chrome.tabs.create({ active: true, url: location });
      };
    })();
  }

  preparing = document.getElementById('preparing')
  done = document.getElementById('done')
  preloader = document.getElementById('preloader');
  downloadPanel = document.getElementById('downloadPanel');
  bar = document.getElementById('bar');
  errorPanel = document.getElementById('errorPanel');

  check();

});