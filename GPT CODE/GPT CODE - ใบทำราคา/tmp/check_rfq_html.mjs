import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const [htmlPath, screenshotPath] = process.argv.slice(2);
if (!htmlPath || !screenshotPath) throw new Error("Usage: node check_rfq_html.mjs <html> <screenshot>");

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(path.resolve(htmlPath)).href, { waitUntil: "load" });
  await page.screenshot({ path: path.resolve(screenshotPath), fullPage: true });
  const result = await page.evaluate(() => {
    const model = JSON.parse(document.getElementById("template-model").textContent);
    return {
      summary: document.getElementById("summary")?.textContent || "",
      pageElements: document.querySelectorAll(".page").length,
      items: model.current.length,
      quantity: model.current.reduce((sum, row) => sum + Number(row.qty || 0), 0),
      first: model.current[0],
      last: model.current.at(-1),
    };
  });
  process.stdout.write(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
