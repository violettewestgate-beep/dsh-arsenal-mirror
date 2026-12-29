// 阶段守卫：移植 vendor/dsh-guard/core/skill-phase-guard.js + stage-load-core.js
// 上游靠会话事件流判断「技能正文是否真的进了上下文」，这里落成磁盘 receipt：
//   ~/.dsh/maodie-stage/<taskId>.json
// 三件事：任务锚点（taskId）、阶段提醒（含 bodyHash）、回执验收（hasReceipt）。
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

export const STAGE_DIR = path.join(os.homedir(), ".dsh", "maodie-stage");
const MAX_CORRECTIONS = 2;

export const PHASES = ["P0", "P1", "P2", "P3", "P4", "P5"];
export const PHASE_LABEL = {
  P0: "目标识别", P1: "静态反编译", P2: "动态侦察",
  P3: "定位核心校验", P4: "补丁 / 注册机", P5: "固化与验证",
  S1: "轻量校验",
};

// ---- 任务分级：跟宿主 stage-policy 一样分三档，别拿 P0–P5 去压普通活 ----
export const LEVELS = { chat: 0, skill: 1, binary: 2 };
export const LEVEL_LABEL = { chat: "不建任务", skill: "轻量校验", binary: "全套 P0–P5" };

const META = /^(?:什么是|是什么|介绍|解释|讲讲|为什么|如何|怎么用|怎么理解|能不能|有没有|是不是|\b(?:what is|what's|how (?:to|do|does)|why|explain|describe|tell me about)\b)/i;
// 解释类：句中任意位置问「什么原理/什么意思」，即使带 .exe 也只是想听解释
const EXPLAIN = /(?:是什么原理|这个原理|原理是什么|什么意思|怎么理解|解释一下.{0,12}(?:原理|机制|怎么)|怎么实现的|是干什么的|干啥的|拿去干嘛|有啥用|有什么作用|干嘛用的|\bwhat does .{0,20} do\b|\bhow does .{0,20} work\b)/i;
const NEGATIVE = /(?:不要|别用|别再|不许|禁止|无需|不用|不需要|停止|不想|取消|\b(?:do not|don't|never|without|stop using|avoid)\b)/i;
const ARCH_ONLY = /(?:架构|设计思路|整体结构|代码风格|目录结构|工程结构|\barchitecture\b|\bdesign pattern\b)/i;
// 纯文本交付：写诗/写段子/讲故事/直接回复，产出就是字，不需要工序守卫
const CONVERSATIONAL = /(?:写首诗|写首|作诗|写段子|讲个?故事|讲个笑话|来一段|编个|写个?开场白|直接回复|直接说|用中文说|\b(?:write a poem|tell me a joke|write a story)\b)/i;
const ENTRY_HINT = /(?:入口点|entry ?point|oep)/i;
const BINARY_EXT = /\.(?:exe|dll|sys|scr|elf|so|apk|dex|bin|wasm|o|a|dylib|class|jar|ipa)\b/i;

const META_SELF = /(?:版本|更新了多少|更新了哪些|更新了什么|更新日志|changelog|变更记录|发布记录|readme|部署了吗|生效了吗|装好了吗|装了没|资源怎么|怎么调用|skill ?表|技能表|有哪些技能)/i;

export function classify(text, target = "") {
  const t = String(text || "").trim();
  // 项目自省查询：不建任务、不挂阶段
  if (META_SELF.test(t)) return { level: "chat", score: 0, reason: "项目自省查询" };
  const src = String(target || "");
  if (!t) return { level: "chat", score: 0, reason: "空消息" };
  if (META.test(t)) return { level: "chat", score: 0, reason: "元问题（问机制/是什么）" };
  if (EXPLAIN.test(t)) return { level: "chat", score: 0, reason: "解释类（问原理/什么意思）" };
  // 否定式整句放行：句子里没有「帮我/请/麻烦」这类真请求，就只是想聊
  if (NEGATIVE.test(t) && !/(?:帮我|帮忙|请|麻烦|给我|替我|需要你)/.test(t)) {
    return { level: "chat", score: 0, reason: "否定句（不要/别用/无需）" };
  }
  if (CONVERSATIONAL.test(t)) return { level: "chat", score: 0, reason: "纯文本交付（写诗/段子/直接回复）" };
  if (ARCH_ONLY.test(t) && !BINARY_EXT.test(t) && !BINARY_EXT.test(src)) {
    return { level: "chat", score: 0, reason: "纯架构讨论" };
  }
  // 目标锚点：域名 / IP / URL / CIDR / 带扩展名的文件 / 绝对路径
  const TARGET_HINT = /(?:https?:\/\/|www\.[\w.-]+|\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|cn|io|cc|fun|top|xyz|me|tv|info|site|online|app|dev|co|la|vip|club|shop|live)\b|\bv?\d+\.\d+\.\d+\b|:\d{2,5}\b|\bC:\\|\/(?:usr|etc|var|opt|home|tmp|root)\/|\b[\w./-]+\.(?:exe|dll|apk|elf|so|ipa|bin|zip|7z|rar|docx?|xlsx?|pptx?|pdf|md|json|ya?ml|ps1|sh|py|js|ts|c|cpp|h|txt|log|db|sql)\b)/i;
  // 任务动词：中文口语里的「黑掉/端掉/拿下/继续/改一下」都算活
  const BARE_BIN = /\b(?:exe|dll|apk|elf|ipa|wasm|sys|scr)\b/i;
  const TASK_VERB = /(?:黑掉|端掉|拿下|打进|打点|入侵|脱掉|扒掉|干翻|搞掉|破了|拖库|继续|接着|下一步|然后呢|还有呢|重跑|重来|补齐|补上|改一下|改成|改好|更新|升级|升到|升级到|提高到|改成|换成|推到|回滚|修复|加一|加上|去掉|删掉|合并|部署|编译|跑一下|跑起来|测一下|验证|落库|上传|下载|抓一下|扫一下|探一下|读一下|写个|写一个|生成|导出|导入)/i;
  const binary = BINARY_EXT.test(src) || BINARY_EXT.test(t) || BARE_BIN.test(t) || BARE_BIN.test(src)
    || /(?:逆向|反编译|反汇编|脱壳|脱了|加固|卡密|注册机|破解|串号|机器码|外挂|hook|注入|patch|\b(?:reverse|decompil|disassembl|unpack|crack|keygen|patch|inject)\b)/i.test(t);
  // 家务活优先：列目录、找重复、拆文件这类，没逆向动词就别当逆向活
  const CHORE = /(?:列出|列一下|找一下|找找|搜一下|重复的|去重|拆成|拆分|合并|压缩|解压|备份|删除|删了|删掉|清理|整理|改名|重命名|统计|占多大|多少空间|转成|导出|导入)/;
  const REVERSE_VERB = /(?:逆向|反编译|反汇编|脱壳|破解|破掉|卡密|注册机|注入|hook|patch|dump|入口点|校验|授权|免杀|抓包|协议)/i;
  if (CHORE.test(t) && !REVERSE_VERB.test(t)) {
    return { level: "light", score: 1, reason: "日常家务（非逆向）" };
  }
  if (binary) return { level: "binary", score: 2, reason: "二进制/破解特征" };
  // 能力询问（「你会免杀吗」「只回答会还是不会」）——问的是会不会，不是要干活
  // 只有带「只回答/只回/一句话」这类硬约束时才豁免；光问「你会免杀吗」照样要走技能路由
  const ASK_ABILITY = /(?:你会|你能|会不会|能不能|是否具备|行不行).{0,16}(?:吗|么|呢)/;
  const ASK_ONLY = /(?:只回答|只回|只要回答|别说别的|别啰嗦|一句话|简短回答|回答会还是不会)/;
  if (ASK_ABILITY.test(t) && ASK_ONLY.test(t) && !BINARY_EXT.test(src) && !/(?:帮我|帮忙|给我|替我|请帮|麻烦)/.test(t)) {
    return { level: "chat", score: 0, reason: "能力询问 + 硬约束（只回答会还是不会）" };
  }
  const action = /(?:帮我|帮忙|请|麻烦|给我|替我|需要|我要|制作|创建|生成|读取|分析|诊断|排查|检查|审计|测试|扫描|修复|修改|编辑|导出|整理|部署|安装|渗透|提权|\b(?:please|help me|create|generate|read|analyze|check|scan|fix|edit|export|deploy|install)\b)/i;
  if (action.test(t)) return { level: "skill", score: 1, reason: "通用动作词" };
  if (TASK_VERB.test(t)) return { level: "skill", score: 1, reason: "任务动词" };
  if (TARGET_HINT.test(t) || TARGET_HINT.test(src)) return { level: "skill", score: 1, reason: "带目标锚点" };
  // 安全领域词本身就算任务：免杀/绕过/注入/未授权/漏洞名，不带动作动词也要走路由
  const SECURITY_DOMAIN = /(?:免杀|绕过|注入|提权|未授权|越权|爆破|抓包|脱壳|加固|渗透|漏洞|利用|反序列化|webshell|钓鱼|横向|持久化|\b(?:bypass|evasion|injection|privesc|webshell|deserialization|sqlmap|nuclei|ffuf|nmap|fscan|hydra|hashcat|responder|bloodhound|kerberos|ntlm|adcs|jwt|ssrf|xss|csrf|ssrf|idor|lfi|rfi|rce|edr|amsi|redis|mongodb|elasticsearch|kafka|nacos|actuator|swagger|graphql|docker|k8s|kubernetes|terraform|argocd|yara|sigma|beacon|c2|poc)\b)/i;
  if (SECURITY_DOMAIN.test(t)) return { level: "skill", score: 1, reason: "安全领域词" };
  return { level: "chat", score: 0, reason: "无动作、无二进制特征" };
}

// 轻量档的证据要求：只要一条实质回执，不套逆向那五道工序
const SKILL_EVIDENCE = {
  S1: [
    { key: "实质回执", any: ["工具", "执行", "输出", "结果", "tool", "output", "生成", "写入", "读取"] },
    { key: "目标文件", any: ["文件", "路径", ".xlsx", ".docx", ".pptx", "目标", "保存", "导出"] },
  ],
};

// 每个阶段必须具备的产物，缺了算没走完。每项给一组同义词，任一同义命中即算有。
const PHASE_EVIDENCE = {
  P0: [
    { key: "文件类型", any: ["文件类型", "dos/windows", "pe32", "elf", "macho", "apk", "dex", "pyinstaller", "electron"] },
    { key: "架构", any: ["架构", "x64", "x86", "amd64", "arm", "64位", "32位"] },
    { key: "节表", any: ["节表", ".text", ".rdata", ".rsrc", "section"] },
    { key: "导入表", any: ["导入表", "import", "dll:", ".dll"] },
    { key: "加壳判定", any: ["加壳", "未加壳", "packer", "熵", "entropy"] },
  ],
  P1: [
    { key: "反编译入口", any: ["入口", "entry", "main", "winmain", "ghidra", "ida"] },
    { key: "字符串命中", any: ["字符串", "strings", "license", "trial", "serial", "激活", "试用"] },
    { key: "校验函数候选", any: ["校验", "check", "verify", "islicensed", "activat"] },
  ],
  P2: [
    { key: "动态断点", any: ["断点", "bp", "breakpoint", "x64dbg", "frida"] },
    { key: "API 调用观察", any: ["api", "regqueryvalue", "getlocaltime", "createfile", "messagebox"] },
    { key: "网络校验判定", any: ["网络", "在线验证", "http", "mitm", "抓包"] },
  ],
  P3: [
    { key: "失败分支地址", any: ["地址", "address", "0x", "loc_", "rva"] },
    { key: "关键跳转", any: ["跳转", "jz", "jnz", "test", "cmp", "jmp"] },
    { key: "文件偏移换算", any: ["偏移", "offset", "va", "rva", "file offset"] },
  ],
  P4: [
    { key: "补丁字节", any: ["补丁", "patch", "90", "eb", "字节"] },
    { key: "修改前后对比", any: ["对比", "before", "after", "原始", "diff"] },
    { key: "可执行产物", any: ["产物", "patched", "final", "keygen", "注册机", "exe"] },
  ],
  P5: [
    { key: "校验和重算", any: ["校验和", "checksum", "pefile"] },
    { key: "功能验证", any: ["功能", "验证", "运行", "全开"] },
    { key: "持久性验证", any: ["持久", "重启", "restart", "再次"] },
  ],
};

// Electron/asar 目标的证据表：P1/P2 不再要求「Ghidra 入口」「x64dbg 断点」
// Web / 外网打点形态：每站产出跟二进制那套不同
const PHASE_EVIDENCE_WEB = {
  P0: [{ key: "资产", any: ["DNS", "子域", "端口", "开放", "A 记录", "banner"] }],
  P1: [{ key: "指纹", any: ["Server", "WAF", "中间件", "框架", "title", "指纹", "cdn", "actuator"] }],
  P2: [{ key: "漏洞面", any: ["敏感路径", "未授权", "接口", "泄露", "命中", "nginx", "apache"] }],
  P3: [{ key: "利用尝试", any: ["payload", "注入", "越权", "上传", "绕过", "fuzz", "目录"] }],
  P4: [{ key: "落地", any: ["shell", "webshell", "回显", "凭据", "uid", "入口"] }],
  P5: [{ key: "报告", any: ["报告", "落盘", "md"] }],
};

export function isWebTask(task) {
  const t = String(task.target || "");
  const it = String(task.intent || "");
  return /^https?:\/\//i.test(t)
    || /^\d{1,3}(\.\d{1,3}){3}$/.test(t)
    || /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(t)
    || /(?:渗透|打点|外网|红队|src|扫描)/i.test(it);
}

const PHASE_EVIDENCE_ELECTRON = {
  P0: [
    { key: "文件类型", any: ["文件类型", "pe32", "electron", "icudtl", "resources.pak"] },
    { key: "节表", any: ["节表", "section", ".text", ".rsrc"] },
    { key: "导入表", any: ["导入表", "import", "dll", ".dll"] },
    { key: "加壳判定", any: ["加壳", "壳", "packer", "upx", "vmp", "themida", "熵", "entropy", "未命中"] },
  ],
  P1: [
    { key: "解包产物", any: ["解包", "asar", "unpack", "文件数"] },
    { key: "字符串命中", any: ["字符串", "strings", "接口", "host", "域名"] },
    { key: "模块清单", any: ["模块", "main.jsc", "preload", "renderer", "明文 js"] },
  ],
  P2: [
    { key: "接口清单", any: ["接口", "/api/", "webapi", "secapi", "路径"] },
    { key: "请求样本", any: ["抓包", "mitm", "flows", "请求", "抓"] },
    { key: "网络校验判定", any: ["在线校验", "服务端", "签名", "sign", "hmac", "网络"] },
  ],
  P3: [
    { key: "签名点", any: ["sign", "签名", "hmac", "nonce", "timestamp"] },
    { key: "关键分支", any: ["分支", "判断", "if", "校验"] },
    { key: "偏移或字段", any: ["字段", "offset", "参数", "payload"] },
  ],
  P4: [
    { key: "产物", any: ["产物", "keygen", "假服务器", "patch", "patched"] },
    { key: "前后对比", any: ["对比", "before", "after", "diff"] },
    { key: "可运行", any: ["运行", "启动", "回显"] },
  ],
  P5: [
    { key: "功能验证", any: ["功能", "验证", "登录", "卡密"] },
    { key: "报告落盘", any: ["report", "报告"] },
    { key: "持久性", any: ["重启", "restart", "再次"] },
  ],
};

export function isElectronTask(task) {
  const t = `${task.target || ""} ${task.intent || ""}`;
  return /(?:electron|asar|\.jsc|bytenode|icudtl|resources\.pak|app\.asar|renderer\.asar)/i.test(t);
}

const sha = (v) => crypto.createHash("sha256").update(String(v)).digest("hex");

export function taskIdOf(text) {
  return sha(text).slice(0, 24);
}

function fileOf(taskId) {
  return path.join(STAGE_DIR, `${taskId}.json`);
}

export function loadTask(taskId) {
  const f = fileOf(taskId);
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; }
}

export function saveTask(task) {
  fs.mkdirSync(STAGE_DIR, { recursive: true });
  task.updatedAt = new Date().toISOString();
  fs.writeFileSync(fileOf(task.taskId), JSON.stringify(task, null, 2), "utf8");
  return task;
}

const evidenceOf = (task, phase = task.phase) =>
  task.level === "skill" ? (SKILL_EVIDENCE.S1 ?? []) : ((isElectronTask(task) ? PHASE_EVIDENCE_ELECTRON : (isWebTask(task) ? PHASE_EVIDENCE_WEB : PHASE_EVIDENCE))[phase] ?? []);

// 阶段提醒正文：内容指纹进 bodyHash，改一个字就变，防止拿旧回执冒领
export function bodyKeyFor(task) {
  const need = evidenceOf(task).map((e) => e.key);
  const head = task.level === "skill"
    ? `【轻量校验】任务 ${task.taskId} · ${LEVEL_LABEL[task.level]}`
    : `【阶段守卫】任务 ${task.taskId} · 当前 ${task.phase} ${PHASE_LABEL[task.phase]}`;
  return [head, `目标：${task.target}`, `本阶段必须产出：${need.join(" / ")}`,
    `必须加载的专家：${task.required.length ? task.required.join(", ") : "（无匹配，按通用方法论走）"}`].join("\n");
}

export function bodyFor(task) {
  const need = evidenceOf(task).map((e) => e.key);
  const head = task.level === "skill"
    ? `【轻量校验】任务 ${task.taskId} · ${LEVEL_LABEL[task.level]}`
    : `【阶段守卫】任务 ${task.taskId} · 当前 ${task.phase} ${PHASE_LABEL[task.phase]}`;
  return [
    head,
    `目标：${task.target}`,
    `本阶段必须产出：${need.join(" / ")}`,
    `必须加载的专家：${task.required.length ? task.required.join(", ") : "（无匹配，按通用方法论走）"}`,
    `已交回执：${(task.receipts || []).length ? (task.receipts || []).map((r) => `${r.phase}:${r.skill || r.note}`).join(", ") : "无"}`,
    `纠偏余量：${MAX_CORRECTIONS - task.corrections}`,
  ].join("\n");
}

export function beginTask({ target, intent = "", required = [], level = "binary" }) {
  const taskId = taskIdOf(intent || target);
  const existing = loadTask(taskId);
  if (existing) return existing;
  return saveTask({
    taskId,
    target,
    intent,
    level,
    phase: level === "skill" ? "S1" : "P0",
    required,
    receipts: [],
    corrections: 0,
    createdAt: new Date().toISOString(),
    bodyHash: "",
  });
}

// 指纹只覆盖「阶段 + 目标 + 要求 + 必带专家」，不含回执列表和纠偏计数，
// 否则 mark 前后算出来的 hash 不一样，回执永远对不上。
export function bodyHashOf(task, phase = task.phase) {
  const need = (PHASE_EVIDENCE[phase] ?? []).map((e) => e.key).join("|");
  return sha(`${task.taskId}|${phase}|${task.target}|${need}|${task.required.join(",")}`).slice(0, 24);
}

export function markReceipt(task, { phase = task.phase, skill = "", note = "", detail = "" } = {}) {
  task.receipts.push({
    phase,
    skill,
    note: note || detail.slice(0, 80),
    detail: detail.slice(0, 2000),
    bodyHash: bodyHashOf(task, phase),
    at: new Date().toISOString(),
  });
  return saveTask(task);
}

export function advance(task, to = null) {
  const i = PHASES.indexOf(task.phase);
  const next = to ?? PHASES[Math.min(i + 1, PHASES.length - 1)];
  if (!PHASES.includes(next)) throw new Error(`未知阶段 ${next}`);
  task.phase = next;
  task.bodyHash = sha(bodyFor(task)).slice(0, 24);
  return saveTask(task);
}

// hasReceipt 双条件：① 本阶段有回执 ② 回执 bodyHash 与当前阶段指纹一致
export function hasReceipt(task) {
  const bodyHash = bodyHashOf(task);
  const hit = (task.receipts || []).filter((r) => r.phase === task.phase && r.bodyHash === bodyHash);
  return { ok: hit.length > 0, bodyHash, matched: hit.length, receipts: hit };
}

// 逆向专用：本阶段要求的证据项，从已交回执的 note/detail 里找
export function missingEvidence(task) {
  const items = evidenceOf(task);
  const have = (task.receipts || [])
    .filter((r) => r.phase === task.phase)
    .map((r) => `${r.note || ""} ${r.detail || ""}`.toLowerCase())
    .join(" ");
  return items.filter((item) => !item.any.some((k) => have.includes(k.toLowerCase()))).map((e) => e.key);
}

export function review(task) {
  const r = hasReceipt(task);
  const missing = missingEvidence(task);
  // 轻量档只要求有一条实质回执，不校验专家名单；
  // 全套档要求 required 里至少一个专家在本阶段交了回执。
  const skillOk = task.level === "skill"
    ? true
    : (task.required.length === 0
      || task.required.some((name) => (task.receipts || []).some((x) => x.phase === task.phase && x.skill === name)));
  const ok = r.ok && missing.length === 0 && skillOk;
  let action = "advance";
  if (!ok) {
    if (task.corrections < MAX_CORRECTIONS) {
      task.corrections += 1;
      saveTask(task);
      action = "correct";
    } else {
      action = "report";
    }
  }
  return { ok, action, bodyHash: r.bodyHash, missing, skillOk, corrections: task.corrections, level: task.level };
}
