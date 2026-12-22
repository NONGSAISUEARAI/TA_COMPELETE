import fs from "node:fs";

const sourcePath = process.argv[2];
const html = fs.readFileSync(sourcePath, "utf8");
const modelMatch = html.match(/<script[^>]*id=["']template-model["'][^>]*>([\s\S]*?)<\/script>/);
if (!modelMatch) throw new Error("template-model not found");
const model = JSON.parse(modelMatch[1]);

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

const scriptErrors = [];
for (const [index, match] of [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].entries()) {
  const attrs = match[1];
  if (/type=["'](?:application\/json|application\/octet-stream)["']/i.test(attrs)) continue;
  if (/\bsrc=/i.test(attrs)) continue;
  try {
    new Function(match[2]);
  } catch (error) {
    scriptErrors.push({ index, message: error.message });
  }
}

const rows = model.pages.flatMap((page) => page.rows).filter((row) => row.description);
const result = {
  templateVersion: model.templateVersion,
  documentNo: model.headers.documentNo,
  project: model.headers.project,
  soNo: model.headers.soNo,
  orderDate: [model.headers.orderDay, model.headers.orderMonth, model.headers.orderYear].join("/"),
  requiredDate: [model.headers.requiredDay, model.headers.requiredMonth, model.headers.requiredYear].join("/"),
  pageCount: model.pageCount,
  rowCount: rows.length,
  quantityTotal: rows.reduce((sum, row) => sum + Number(row.qty || 0), 0),
  rows: rows.map(({ description, material, thickness, width, length, otherCoat, specialColor, paintType, brand, sides, qty, unit }) => ({
    description,
    material,
    thickness,
    width,
    length,
    otherCoat,
    specialColor,
    paintType,
    brand,
    sides,
    qty,
    unit,
  })),
  duplicateIds,
  scriptErrors,
};

console.log(JSON.stringify(result, null, 2));
if (duplicateIds.length || scriptErrors.length || rows.length !== 4 || result.quantityTotal !== 6) process.exitCode = 1;
