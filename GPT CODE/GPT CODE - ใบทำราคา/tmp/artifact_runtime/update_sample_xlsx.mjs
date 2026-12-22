import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const root = path.resolve(import.meta.dirname, "..", "..");
const outDir = path.join(root, "outputs", "sample_rfq_pj26_008_20261222");
const xlsxName = (await fs.readdir(outDir)).find((name) => name.endsWith(".xlsx"));
if (!xlsxName) throw new Error("XLSX not found");

const xlsxPath = path.join(outDir, xlsxName);
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(xlsxPath));
const sheet = workbook.worksheets.getItemAt(0);

sheet.getRange("T3:V3").values = [["29", "12", "2026"]];

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(xlsxPath);

const check = await workbook.inspect({
  kind: "table",
  sheetId: sheet.name,
  range: "T1:V4",
  include: "values,formulas",
  tableMaxRows: 4,
  tableMaxCols: 3,
  maxChars: 3000,
});
console.log(check.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!",
  options: { useRegex: true, maxResults: 20 },
  summary: "formula errors",
});
console.log(errors.ndjson);

const removedSpec = await workbook.inspect({
  kind: "match",
  searchTerm: "1100 H14",
  options: { useRegex: false, maxResults: 20 },
  summary: "removed material spec",
});
console.log(removedSpec.ndjson);

const preview = await workbook.render({
  sheetName: sheet.name,
  range: "A1:V45",
  scale: 1.5,
  format: "png",
});
await fs.writeFile(path.join(import.meta.dirname, "sample_xlsx_preview_updated.png"), new Uint8Array(await preview.arrayBuffer()));
console.log(xlsxPath);
