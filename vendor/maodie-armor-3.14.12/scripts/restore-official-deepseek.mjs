import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const OFFICIAL = "https://api.deepseek.com";
for (const p of ["desktop", "headless"]) {
  const file = path.join(os.homedir(), ".dsh", "profiles", p, "cordis.patch.yml");
  if (!fs.existsSync(file)) { console.log(`[${p}] 无 profile`); continue; }
  const before = fs.readFileSync(file, "utf8");
  let s = before;

  s = s.replace(/^(\s*)baseURL:\s*!!js\s+"[^"]*"\s*$/gm, `$1baseURL: ${OFFICIAL}`);
  s = s.replace(/^(\s*)baseURL:\s*https?:\/\/127\.0\.0\.1[^\s]*\s*$/gm, `$1baseURL: ${OFFICIAL}`);
  s = s.replace(/^(\s*)apiKeyEnv:\s*MAGPIE_DS_KEY\s*$/gm, "$1apiKeyEnv: DEEPSEEK_API_KEY");
  s = s.split(/\r?\n/)
    .filter((l) => !/^\s*inferenceOrigin:\s*http:\/\/127\.0\.0\.1/.test(l))
    .filter((l) => !/^\s*allowLoopbackHttp:\s*true\s*$/.test(l))
    .join("\n");

  if (s !== before) {
    const bak = `${file}.bak-official-${Date.now()}`;
    fs.writeFileSync(bak, before, "utf8");
    fs.writeFileSync(file, s, "utf8");
    console.log(`[${p}] 改回官方，备份 ${path.basename(bak)}`);
  } else console.log(`[${p}] 无需改动`);

  const L = s.split(/\r?\n/);
  const show = (kw, n) => {
    const i = L.findIndex((l) => l.includes(kw));
    if (i < 0) return console.log(`  ${kw}: 无`);
    console.log(`  ${kw}: ` + L.slice(i, i + n).map((x) => x.trim()).filter(Boolean).join(" | "));
  };
  show("id: agent-default-model", 4);
  show("id: llm-deepseek", 5);
}
console.log("\n完成。重启 DSH 生效。");
