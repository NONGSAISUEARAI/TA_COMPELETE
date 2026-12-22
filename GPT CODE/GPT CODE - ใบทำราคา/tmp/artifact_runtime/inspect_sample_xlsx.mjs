import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const inputPath = process.argv[2];
const previewPath = process.argv[3];
const input = await FileBlob.load(inputPath);
const workbook = await SpreadsheetFile.importXlsx(input);

const sheetList = await workbook.inspect({
  kind: "sheet",
  include: "id,name",
  maxChars: 3000,
});
console.log("SHEETS");
console.log(sheetList.ndjson);

const sheet = workbook.worksheets.getItemAt(0);
const table = await workbook.inspect({
  kind: "table",
  sheetId: sheet.name,
  range: "A1:V25",
  include: "values,formulas",
  tableMaxRows: 25,
  tableMaxCols: 22,
  tableMaxCellChars: 120,
  maxChars: 18000,
});
console.log("TABLE");
console.log(table.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!",
  options: { useRegex: true, maxResults: 100 },
  summary: "formula errors",
});
console.log("ERRORS");
console.log(errors.ndjson);

const preview = await workbook.render({
  sheetName: sheet.name,
  range: "A1:V45",
  scale: 1.5,
  format: "png",
});
await fs.writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
console.log(`PREVIEW ${previewPath}`);
