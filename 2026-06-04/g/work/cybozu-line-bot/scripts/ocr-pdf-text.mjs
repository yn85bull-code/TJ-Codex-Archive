import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const inputPath = process.argv[2];
const outputPath = process.argv[3];

if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/ocr-pdf-text.mjs input.pdf output.txt");
  process.exit(2);
}

const pnpmRoot =
  "C:/Users/user/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/.pnpm";

const pdfjs = await import(
  pathToFileURL(path.join(pnpmRoot, "pdfjs-dist@5.6.205/node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href
);
const requireCanvas = createRequire(
  path.join(pnpmRoot, "@napi-rs+canvas@0.1.100/node_modules/@napi-rs/canvas/package.json"),
);
const requireTesseract = createRequire(
  path.join(pnpmRoot, "tesseract.js@7.0.0/node_modules/tesseract.js/package.json"),
);

const { createCanvas } = requireCanvas("@napi-rs/canvas");
const { recognize } = requireTesseract("tesseract.js");

const data = new Uint8Array(fs.readFileSync(inputPath));
const document = await pdfjs.getDocument({ data, disableWorker: true }).promise;
const pages = [];
const scale = Number(process.env.OCR_PDF_SCALE ?? "2.2");

for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
  const page = await document.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

  const png = canvas.toBuffer("image/png");
  const result = await recognize(png, process.env.OCR_LANG ?? "eng");
  pages.push(`--- ocr page ${pageNumber} ---\n${result.data.text.trim()}`);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, pages.join("\n\n"), "utf8");

