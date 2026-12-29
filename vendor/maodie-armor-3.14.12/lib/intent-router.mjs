// 移植自 vendor/dsh-guard/core/stage-policy.js + skill-phase-policy.js
// hasReaIntent  : 判定是否逆向任务（代码块/引用/否定句剔除）
// isTaskContinuation : "继续/好的/2" 不重置任务锚点
// phaseForExecution  : 工具调用 → 六阶段
// 与上游差异：上游依赖 ctx/agent/signal，这里只吃纯文本 + 工具名，能独立跑。

const LIMIT = 8192;
const MAX_CLAUSES = 64;
const REVERSE_TYPES = new Set(["exe", "dll", "elf", "so", "apk", "dex", "bin", "wasm", "o", "a", "dylib", "sys", "scr", "class", "jar", "ipa"]);
const FN = "(?:不要|别用|无需|不用|不需要|停止|禁止|\\b(?:do not|don't|never|without|avoid)\\b)";

function directLines(text) {
  let fence = "";
  const lines = [];
  for (const line of String(text).slice(0, LIMIT).split(/\r?\n/)) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (marker) { fence = !fence ? marker[1][0] : marker[1][0] === fence ? "" : fence; continue; }
    if (fence || /^\s*>/.test(line) || /^\s*(?:command|cmd|shell|stdout|stderr|tool(?: output| result)?|工具结果|工具返回|命令)\s*[:：]/i.test(line)) continue;
    lines.push(line);
  }
  return lines.join("\n")
    .replace(/`([^`\n]*)`/g, (_, body) => (body === "rea" ? " rea " : " "))
    .replace(/[“「『‘]([^”」』’\n]*)[”」』’]|"[^"\n]*"|(?:^|\s)'[^'\n]*'(?=\s|$|[.,;!?，。；！？])/g, " ");
}

const REA = /(?:逆向|反编译|反汇编|脱壳|混淆|恶意|木马|病毒|后门|勒索|二进制|固件|安卓|\b(?:reverse engineer\w*|decompil\w*|disassembl\w*|unpack\w*|obfuscat\w*|malicious|malware|trojan|virus|backdoor|ransomware|binary|binaries|firmware|android|wasm|webassembly|apk|dex)\b|\.(?:exe|dll|elf|so|apk|dex|bin|wasm|dylib|sys|class|jar|ipa)\b)/i;

export function hasReaIntent(text) {
  return directLines(text).split(/[\n。！？!?；;，,]+/)
    .some((clause) => !new RegExp(FN, "i").test(clause) && REA.test(clause));
}

export function isTaskContinuation(text) {
  if (typeof text !== "string") return false;
  const v = text.trim();
  if (/^(?:验证|校验|测试|检查|修改|修复|导出|生成报告)(?:一下|结果|吧)?[\s。.!！]*$/u.test(v)) return true;
  if (/^(?:继续(?:吧|处理|执行|做|看)?|接着(?:做|看)?|下一步|下一项|照做|好的?|可以|是的?|嗯|对|没错|完成了|已完成|[0-9]{1,3}|continue|go on|next|yes|ok(?:ay)?)[\s。.!！]*$/i.test(v)) return true;
  if (v.length <= 512 && !/(?:新任务|换个|换一个|另一个任务|不要|停止|取消)/i.test(v)
    && /^(?:然后|接下来|下一步|再|先)\s*(?:(?:帮我|给我)\s*)?(?:验证|校验|测试|检查|分析|定位|修复|修改|编辑|导出|整理|汇总|生成报告|提交报告).*/u.test(v)) return true;
  return v.length <= 256 && !/(?:新任务|换个|换一个|另一个任务|不要|停止|取消)/i.test(v)
    && (/^(?:继续|接着)\s*(?:(?:帮我|给我)\s*)?(?:查|检查|验证|分析|处理|执行|完善|排查|追踪|研究|读取|测试|提取|生成|导出|写|做|看).+/u.test(v)
      || /^(?:continue|go on)\s+(?:with|checking|testing|analyzing|working|investigating)\b.{1,220}$/i.test(v));
}

export const PHASES = Object.freeze({
  prepare: { key: "prepare", label: "准备与规划" },
  acquire: { key: "acquire", label: "收集与读取" },
  analyze: { key: "analyze", label: "分析与定位" },
  implement: { key: "implement", label: "修改与实现" },
  verify: { key: "verify", label: "验证与测试" },
  deliver: { key: "deliver", label: "整理与交付" },
});

const PHASE_PATTERNS = [
  ["prepare", /(?:规划|计划|制定方案|准备环境|初始化环境|\b(?:plan|prepare|initialize|initialise|outline)\b)/i],
  ["acquire", /(?:读取|阅读|查看|列出|列举|收集|获取|抓取|检索|搜索|下载|拉取|克隆|提取|\b(?:read|list|collect|fetch|retrieve|search|download|clone|extract|browse|open)\b)/i],
  ["analyze", /(?:分析|定位|诊断|排查|审计|研究|比较|对比|审查|调查|\b(?:analy[sz]e|diagnose|investigate|audit|research|compare|review|inspect|trace)\b)/i],
  ["implement", /(?:修改|编辑|写入|添加|删除|实现|修复|应用补丁|更新|创建|安装|迁移|重构|\b(?:edit|modify|write|add|delete|remove|implement|fix|patch|update|create|build|install|migrate|refactor)\b)/i],
  ["verify", /(?:验证|校验|运行测试|执行测试|回归测试|测试|检查语法|语法检查|检查健康|健康检查|\b(?:verify|validate|test|assert|lint)\b|\b(?:run|execute)\b.{0,32}\b(?:tests?|checks?|suite)\b|\bcheck (?:syntax|health|results?)\b)/i],
  ["deliver", /(?:交付|导出|汇总|总结|提交报告|生成报告|打包结果|\b(?:deliver|export|summari[sz]e|hand ?off|publish|package results|create (?:the )?(?:final )?report)\b)/i],
];

const TOOL_PHASE = new Map([
  ["rea_analyze", "analyze"], ["rea_tool_call", "analyze"], ["rea_tools", "acquire"],
  ...[ "read", "read_file", "glob", "grep", "list", "fetch", "search", "get_state", "snapshot", "open" ].map((n) => [n, "acquire"]),
  ...[ "edit", "edit_file", "write", "write_file", "apply_patch", "patch", "replace" ].map((n) => [n, "implement"]),
  ...[ "test", "run_tests", "verify", "validate", "lint" ].map((n) => [n, "verify"]),
  ...[ "export", "publish", "deliver" ].map((n) => [n, "deliver"]),
]);

export function phaseForExecution(name, description = "") {
  if (typeof name !== "string") return undefined;
  const base = name.toLowerCase().split(/\.|__|\//).at(-1);
  if (base === "skill") return undefined;
  const clauses = directLines(description).split(/[\n。！？!?；;，,]+/).filter((c) => c.trim() && !new RegExp(FN, "i").test(c));
  const intent = clauses.join("\n");
  const hits = PHASE_PATTERNS.map(([key, re], order) => ({ key, order, m: re.exec(intent) })).filter((x) => x.m)
    .sort((a, b) => a.m.index - b.m.index || b.m[0].length - a.m[0].length || a.order - b.order);
  if (hits.length) return PHASES[hits[0].key];
  return PHASES[TOOL_PHASE.get(base)];
}

// 耄耋 P0–P5 与上游六阶段的映射，供 maodie_re 复用阶段判定
export const RE_PHASE_MAP = Object.freeze({
  prepare: "P0", acquire: "P1", analyze: "P2", implement: "P3", verify: "P4", deliver: "P5",
});

export function reversePhaseOf(name, description) {
  const p = phaseForExecution(name, description);
  return p ? { phase: p.key, label: p.label, stage: RE_PHASE_MAP[p.key] } : null;
}

export function intentSummary(text) {
  return {
    reverse: hasReaIntent(text),
    continuation: isTaskContinuation(text),
    extensionHit: (String(text).match(REA)?.[0] ?? null),
    reverseTypes: [...REVERSE_TYPES].filter((ext) => new RegExp(`\\.${ext}\\b`, "i").test(String(text))),
  };
}
