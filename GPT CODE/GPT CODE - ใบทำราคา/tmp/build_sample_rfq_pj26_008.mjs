import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const templatePath = path.join(root, "ฟอร์มกลาง", "IT3-M3-YYYY-xxxx-MASTER_daft2.html");
const outputDir = path.join(root, "outputs", "sample_rfq_pj26_008_20261222");
const baseName = "IT3-M3-2026-0087_ใบขอตัวอย่างสินค้าสั่งทำพิเศษ_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20)_PERFORMANCE LOUVER MOCKUP";
const outputPath = path.join(outputDir, `${baseName}.html`);

const blankRow = () => ({
  description: "",
  material: "",
  thickness: "",
  width: "",
  length: "",
  cc: "",
  sp: "",
  pc: "",
  acp: "",
  otherCoat: "",
  specialColor: "",
  paintType: "",
  brand: "",
  sides: "",
  qty: "",
  unit: "",
  cost: "",
  remark: "",
});

const rows = [
  {
    description: "Alu.2.0mm.thk.Sheet Bracket 67x30mm. / PJ26-008-ALU-BK-01",
    material: "Aluminium",
    thickness: "2",
    width: "67",
    length: "30",
    otherCoat: "Mill Finish",
    qty: "3",
    unit: "ชิ้น",
  },
  {
    description: "AL.2.0mm.thk.Sheet Flashing 121x2400mm. / PJ26-008-ALU-FLH-01-MCK",
    material: "Aluminium",
    thickness: "2",
    width: "121",
    length: "2400",
    specialColor: "392B5749-TH1 (RAL-7045)",
    paintType: "PE or PC",
    sides: "1 ด้าน",
    qty: "1",
    unit: "ชิ้น",
  },
  {
    description: "Alu.2.0mm.thk.Sheet Flashing 211x2400mm. / PJ26-008-ALU-FLH-02-MCK",
    material: "Aluminium",
    thickness: "2",
    width: "211",
    length: "2400",
    specialColor: "392B5749-TH1 (RAL-7045)",
    paintType: "PE or PC",
    sides: "1 ด้าน",
    qty: "1",
    unit: "ชิ้น",
  },
  {
    description: "Alu.2.0mm.thk.Sheet Flashing 109x2400mm. / PJ26-008-ALU-FLH-03-MCK",
    material: "Aluminium",
    thickness: "2",
    width: "109",
    length: "2400",
    specialColor: "392B5749-TH1 (RAL-7045)",
    paintType: "PE or PC",
    sides: "พ่นรอบตัว",
    qty: "1",
    unit: "ชิ้น",
  },
].map((row) => ({ ...blankRow(), ...row }));

while (rows.length < 17) rows.push(blankRow());

const html = await fs.readFile(templatePath, "utf8");
const modelMatch = html.match(/<script[^>]*id=["']template-model["'][^>]*>([\s\S]*?)<\/script>/);
if (!modelMatch) throw new Error("template-model not found");

const model = JSON.parse(modelMatch[1]);
model.headers = {
  ...model.headers,
  documentNo: "IT3-M3-2026-0087",
  requester: "",
  department: "",
  project: "MRT PURPLE LINE 4 STATION (PP17 - PP20)",
  soNo: "PJ26-008",
  purpose: "",
  costResponsibility: "",
  billingAddress: "",
  orderDay: "22",
  orderMonth: "12",
  orderYear: "2026",
  requiredDay: "29",
  requiredMonth: "12",
  requiredYear: "2026",
  approver: "",
};
model.pages = [{
  rows,
  requestNotes: "PERFORMANCE LOUVER MOCKUP",
  productionNotes: "",
  checkedBy: "",
  notes: "",
}];
model.pageCount = 1;
model.fileNaming = {
  baseName,
  manual: true,
  materialName: "PERFORMANCE LOUVER MOCKUP",
};
model.templateVersion = "daft2";

const serialized = JSON.stringify(model).replaceAll("<", "\\u003c");
const outputHtml = html.replace(modelMatch[1], serialized);

await fs.mkdir(outputDir, { recursive: true });
await fs.writeFile(outputPath, outputHtml, "utf8");
console.log(outputPath);
