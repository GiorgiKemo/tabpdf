import * as pdfjsLib from "../vendor/pdfjs/pdf.mjs";

const workerUrl =
  typeof chrome !== "undefined" && chrome.runtime?.getURL
    ? chrome.runtime.getURL("vendor/pdfjs/pdf.worker.mjs")
    : "../vendor/pdfjs/pdf.worker.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const els = {
  documentTitle: document.getElementById("document-title"),
  pages: document.getElementById("pages"),
  emptyState: document.getElementById("empty-state"),
  fileInput: document.getElementById("file-input"),
  openFileButton: document.getElementById("open-file-button"),
  emptyChoose: document.getElementById("empty-choose"),
  pdfUrlInput: document.getElementById("pdf-url-input"),
  loadUrl: document.getElementById("load-url"),
  previous: document.getElementById("previous-sentence"),
  next: document.getElementById("next-sentence"),
  sentenceCurrent: document.getElementById("sentence-current"),
  sentenceTotal: document.getElementById("sentence-total"),
  railTotal: document.getElementById("rail-total"),
  railCurrent: document.getElementById("rail-current"),
  railPrevious: document.getElementById("rail-previous"),
  railNext: document.getElementById("rail-next"),
  statusMessage: document.getElementById("status-message"),
  pageStatus: document.getElementById("page-status"),
  zoomIn: document.getElementById("zoom-in"),
  zoomOut: document.getElementById("zoom-out"),
  zoomLabel: document.getElementById("zoom-label")
};

const state = {
  pdf: null,
  source: null,
  sentences: [],
  textItems: [],
  currentIndex: -1,
  previousIndex: -1,
  scale: 1.25,
  autoScale: true,
  renderToken: 0
};

const sentenceEndPattern = /[.!?…։。！？]/;

const setMessage = (message) => {
  els.statusMessage.textContent = message;
};

const setBusy = (isBusy) => {
  for (const button of [els.previous, els.next, els.zoomIn, els.zoomOut, els.openFileButton]) {
    button.disabled = isBusy;
  }
};

const formatNameFromUrl = (url) => {
  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || parsed.hostname);
    return name || parsed.href;
  } catch {
    return url;
  }
};

const openFilePicker = () => {
  els.fileInput.click();
};

const updateChrome = () => {
  const total = state.sentences.length;
  const current = state.currentIndex >= 0 ? state.currentIndex + 1 : 0;
  const previous = current > 1 ? current - 1 : 0;
  const next = current > 0 && current < total ? current + 1 : 0;

  els.sentenceCurrent.textContent = String(current);
  els.sentenceTotal.textContent = String(total);
  els.railCurrent.textContent = String(current);
  els.railTotal.textContent = String(total);
  els.railPrevious.textContent = String(previous);
  els.railNext.textContent = String(next);
  els.pageStatus.textContent = state.pdf ? `${state.pdf.numPages} page${state.pdf.numPages === 1 ? "" : "s"}` : "0 pages";
  els.zoomLabel.textContent = `${Math.round(state.scale * 80)}%`;

  els.previous.disabled = total === 0 || state.currentIndex <= 0;
  els.next.disabled = total === 0 || state.currentIndex >= total - 1;
  els.zoomOut.disabled = state.scale <= 0.45;
  els.zoomIn.disabled = state.scale >= 1.9;
};

const clearActiveItems = () => {
  for (const item of state.textItems) {
    item.element.classList.remove("is-active", "is-neighbor");
  }
};

const highlightSentence = (index, options = {}) => {
  if (!state.sentences.length) {
    state.currentIndex = -1;
    updateChrome();
    return;
  }

  const clamped = Math.max(0, Math.min(index, state.sentences.length - 1));
  state.previousIndex = state.currentIndex;
  state.currentIndex = clamped;
  clearActiveItems();

  const sentence = state.sentences[clamped];
  const previous = state.sentences[clamped - 1];
  const next = state.sentences[clamped + 1];

  for (const item of previous?.items || []) item.element.classList.add("is-neighbor");
  for (const item of next?.items || []) item.element.classList.add("is-neighbor");
  for (const item of sentence.items) item.element.classList.add("is-active");

  updateChrome();

  if (options.scroll !== false) {
    sentence.items[0]?.element.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }

  const visibleText = sentence.text.length > 140 ? `${sentence.text.slice(0, 137)}...` : sentence.text;
  setMessage(visibleText || "Active sentence is highlighted in the document.");
};

const goToSentence = (delta) => {
  if (!state.sentences.length) {
    setMessage("Open a PDF with selectable text first.");
    return;
  }

  const nextIndex = state.currentIndex + delta;

  if (nextIndex < 0) {
    highlightSentence(0);
    setMessage("First sentence selected.");
    return;
  }

  if (nextIndex >= state.sentences.length) {
    highlightSentence(state.sentences.length - 1);
    setMessage("Last sentence selected.");
    return;
  }

  highlightSentence(nextIndex);
};

const isTypingTarget = (target) => {
  const tag = target?.tagName?.toLowerCase();
  return tag === "input" || tag === "textarea" || target?.isContentEditable;
};

const buildSentences = () => {
  const itemMap = new Map(state.textItems.map((item) => [item.id, item]));
  const sentences = [];
  let currentText = "";
  let currentItemIds = new Set();
  let lastItem = null;

  const finishSentence = () => {
    const text = currentText.replace(/\s+/g, " ").trim();
    const items = [...currentItemIds].map((id) => itemMap.get(id)).filter(Boolean);

    if (text && items.length) {
      sentences.push({ text, items });
    }

    currentText = "";
    currentItemIds = new Set();
  };

  for (const item of state.textItems) {
    const text = item.text.replace(/\s+/g, " ").trim();
    if (!text) continue;

    const changedPage = lastItem && item.pageNumber !== lastItem.pageNumber;
    const verticalGap = lastItem
      ? Math.abs(item.top - lastItem.top) > Math.max(item.height, lastItem.height) * 1.7
      : false;

    if (currentText.trim() && (changedPage || verticalGap)) {
      finishSentence();
    }

    for (const char of text) {
      currentText += char;
      if (!/\s/.test(char)) currentItemIds.add(item.id);
      if (sentenceEndPattern.test(char)) finishSentence();
    }

    if (currentText) currentText += " ";
    lastItem = item;
  }

  finishSentence();
  state.sentences = sentences;
};

const createPageShell = (viewport, pageNumber) => {
  const pageEl = document.createElement("article");
  pageEl.className = "page";
  pageEl.style.width = `${viewport.width}px`;
  pageEl.style.height = `${viewport.height}px`;
  pageEl.dataset.pageNumber = String(pageNumber);

  const shimmer = document.createElement("div");
  shimmer.className = "loading-shimmer";

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const textLayer = document.createElement("div");
  textLayer.className = "text-layer";
  textLayer.style.width = `${viewport.width}px`;
  textLayer.style.height = `${viewport.height}px`;

  const number = document.createElement("span");
  number.className = "page-number";
  number.textContent = `Page ${pageNumber}`;

  pageEl.append(shimmer, canvas, textLayer, number);
  els.pages.append(pageEl);

  return { pageEl, shimmer, canvas, textLayer };
};

const renderTextLayer = async (page, viewport, textLayer, pageNumber) => {
  const textContent = await page.getTextContent({ includeMarkedContent: false });

  for (const item of textContent.items) {
    const text = String(item.str || "");
    if (!text.trim()) continue;

    const transform = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.max(8, Math.hypot(transform[2], transform[3]));
    const left = transform[4];
    const top = transform[5] - fontHeight;
    const width = Math.max(2, item.width * viewport.scale);
    const height = Math.max(fontHeight, item.height * viewport.scale || fontHeight);

    const span = document.createElement("span");
    span.className = "text-item";
    span.textContent = text;
    span.style.left = `${left}px`;
    span.style.top = `${top}px`;
    span.style.width = `${width}px`;
    span.style.height = `${height}px`;
    span.style.fontSize = `${fontHeight}px`;

    textLayer.append(span);
    state.textItems.push({
      id: state.textItems.length,
      text,
      element: span,
      pageNumber,
      top,
      height
    });
  }
};

const renderPage = async (pageNumber, token) => {
  const page = await state.pdf.getPage(pageNumber);
  if (token !== state.renderToken) return;

  const viewport = page.getViewport({ scale: state.scale });
  const { shimmer, canvas, textLayer } = createPageShell(viewport, pageNumber);
  const context = canvas.getContext("2d", { alpha: false });

  await page.render({ canvasContext: context, viewport }).promise;
  if (token !== state.renderToken) return;

  await renderTextLayer(page, viewport, textLayer, pageNumber);
  shimmer.remove();
};

const resetDocument = () => {
  state.sentences = [];
  state.textItems = [];
  state.currentIndex = -1;
  state.previousIndex = -1;
  els.pages.replaceChildren();
  els.emptyState.classList.add("is-hidden");
  updateChrome();
};

const getFitScale = async (pdf) => {
  const firstPage = await pdf.getPage(1);
  const baseViewport = firstPage.getViewport({ scale: 1 });
  const stage = document.getElementById("document-stage");
  const horizontalPadding = window.innerWidth <= 620 ? 28 : 52;
  const availableWidth = Math.max(280, stage.clientWidth - horizontalPadding);
  const maxScale = window.innerWidth <= 620 ? 0.9 : 1.25;
  const minScale = 0.45;

  return Math.max(minScale, Math.min(maxScale, availableWidth / baseViewport.width));
};

const loadPdf = async (source, options = {}) => {
  const token = ++state.renderToken;
  state.source = source;
  resetDocument();
  setBusy(true);
  setMessage("Loading PDF locally...");
  els.documentTitle.textContent = source.label;

  try {
    const loadingTask =
      source.type === "url"
        ? pdfjsLib.getDocument({ url: source.url })
        : pdfjsLib.getDocument({ data: source.data.slice(0) });

    state.pdf = await loadingTask.promise;
    if (token !== state.renderToken) return;

    if (state.autoScale && !options.preserveScale) {
      state.scale = await getFitScale(state.pdf);
      updateChrome();
    }

    for (let pageNumber = 1; pageNumber <= state.pdf.numPages; pageNumber += 1) {
      await renderPage(pageNumber, token);
      if (token !== state.renderToken) return;
      setMessage(`Indexed page ${pageNumber} of ${state.pdf.numPages}...`);
    }

    buildSentences();

    if (!state.sentences.length) {
      setMessage("No selectable sentences found. This PDF may be scanned image-only.");
      updateChrome();
      return;
    }

    highlightSentence(0, { scroll: false });
    setMessage(`Ready. ${state.sentences.length} sentences indexed locally.`);
  } catch (error) {
    console.error(error);
    state.pdf = null;
    state.source = null;
    els.emptyState.classList.remove("is-hidden");
    setMessage("Could not load this PDF. Try Choose PDF or check file permissions.");
    els.documentTitle.textContent = "No document selected";
  } finally {
    setBusy(false);
    updateChrome();
  }
};

const loadPdfFromUrl = async (url) => {
  if (!url) return;
  state.autoScale = true;
  await loadPdf({ type: "url", url, label: formatNameFromUrl(url) });
};

const loadPdfFromFile = async (file) => {
  if (!file) return;
  const data = await file.arrayBuffer();
  state.autoScale = true;
  await loadPdf({ type: "data", data, label: file.name });
};

const rerenderCurrentSource = async (options = {}) => {
  if (!state.source) return;
  const source =
    state.source.type === "data"
      ? { ...state.source, data: state.source.data.slice(0) }
      : { ...state.source };

  const targetIndex = Math.max(0, state.currentIndex);
  await loadPdf(source, options);

  if (state.sentences.length) {
    highlightSentence(Math.min(targetIndex, state.sentences.length - 1));
  }
};

const changeZoom = async (delta) => {
  const nextScale = Math.max(0.45, Math.min(1.9, Number((state.scale + delta).toFixed(2))));
  if (nextScale === state.scale) return;
  state.autoScale = false;
  state.scale = nextScale;
  updateChrome();
  await rerenderCurrentSource({ preserveScale: true });
};

let resizeTimer = 0;

window.addEventListener("resize", () => {
  if (!state.source || !state.autoScale) return;

  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    rerenderCurrentSource();
  }, 220);
});

els.openFileButton.addEventListener("click", openFilePicker);
els.emptyChoose.addEventListener("click", openFilePicker);
els.fileInput.addEventListener("change", async () => {
  await loadPdfFromFile(els.fileInput.files?.[0]);
  els.fileInput.value = "";
});

els.loadUrl.addEventListener("click", async () => {
  await loadPdfFromUrl(els.pdfUrlInput.value.trim());
});

els.pdfUrlInput.addEventListener("keydown", async (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    await loadPdfFromUrl(els.pdfUrlInput.value.trim());
  }
});

els.previous.addEventListener("click", () => goToSentence(-1));
els.next.addEventListener("click", () => goToSentence(1));
els.zoomOut.addEventListener("click", () => changeZoom(-0.15));
els.zoomIn.addEventListener("click", () => changeZoom(0.15));

document.addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || isTypingTarget(event.target)) return;

  event.preventDefault();
  goToSentence(event.shiftKey ? -1 : 1);
});

const params = new URLSearchParams(window.location.search);
const fileUrl = params.get("file");

if (fileUrl) {
  loadPdfFromUrl(fileUrl);
} else {
  els.emptyState.classList.remove("is-hidden");
  updateChrome();
  if (params.get("pick") === "1") {
    window.setTimeout(openFilePicker, 250);
  }
}
