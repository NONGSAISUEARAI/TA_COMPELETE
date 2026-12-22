import fs from "node:fs/promises";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const root = path.resolve(import.meta.dirname, "..", "..");
const outDir = path.join(root, "outputs", "sample_rfq_pj26_008_20261222");
const pdfName = (await fs.readdir(outDir)).find((name) => name.endsWith(".pdf"));
if (!pdfName) throw new Error("PDF not found");

const data = new Uint8Array(await fs.readFile(path.join(outDir, pdfName)));
const pdf = await getDocument({ data, disableWorker: true }).promise;
const page = await pdf.getPage(1);
const viewport = page.getViewport({ scale: 1 });
const content = await page.getTextContent();

console.log(JSON.stringify({ width: viewport.width, height: viewport.height, pages: pdf.numPages }));
for (const item of content.items) {
  const text = item.str?.trim();
  if (!text) continue;
  console.log(JSON.stringify({ text, transform: item.transform, width: item.width, height: item.height }));
}
