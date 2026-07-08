import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pdfjsPackage = require.resolve("pdfjs-dist/package.json");
const pdfjsRoot = dirname(pdfjsPackage);
const output = join(process.cwd(), "vendor", "pdfjs");

mkdirSync(output, { recursive: true });

for (const file of ["pdf.mjs", "pdf.worker.mjs"]) {
  copyFileSync(join(pdfjsRoot, "build", file), join(output, file));
}

copyFileSync(join(pdfjsRoot, "LICENSE"), join(output, "LICENSE"));

console.log(`Copied PDF.js assets to ${output}`);
