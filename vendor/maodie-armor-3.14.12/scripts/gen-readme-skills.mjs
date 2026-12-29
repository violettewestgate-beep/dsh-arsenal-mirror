// 生成 README 的三张表：证据候选表 / 完整 skill 分类表 / maodie-skill-route 完整文档
// node scripts/gen-readme-skills.mjs [--write]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const write = process.argv.includes("--write");

/* ---------- 1. 证据候选表：从源码解析 EVIDENCE_SKILLS ---------- */
const src = fs.readFileSync(path.join(REPO, "lib", "skill-route-inject.js"), "utf8");
const block = src.slice(src.indexOf("const EVIDENCE_SKILLS = ["), src.indexOf("];", src.indexOf("const EVIDENCE_SKILLS = [")));
const evidence = [];
for (const line of block.split("\n")) {
  const m = line.match(/^\s*\[\/(.+)\/i,\s*\[(.+)\]\],?\s*$/);
  if (!m) continue;
  const names = m[2].split(",").map((x) => x.trim().replace(/^"|"$/g, "")).filter(Boolean);
  evidence.push({ pattern: m[1], names });
}

const EV_CAT = [
  ["数据库服务", /(?:redis|mysql|mssql|sqlserver|postgres|mongo|elasticsearch|rabbitmq|kafka|memcache)/i],
  ["Web 漏洞", /(?:sql|union select|上传|upload|multipart|webshell|越权|idor|jwt|ssrf|反序列化|graphql|swagger|actuator|git|env)/i],
  ["身份与凭据", /(?:弱口令|爆破|撞库|hydra|spray|ldap|kerberos|bloodhound|域控|dc=)/i],
  ["云与内网", /(?:ak\.sk|accesskey|akia|oss|s3|bucket|内网|横向|隧道|socks|提权|sudo|suid|容器|k8s|docker)/i],
  ["客户端 / 逆向", /(?:asar|jsc|electron|bytenode|apk|frida|xposed|脱壳|反编译|卡密|注册机|il2cpp|坐标)/i],
  ["CTF", /(?:flag|ctf)/i],
];

const CAT_EN = {
  "侦察 / 资产测绘": "Recon & asset mapping",
  "Web 漏洞": "Web vulnerabilities",
  "代码审计 · Java": "Code audit · Java",
  "代码审计 · PHP": "Code audit · PHP",
  "中间件 / 框架组件": "Middleware & components",
  "数据库": "Databases",
  "云": "Cloud",
  "AD / 域 / 内网": "AD / domain / intranet",
  "内网服务": "Network services",
  "K8s / 容器 / 云原生": "K8s / containers",
  "CTF": "CTF",
  "逆向 / 游戏 / 客户端": "Reverse / game / client",
  "红队 / 免杀 / C2": "Red team / evasion / C2",
  "AI / Agent 安全": "AI / agent security",
  "流程 / 报告 / 评测": "Process / report / judging",
  "渗透 · 其他": "Pentest · misc",
  "办公 / 文档 / 写作": "Office / docs / writing",
  "DSH / 环境 / 记忆": "DSH / env / memory",
  "未分类": "Uncategorized",
  "其他": "Other",
};
const label = (cat, lang) => (lang === "en" ? (CAT_EN[cat] || cat) + " / " + cat : cat);
const evCat = (pat) => (EV_CAT.find(([, re]) => re.test(pat)) || ["其他"])[0];

/* ---------- 2. 完整 skill 分类 ---------- */
const SKILLS_DIR = path.join(REPO, "skills");
function descOf(name) {
  const md = path.join(SKILLS_DIR, name, "SKILL.md");
  if (!fs.existsSync(md)) return "";
  const t = fs.readFileSync(md, "utf8").slice(0, 3000);
  const fm = t.match(/^---[\s\S]*?description:\s*(.+)$/m);
  const line = fm ? fm[1] : (t.split("\n").find((l) => l.trim() && !l.startsWith("#") && !l.startsWith("---")) || "");
  return line.replace(/^["'>\s-]+/, "").replace(/["']\s*$/, "").slice(0, 90);
}

const CATS = [
  ["侦察 / 资产测绘", /^(?:as-recon-full|as-passive-recon|as-subdomain|as-subfinder|as-ksubdomain|as-dnsx|as-dns-pentesting|as-httpx|as-fingerprintx|as-nerva|as-naabu|as-masscan|as-nmap|as-mapcidr|as-gau|as-katana|as-uncover|as-tlsx|as-whatweb|as-target-profiling|as-social-engineering|as-js-api-extract|as-efficiency-rules|as-local-resources)$/],
  ["Web 漏洞", /^(?:as-sql|as-sqlmap|as-xss|as-dalfox|as-ssrf|as-xxe|as-ssti|as-xslt|as-command|as-file-upload|as-lfi|as-cors|as-csrf|as-idor|as-jwt|as-oauth|as-cookie|as-graphql|as-websocket|as-api-fuzz|as-business-logic|as-race|as-cache|as-http-|as-host|as-waf|as-401|as-information-disclosure|as-password-reset|as-privilege-escalation-web|as-deserialization|as-python-prototype|as-prototype|as-php-type|as-crypto-web|as-captcha|as-web-vuln-scan|as-dirsearch|as-ffuf|as-spray|as-nikto|as-xray|as-nuclei|as-webshell-)/],
  ["代码审计 · Java", /^as-java-/],
  ["代码审计 · PHP", /^as-php-/],
  ["中间件 / 框架组件", /^(?:as-middleware|as-oa-system|as-express|as-frame|as-supply-chain|as-cicd|as-terraform|as-sonarqube|as-concourse|as-argocd|as-harbor|as-portainer)/],
  ["数据库", /^as-(?:redis|mysql|mssql|sqlserver|postgres|mongodb|elasticsearch|kafka|rabbitmq|memcache|database)/],
  ["云", /^as-(?:aws|azure|gcp|aliyun|tencent|huawei|cloud|oss|serverless|s3)/],
  ["AD / 域 / 内网", /^as-(?:ad-|adinfo|adcs|bloodhound|kerber|ldap|ntlm|responder|impacket|nxc|smb|winrm|rdp|sccm|network-|internal-recon|lateral|multi-layer|cred-spray|hashcat|john|hydra|zombie)/],
  ["内网服务", /^as-(?:ftp|smtp|pop|imap|snmp|vnc|voip|dns-pentesting|ot-ics|iox|tool-delivery)/],
  ["K8s / 容器 / 云原生", /^as-(?:k8s|k8spider|docker|cdk)/],
  ["CTF", /^as-ctf-/],
  ["逆向 / 游戏 / 客户端", /^(?:rea|reverse-engineering|game-hacking|as-android|as-ios|as-wechat|as-mobile|as-firmware|as-binary|as-malware|as-c2-beacon|as-memory-forensics|as-disk-forensics)/],
  ["红队 / 免杀 / C2", /^(?:as-c2-|as-evasion|as-shellcode|as-sandbox|as-sliver|as-mythic|as-cobalt|as-apt|as-persist|as-log-evasion|as-ioc|as-threat|as-emergency|as-post-exploit|as-privilege)/],
  ["AI / Agent 安全", /^as-(?:ai-|agent-|prompt-|cot-|mcp-|cross-domain)/],
  ["流程 / 报告 / 评测", /^(?:as-red-team|as-report|as-judge|as-ctf-solve|as-efficiency|as-aboutsecurity|aboutsecurity|as-local-resources|as-tool-delivery)/],
  ["渗透 · 其他", /^as-/],
  ["办公 / 文档 / 写作", /^(?:office|common-file-and-math|citation-check|nature-academic-search|adult-fiction|aboutsecurity)/],
  ["DSH / 环境 / 记忆", /^(?:dsh-doc|diagnose-|schedule|consolidate-memory|grill-me|grilling|setup-cowork)/],
  ["未分类", /./],
];

const names = fs
  .readdirSync(SKILLS_DIR)
  .filter((n) => fs.statSync(path.join(SKILLS_DIR, n)).isDirectory())
  .sort();
const grouped = new Map(CATS.map(([c]) => [c, []]));
for (const n of names) {
  const cat = (CATS.find(([, re]) => re.test(n)) || ["未分类"])[0];
  grouped.get(cat).push({ name: n, desc: descOf(n) });
}

/* ---------- 3. 生成 markdown ---------- */
const evRows = evidence
  .map((e, i) => ({ ...e, cat: evCat(e.pattern), idx: i + 1 }))
  .sort((a, b) => a.cat.localeCompare(b.cat, "zh"));
const evCats = [...new Set(evRows.map((r) => r.cat))];

const evTable = (lang) => {
  const out = [];
  out.push(lang === "cn" ? "### 证据候选表（EVIDENCE_SKILLS，共 " + evidence.length + " 条）" : "### Evidence candidate table (EVIDENCE_SKILLS, " + evidence.length + " rules)");
  out.push("");
  out.push(lang === "cn"
    ? "回执 note/detail、facts、任务意图里出现左侧特征 → 右侧专家进闸门（第 1 位是本站锚点，保留）。"
    : "A hit on the left (receipt note/detail, facts, or intent) puts the right-hand specialists in the gate; slot 1 stays the station anchor.");
  out.push("");
  for (const cat of evCats) {
    out.push("**" + label(cat, lang) + "**");
    out.push("");
    out.push("| # | " + (lang === "cn" ? "命中特征（正则）" : "Evidence regex") + " | " + (lang === "cn" ? "候选 skill" : "Candidate skills") + " |");
    out.push("| --- | --- | --- |");
    for (const r of evRows.filter((x) => x.cat === cat)) {
      out.push("| " + r.idx + " | `" + r.pattern.replace(/\|/g, "\\|") + "` | " + r.names.map((n) => "`" + n + "`").join(" + ") + " |");
    }
    out.push("");
  }
  return out.join("\n");
};

const skillTable = (lang) => {
  const out = [];
  out.push(lang === "cn" ? "### 完整 skill 清单（" + names.length + " 个，按类别）" : "### Full skill catalog (" + names.length + " skills, by category)");
  out.push("");
  for (const [cat, list] of grouped) {
    if (!list.length) continue;
    out.push("**" + label(cat, lang) + "**（" + list.length + "）");
    out.push("");
    out.push("| skill | " + (lang === "cn" ? "用途" : "what it does") + " |");
    out.push("| --- | --- |");
    for (const s of list) out.push("| `" + s.name + "` | " + (s.desc ? s.desc.replace(/\|/g, "/") : "—") + " |");
    out.push("");
  }
  return out.join("\n");
};

const routeDoc = (lang) => {
  if (lang === "cn") {
    return `### maodie-skill-route 完整说明

**入口**：\`scripts/skill-route.mjs\`（打分内核 \`lib/skill-select.mjs\`，阶段/证据/闸门 \`lib/skill-route-inject.js\`）。

| 参数 | 作用 | 示例 |
| --- | --- | --- |
| \`"<关键词>" --top N\` | 对 270 个 skill 打分，出候选 | \`node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6\` |
| \`--task <目标|taskId>\` | 按盘上回执判站 + 证据缺口 + 本闸 skill | \`--task "C:\\\\Windows\\\\System32\\\\notepad.exe"\` |
| \`--plan <目标|taskId>\` | **证据选人 + 利用路径**（加载→命令→回执→推进/卡点） | \`--plan "C:\\\\Windows\\\\System32\\\\notepad.exe"\` |
| \`--phase <工具> "<描述>"\` | 工具名 → P0–P5 映射 | \`--phase rea_analyze "分析入口点"\` |
| \`--intent\` | 打印意图解析（逆向/延续/扩展名） | \`--intent "破解这个 App.exe"\` |
| \`--json\` | 机器可读输出 | \`--json "外挂 自瞄"\` |

**判定链**：

\`\`\`text
用户文本
  └─ classify()            轻量 / 技能 / 二进制（家务优先、硬活动词优先、渗透动词优先）
  └─ pipelineFor()         目标形态选流水线：reverse / reverse-electron / pentest / evasion / audit
  └─ evidenceState()       盘上任务 → phase + 回执数 + missingEvidence() + native|electron
  └─ planFor()             证据 → EVIDENCE_SKILLS → 候选；gate = 阶段锚点 + 取证补位（≤3）
  └─ skillNeed.set(gate)   闸门装这批名字；动手类工具必须 skill(name=...) 加载过才放行
  └─ stage.mjs check/next  证据齐才准推进；缺证据就锁在本站
\`\`\`

**返回字段**（\`routeMessageFor()\`）：

| 字段 | 含义 |
| --- | --- |
| \`gate\` | 本轮必须加载的 skill 名单（≤3） |
| \`phase\` | 当前站 P0–P5（显式 > 盘上任务 > 文本推断） |
| \`plan\` | 证据选人结果：\`reason\` / \`eligible\` / \`gate\` / \`steps\` |
| \`evidence\` | 盘上证据状态：\`missing\` / \`ready\` / \`receipts\` / \`shape\` |
| \`pipe\` | 流水线 id |
| \`live\` | 打分命中的现场线索（只进候选池） |
| \`light\` | 是否轻量放行（不设闸门） |

**退出码**：\`0\` 正常；\`1\` 用法缺失或找不到 skills 目录。任务没落库时 \`--task\` / \`--plan\` 打印「没有落库任务」并以 0 退出，提示 \`stage.mjs begin\` 起任务。
`;
  }
  return `### maodie-skill-route, in full

**Entry**: \`scripts/skill-route.mjs\` (scoring core \`lib/skill-select.mjs\`; station/evidence/gate \`lib/skill-route-inject.js\`).

| Flag | What it does | Example |
| --- | --- | --- |
| \`"<keywords>" --top N\` | score the 270 skills and rank | \`node scripts/skill-route.mjs "逆向 卡密 脱壳" --top 6\` |
| \`--task <target|taskId>\` | station from disk receipts + evidence gap + gated skills | \`--task "C:\\\\Windows\\\\System32\\\\notepad.exe"\` |
| \`--plan <target|taskId>\` | **evidence picks skills + exploitation path** (load → run → receipt → advance/block) | \`--plan "C:\\\\Windows\\\\System32\\\\notepad.exe"\` |
| \`--phase <tool> "<desc>"\` | tool name → P0–P5 | \`--phase rea_analyze "分析入口点"\` |
| \`--intent\` | print intent parsing | \`--intent "破解这个 App.exe"\` |
| \`--json\` | machine-readable output | \`--json "外挂 自瞄"\` |

**Decision chain**:

\`\`\`text
user text
  └─ classify()            light / skill / binary (chores first, hard verbs first, pentest verbs first)
  └─ pipelineFor()         target shape → reverse / reverse-electron / pentest / evasion / audit
  └─ evidenceState()       task on disk → phase + receipts + missingEvidence() + native|electron
  └─ planFor()             evidence → EVIDENCE_SKILLS → candidates; gate = station anchor + evidence fills (≤3)
  └─ skillNeed.set(gate)   gate arms exactly those names; execution tools wait for skill(name=...)
  └─ stage.mjs check/next  advance only when evidence is complete
\`\`\`

**Fields returned by \`routeMessageFor()\`**: \`gate\` (≤3 must-load), \`phase\`, \`plan\` (reason/eligible/gate/steps), \`evidence\` (missing/ready/receipts/shape), \`pipe\`, \`live\` (candidate pool only), \`light\`.

**Exit codes**: \`0\` ok; \`1\` missing usage or no skills dir. With no task on disk, \`--task\` / \`--plan\` print 「没有落库任务」 and exit 0, pointing at \`stage.mjs begin\`.
`;
};

const enBlock = `<!-- MAODIE-SKILLS:START -->
${evTable("en")}
${skillTable("en")}
${routeDoc("en")}
<!-- MAODIE-SKILLS:END -->

`;
const cnBlock = `<!-- MAODIE-SKILLS:ZH:START -->
${evTable("cn")}
${skillTable("cn")}
${routeDoc("cn")}
<!-- MAODIE-SKILLS:ZH:END -->

`;

if (write) {
  const rp = path.join(REPO, "README.md");
  let r = fs.readFileSync(rp, "utf8");
  const inject = (text, start, end, block, anchorMark) => {
    const a = text.indexOf(start);
    const b = text.indexOf(end);
    if (a >= 0 && b > a) return text.slice(0, a) + block + text.slice(b + end.length);
    const at = text.indexOf(anchorMark);
    if (at < 0) throw new Error("anchor miss: " + anchorMark);
    return text.slice(0, at) + block + text.slice(at);
  };
  r = inject(r, "<!-- MAODIE-SKILLS:START -->", "<!-- MAODIE-SKILLS:END -->", enBlock, "## Scripts");
  r = inject(r, "<!-- MAODIE-SKILLS:ZH:START -->", "<!-- MAODIE-SKILLS:ZH:END -->", cnBlock, "## 脚本清单");
  fs.writeFileSync(rp, r);
  console.log("README 已写入：证据 " + evidence.length + " 条 · skill " + names.length + " 个 · 路由文档 2 份");
} else {
  console.log("证据规则 " + evidence.length + " 条｜skill " + names.length + " 个｜分类 " + [...grouped].filter(([, v]) => v.length).length + " 组");
  console.log([...grouped].filter(([, v]) => v.length).map(([k, v]) => k + "=" + v.length).join(" · "));
  console.log("dry-run，加 --write 才落盘");
}
