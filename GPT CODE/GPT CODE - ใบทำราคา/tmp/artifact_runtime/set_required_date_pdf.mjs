import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const root = path.resolve(import.meta.dirname, "..", "..");
const outDir = path.join(root, "outputs", "sample_rfq_pj26_008_20261222");
const pdfName = (await fs.readdir(outDir)).find((name) => name.endsWith(".pdf"));
if (!pdfName) throw new Error("PDF not found");

const pdfPath = path.join(outDir, pdfName);
const rasterPath = path.join(root, "tmp", "pdf_verify_0087", "page1_source_300.png");
const tempPath = `${pdfPath}.updated`;
const pdf = await PDFDocument.create();
const page = pdf.addPage([792, 612]);
const raster = await pdf.embedPng(await fs.readFile(rasterPath));
page.drawImage(raster, { x: 0, y: 0, width: 792, height: 612 });
const font = await pdf.embedFont(StandardFonts.Helvetica);
const draw = (text, x, y) => page.drawText(text, {
  x,
  y,
  size: 6.25,
  font,
  color: rgb(0, 0, 0),
});

draw("29", 707.0444, 565.2125);
draw("12", 722.5572, 565.2125);
draw("2026", 745.5285, 565.2125);

await fs.writeFile(tempPath, await pdf.save({ useObjectStreams: false }));
await fs.rename(tempPath, pdfPath);
console.log(pdfPath);
