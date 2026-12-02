import fs from 'node:fs';
import path from 'node:path';

const [templatePath, inputPath, outputPath] = process.argv.slice(2);
if (!templatePath || !inputPath || !outputPath) {
  throw new Error('Usage: node create_rfq_node.mjs <template> <input.json> <output.html>');
}
if (fs.existsSync(outputPath)) throw new Error(`Output already exists: ${outputPath}`);
if (path.resolve(templatePath) === path.resolve(outputPath) || /-MASTER\.HTML$/i.test(outputPath)) {
  throw new Error('Output must be a new document, never the master');
}

const template = fs.readFileSync(templatePath, 'utf8');
const payload = JSON.parse(fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, ''));
const modelPattern = /(<script\b[^>]*\bid=["']template-model["'][^>]*>)(.*?)(<\/script>)/s;
const modelMatch = template.match(modelPattern);
if (!modelMatch) throw new Error('Template has no template-model JSON');
const model = JSON.parse(modelMatch[2]);

const allowedPayload = new Set(['headers','rows','secondary','checks','pageChecks','pageCount','materialName','fileName']);
for (const key of Object.keys(payload)) if (!allowedPayload.has(key)) throw new Error(`Unknown input field: ${key}`);

const headers = payload.headers || {};
for (const key of Object.keys(headers)) if (!(key in model.headers)) throw new Error(`Unknown header field: ${key}`);
model.headers = Object.fromEntries(Object.keys(model.headers).map((key) => [key, '']));
Object.assign(model.headers, Object.fromEntries(Object.entries(headers).map(([k,v]) => [k, String(v)])));
if (!model.headers.documentNo) throw new Error('headers.documentNo is required');

const warnings = [];
function cleanRow(source, number) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error(`Row ${number} must be an object`);
  for (const key of Object.keys(source)) if (!model.columns.includes(key)) throw new Error(`Row ${number}: unknown field ${key}`);
  const row = Object.fromEntries(model.columns.map((key) => [key, '']));
  Object.assign(row, source);
  row.no = String(number);
  row.materialCode = String(row.materialCode).trim();
  if (row.materialCode && !(row.materialCode in model.materials)) throw new Error(`Row ${number}: unknown materialCode ${row.materialCode}`);
  const material = model.materials[row.materialCode] || '';
  if (row.material && row.material !== material) throw new Error(`Row ${number}: material must agree with materialCode`);
  row.material = material;
  if (!row.materialCode) warnings.push(`Row ${number}: material code is blank`);
  if (row.qty === null || String(row.qty).trim() === '') {
    row.qty = '';
    warnings.push(`Row ${number}: quantity is blank`);
  } else {
    const qty = Number(String(row.qty).replaceAll(',', ''));
    if (!Number.isFinite(qty) || qty < 0) throw new Error(`Row ${number}: quantity must be finite and nonnegative`);
    row.qty = qty;
  }
  return row;
}

const rows = (payload.rows || []).map((row, index) => cleanRow(row, index + 1));
const secondary = (payload.secondary || []).map((pageRows) => pageRows.map((row, index) => cleanRow(row, index + 1)));
const pages = Math.max(1, Math.ceil(rows.length / 20), secondary.length, Number(payload.pageCount || 1));
const checks = Object.fromEntries(Object.keys(model.defaultChecks).map((key) => [key, false]));
for (const [key, value] of Object.entries(payload.checks || {})) {
  if (!(key in checks) || typeof value !== 'boolean') throw new Error('checks must use known names and Boolean values');
  checks[key] = value;
}
const pageChecksInput = payload.pageChecks || [];
if (pageChecksInput.length > pages) throw new Error('pageChecks has more entries than pages');
const resolvedChecks = Array.from({length: pages}, (_, index) => ({...checks, ...(pageChecksInput[index] || {})}));

function fileBase(value) {
  return String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/\.(html?|pdf|xlsx)$/i, '').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').trim();
}
const materialName = String(payload.materialName || '');
const project = model.headers.project.replace(/^\s*โครงการ\s*/, '').trim();
const automatic = fileBase(`${model.headers.documentNo}_โครงการ ${project} ${materialName}`);
const baseName = fileBase(payload.fileName || automatic);
Object.assign(model, {current: rows, document: structuredClone(rows), original: [], new: [], secondary, pageCount: pages, pageChecks: resolvedChecks, defaultChecks: checks, mode: 'document'});
model.headers.pageNumber = `1/${pages}`;
model.documentTitle = model.headers.documentNo;
model.fileNaming = {materialName, baseName, manual: Boolean(payload.fileName)};
model.downloadFilename = `${baseName}.html`;

const escapeHtml = (value) => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const serialized = JSON.stringify(model).replaceAll('<', '\\u003c');
let output = template.replace(modelPattern, (_, open, __, close) => `${open}${serialized}${close}`);
output = output.replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(baseName)}</title>`);
output = output.replace(/(<header\b[^>]*>\s*<h1>).*?(<\/h1>)/s, `$1${escapeHtml(model.headers.documentNo)}$2`);
output = output.replace(/(<option value="document">).*?(<\/option>)/s, `$1ใบขอราคา ${rows.length} รายการ$2`);
output = output.replace(/(<span\b[^>]*\bid="summary"[^>]*>).*?(<\/span>)/s, '$1$2');
output = output.replace(/(<span\b[^>]*\bdata-header="([^"]+)"[^>]*>).*?(<\/span>)/gs, (_, open, key, close) => `${open}${escapeHtml(model.headers[key] || '')}${close}`);

fs.mkdirSync(path.dirname(outputPath), {recursive: true});
fs.writeFileSync(outputPath, output, {encoding: 'utf8', flag: 'wx'});
const quantity = rows.reduce((sum, row) => sum + Number(row.qty || 0), 0);
process.stdout.write(JSON.stringify({items: rows.length, quantity, pages, filename: baseName, warnings, output: path.resolve(outputPath)}, null, 2));
