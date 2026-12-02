import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { SpreadsheetFile, Workbook } = require("@oai/artifact-tool");

const fontFamily = "Helvetica Neue";
const workbook = Workbook.create();
const sheet = workbook.worksheets.add("ข้อมูลจากภาพ");
sheet.showGridLines = false;

const rows = [
  ["PP17", "C07 Bulkhead", "PA-1M-U0139", null, 6, 27, null],
  ["PP17", "C07.1 Stair", "PA-1M-U0139", 2, null, null, null],
  ["PP18", "C07 Bulkhead", "PA-1S-G0309", 39, 28, 5, null],
  ["PP18", "C07.1 Stair", "PA-1S-G0309", null, 7, null, null],
  ["PP19", "C07 Bulkhead", "PA-1S-E0116", 13, 24, 14, 4],
  ["PP19", "C07.1 Stair", "PA-1S-E0116", null, null, 21, null],
  ["PP20", "C07 Bulkhead", "PA-2S-W0803", null, 20, 8, 4],
  ["PP20", "C07.1 Stair", "PA-2S-W0803", 24, 9, 4, null],
];

sheet.getRange("B2:H16").format.font = { name: fontFamily, size: 10, color: "#222222" };
sheet.getRange("B2").values = [["ตารางจำนวนแผ่นอะลูมิเนียมตามขนาด"]];
sheet.getRange("B2:H2").format.borders = { bottom: { style: "thin", color: "#B7A6C8" } };
sheet.getRange("B2").format.font = { name: fontFamily, size: 14, bold: true, color: "#4F246F" };
sheet.getRange("B3").values = [["ข้อมูลจากภาพ"]];
sheet.getRange("B3").format.font = { name: fontFamily, size: 10, color: "#666666" };
sheet.getRange("B5").values = [["หน่วย: แผ่น. ข้อมูลเฉพาะขนาด 1,250 × 2,600 ถึง 1,250 × 3,600 มม."]];
sheet.getRange("B5:H5").format.font = { name: fontFamily, size: 10, italic: true, color: "#666666" };

sheet.getRange("B7:H7").values = [[
  "สถานี",
  "Item งาน",
  "รหัสสี Alu.",
  "แผ่น 1250×2600 มม.",
  "แผ่น 1250×2800 มม.",
  "แผ่น 1250×3150 มม.",
  "แผ่น 1250×3600 มม.",
]];
sheet.getRange("B8:H15").values = rows;

const table = sheet.tables.add("B7:H15", true, "ImageSourceTable");
table.style = "TableStyleMedium4";
table.showBandedRows = true;
table.showFilterButton = true;

sheet.getRange("B7:H7").format = {
  fill: "#5B2A86",
  font: { name: fontFamily, size: 10, bold: true, color: "#FFFFFF" },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  wrapText: true,
  borders: {
    insideVertical: { style: "thin", color: "#FFFFFF" },
    bottom: { style: "thin", color: "#4F246F" },
  },
};
sheet.getRange("B8:B15").format.horizontalAlignment = "center";
sheet.getRange("C8:D15").format.horizontalAlignment = "left";
sheet.getRange("E8:H15").format.horizontalAlignment = "right";
sheet.getRange("B8:H15").format.verticalAlignment = "center";
sheet.getRange("B8:H15").format.font = { name: fontFamily, size: 10, color: "#14833B" };

sheet.getRange("B16:D16").values = [["รวม", "", ""]];
sheet.getRange("E16:H16").formulas = [[
  "=SUM(E8:E15)",
  "=SUM(F8:F15)",
  "=SUM(G8:G15)",
  "=SUM(H8:H15)",
]];
sheet.getRange("B16:H16").format = {
  fill: "#EDE3F4",
  font: { name: fontFamily, size: 10, bold: true, color: "#4F246F" },
  verticalAlignment: "center",
  borders: {
    top: { style: "thin", color: "#5B2A86" },
    bottom: { style: "double", color: "#5B2A86" },
  },
};
sheet.getRange("E16:H16").format.horizontalAlignment = "right";
sheet.getRange("E8:H16").format.numberFormat = "#,##0";

sheet.getRange("A1:A16").format.columnWidth = 2.83203125;
sheet.getRange("B1:B16").format.columnWidth = 10;
sheet.getRange("C1:C16").format.columnWidth = 18;
sheet.getRange("D1:D16").format.columnWidth = 18;
sheet.getRange("E1:H16").format.columnWidth = 18;
sheet.getRange("B7:H7").format.rowHeight = 30;
sheet.getRange("B8:H16").format.rowHeight = 14;
sheet.freezePanes.freezeRows(7);

workbook.recalculate();
const preview = await workbook.render({ sheetName: "ข้อมูลจากภาพ", range: "A1:H16", scale: 2, format: "png" });
await fs.writeFile(new URL("preview_table_from_image.png", import.meta.url), new Uint8Array(await preview.arrayBuffer()));
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(fileURLToPath(new URL("ตารางข้อมูลแผ่นอะลูมิเนียมจากภาพ.xlsx", import.meta.url)));

const check = await workbook.inspect({
  kind: "table",
  range: "ข้อมูลจากภาพ!B2:H16",
  include: "values,formulas",
  tableMaxRows: 20,
  tableMaxCols: 8,
  maxChars: 8000,
});
process.stdout.write(check.ndjson);
