import fs from "node:fs";

const sourcePath = process.argv[2];
const html = fs.readFileSync(sourcePath, "utf8");
const match = html.match(/<script[^>]*id=["']template-model["'][^>]*>([\s\S]*?)<\/script>/);
if (!match) throw new Error("template-model not found");
console.log(JSON.stringify(JSON.parse(match[1]), null, 2));
