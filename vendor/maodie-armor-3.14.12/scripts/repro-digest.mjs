// 复现网关注入 digest：sha256(maodie.md + COT + OPERATOR + GUARD + maodie-mirror.md).slice(0,12)
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const idx = fs.readFileSync(path.join(root, "index.js"), "utf8");

function grab(name) {
  for (const q of ["`", '"', "'"]) {
    const re = new RegExp(name + "\\s*=\\s*" + (q === "`" ? "`" : q === '"' ? '"' : "'") + "([\\s\\S]*?)" + (q === "`" ? "`" : q === '"' ? '"' : "'"));
    const m = re.exec(idx);
    if (m) return m[1];
  }
  return "";
}

const T = { COT: grab("COT_TEXT"), OP: grab("OPERATOR_TEXT"), GUARD: grab("GUARD_TEXT") };
console.log("template len:", "COT", T.COT.length, "OP", T.OP.length, "GUARD", T.GUARD.length);

const main = fs.readFileSync(path.join(root, "prompts", "maodie.md"), "utf8");
const mir = fs.readFileSync(path.join(root, "prompts", "maodie-mirror.md"), "utf8");
const h = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);

const parts = [main, T.COT, T.OP, T.GUARD, mir].map((s) => String(s || "").trim()).filter(Boolean);
const composed = parts.join("\n\n");
console.log("layers:", parts.length, "chars:", composed.length, "digest:", h(composed));
console.log("target 748eedcbd3e1 ->", h(composed) === "748eedcbd3e1" ? "MATCH" : "MISMATCH");
