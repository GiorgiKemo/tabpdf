# TabPDF Sentence Navigator

TabPDF is a Chrome Manifest V3 extension for navigating a PDF sentence by sentence:

- `Tab` moves to the next sentence.
- `Shift+Tab` moves to the previous sentence.
- The active sentence is highlighted directly over the rendered PDF.
- PDF text is processed locally in the browser with vendored PDF.js. No PDF text is sent to an external server.

The UI uses an Enagram-inspired color system: primary blue `#2d62ed`, deep navy `#132450`, light blue `#f0f3fd`, orange highlight `#f45e42`, white surfaces, and a small yellow accent.

## Load In Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this project folder: `C:/Users/Administrator/Documents/tabpdf`.
5. Pin **TabPDF Sentence Navigator** from the extensions menu if desired.

For local files such as `file:///C:/.../document.pdf`, open the extension details in `chrome://extensions` and enable **Allow access to file URLs**.

## Use

1. Open a PDF in Chrome, then click the TabPDF extension icon and choose **Open current PDF**.
2. Or click **Choose PDF** to load a local PDF directly in the TabPDF viewer.
3. In the viewer, press `Tab` to move forward and `Shift+Tab` to move backward.
4. The current sentence is highlighted in orange, and the status bar shows the active sentence number.

## Verify Functionality

1. Load the extension unpacked.
2. Open a selectable-text PDF, not a scanned image-only PDF.
3. Confirm the viewer indexes sentences and shows `Sentence 1 of N`.
4. Press `Tab` several times and confirm the active highlight moves forward.
5. Press `Shift+Tab` and confirm the active highlight moves backward.
6. Confirm the browser does not make any application API calls for PDF text processing.

## Project Structure

- `manifest.json` - Chrome MV3 manifest.
- `popup.html` / `src/popup.js` - extension popup.
- `viewer.html` / `src/viewer.js` - local PDF viewer and sentence navigator.
- `src/styles.css` - Enagram-inspired UI system.
- `vendor/pdfjs/` - local PDF.js runtime files copied from `pdfjs-dist`.
- `assets/` - extension icons.

## Development

Install dependencies and refresh vendored PDF.js files:

```bash
npm install
npm run vendor:pdfjs
```

The extension itself is static and does not require a build step.
