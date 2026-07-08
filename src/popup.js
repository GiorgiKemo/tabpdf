const statusEl = document.getElementById("popup-status");
const openCurrentButton = document.getElementById("open-current");
const choosePdfButton = document.getElementById("choose-pdf");
const hasChromeApi =
  typeof chrome !== "undefined" &&
  chrome.runtime?.getURL &&
  chrome.tabs?.query &&
  chrome.tabs?.create;

const viewerUrl = (params = "") => {
  const base = hasChromeApi ? chrome.runtime.getURL("viewer.html") : "viewer.html";
  return params ? `${base}?${params}` : base;
};

const setStatus = (message) => {
  statusEl.textContent = message;
};

const isLikelyPdfUrl = (url) => {
  if (!url) return false;

  try {
    const parsed = new URL(url);
    return parsed.pathname.toLowerCase().endsWith(".pdf") || parsed.href.toLowerCase().includes(".pdf?");
  } catch {
    return false;
  }
};

const openTab = async (url) => {
  if (hasChromeApi) {
    await chrome.tabs.create({ url });
    window.close();
    return;
  }

  window.location.href = url;
};

const getActiveTab = async () => {
  if (!hasChromeApi) return null;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
};

openCurrentButton.addEventListener("click", async () => {
  try {
    const tab = await getActiveTab();
    const fileUrl = tab?.url || "";

    if (!isLikelyPdfUrl(fileUrl)) {
      setStatus("Open a PDF tab first");
      await openTab(viewerUrl());
      return;
    }

    setStatus("Opening viewer");
    await openTab(viewerUrl(`file=${encodeURIComponent(fileUrl)}`));
  } catch (error) {
    setStatus("Could not open tab");
    console.error(error);
  }
});

choosePdfButton.addEventListener("click", async () => {
  try {
    setStatus("Opening picker");
    await openTab(viewerUrl("pick=1"));
  } catch (error) {
    setStatus("Could not open picker");
    console.error(error);
  }
});

getActiveTab()
  .then((tab) => {
    if (isLikelyPdfUrl(tab?.url)) {
      setStatus("PDF detected");
    }
  })
  .catch(() => setStatus("Ready"));
