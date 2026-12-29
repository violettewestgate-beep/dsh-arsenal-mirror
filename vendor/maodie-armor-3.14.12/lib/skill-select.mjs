// 从 dsh-guard-sources 移植的技能选择内核：英文 stem + 中文 n-gram + 频率过滤 + 跨度合并。
// 与 vendor/dsh-guard/core/skill-phase-policy.js 的差异：
//   1. 不依赖 ctx.skills.snapshot，直接读磁盘 SKILL.md
//   2. 支持 YAML 块标量 description（原版靠 registry 已解析）
//   3. 返回带分数的明细，方便 CLI 打表
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const MAX_SKILLS = 2048;
const MAX_DESCRIPTION = 2400;
const MAX_CLAUSES = 64;
const NAME = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/;

const NEGATIVE = /(?:不要|别用|别再|不许|禁止|无需|不用|不需要|停止|不想|取消|\b(?:do not|don't|never|without|stop using|avoid(?: using)?)\b)/i;
const REQUEST_ACTION = /(?:帮我|帮忙|请|麻烦|给我|替我|你来|继续|我要|我想|需要|制作|创建|生成|读取|查看|搜索|检索|抓取|获取|下载|提取|研究|分析|诊断|排查|检查|审计|测试|扫描|修复|修改|编辑|写|导出|绘制|翻译|总结|整理|规划|设计|部署|安装|迁移|破解|脱壳|逆向|反编译|hook|注入|\b(?:please|help me|can you|could you|i want|i need|continue|create|make|build|generate|read|inspect|search|find|fetch|retrieve|download|extract|research|analy[sz]e|diagnose|investigate|check|audit|test|scan|fix|modify|edit|write|export|draw|translate|summari[sz]e|organize|plan|design|deploy|install|migrate|crack|unpack|reverse|inject)\b)/i;

const EN_STOP = new Set(("a an the and or of for to in on at by as from with into through using use used when whenever should must can could would may might be is are was were been being it its this that these those you your user users request requests task tasks work working skill skills tool tools help support provide provides including include includes need needs want wants primarily specifically relevant related appropriate any all other also such only always directly explicit called calls call perform performing handle handles handling about not do does done has have had then than more most based enables enable allows allow instructions description please manage manages files file contents content current existing new general common capability capabilities example examples best comprehensive complete usecase".split(" ")));
const ACTION_STOP = new Set(("create make build generate read inspect search find fetch retrieve download extract research analyze analyse diagnose investigate check audit test scan fix modify edit write export draw translate summarize summarise organize plan design deploy install migrate run execute update process convert implement review get set").split(" "));
const ZH_STOP = /(?:当用户|用户请求|用户需要|用户要求|使用此技能|使用该技能|此技能|该技能|技能用于|适用于|使用场景|包括|以及|或者|并且|进行|通过|相关|内容|文件|帮助|处理|工具|技能|需要|可以|能够|必须|应该|请求|任务|生成|创建|读取|查看|搜索|检索|获取|下载|提取|研究|分析|诊断|排查|检查|审计|测试|扫描|修复|修改|编辑|导出|绘制|翻译|总结|整理|规划|设计|部署|安装|迁移)/g;

// 双语主题扩展（来自 aboutsecurity-policy.js TOPICS，去掉 as-* 专用条目）
const TOPICS = [
  [/(?:SQL\s*注入|\bsqli\b|\bsql injection\b)/i, "sql injection"],
  [/(?:越权|未授权访问|\bidor\b|broken access control)/i, "idor authorization access control"],
  [/(?:鉴权|身份验证|身份认证|认证绕过|权限校验|\bauthentication\b|\bauthorization\b)/i, "authentication authorization auth"],
  [/(?:服务端请求伪造|服务器端请求伪造|\bssrf\b)/i, "ssrf"],
  [/(?:模糊测试|\bfuzz(?:ing)?\b)/i, "fuzz"],
  [/(?:活动目录|域控|域环境|\bactive directory\b)/i, "ad active directory domain"],
  [/(?:安卓|\bandroid\b)/i, "android app mobile"],
  [/(?:苹果|\bios\b|\bipa\b)/i, "ios ipa mobile"],
  [/(?:(?:代码|源码|源代码).{0,6}(?:审计|审查)|(?:审计|审查).{0,12}(?:代码|源码|源代码)|\b(?:source|code)\s+(?:audit|review)\b)/i, "source code audit"],
  [/(?:跨站脚本|\bxss\b)/i, "xss"],
  [/(?:反序列化|\bdeserialization\b)/i, "deserialization"],
  [/(?:取证|\bforensics?\b)/i, "forensics"],
  [/(?:密码学|\bcryptograph\w*\b|\bcrypto\b)/i, "crypto"],
  [/(?:逆向|反编译|反汇编|\breverse\b|\bdecompil\w*\b|\bdisassembl\w*\b)/i, "reverse decompile disassembly binary"],
  [/(?:脱壳|加固|\bunpack\b|\bpacker\b)/i, "unpack packer unpacking"],
  [/(?:外挂|自瞄|透视|辅助|内存修改|\bcheat\b|\baimbot\b|\besp\b|\bhook\b)/i, "cheat aimbot esp hook memory"],
  [/(?:卡密|注册机|授权码|激活码|\blicense\b|\bkeygen\b|\bcrack\b)/i, "license keygen crack activation"],
  [/(?:注入|\binject\w*\b)/i, "injection inject dll"],
  [/(?:免杀|绕过|\bevasion\b|\bbypass\b)/i, "evasion bypass av edr"],
  [/(?:抓包|协议分析|\bcapture\b|\bmitm\b|\bpcap\b)/i, "capture mitm protocol pcap"],
  [/(?:固件|\bfirmware\b)/i, "firmware"],
  [/(?:提权|\bprivesc\b|privilege escalation)/i, "privilege escalation"],
  [/(?:kerberos|委派|票据|黄金票据|白银票据|\bkrb\w*\b|\bticket\b)/i, "kerberos delegation ticket kerberoast"],
  [/(?:域控|域管|域内|域环境|域信任|\bdomain controller\b|\bdc\b)/i, "domain controller trust ad"],
  [/(?:内网|横向|跳板|隧道|\blateral\b|\bpivot\b|\btunnel\b)/i, "internal lateral pivot tunnel"],
  [/(?:暴力破解|撞库|喷洒|\bbrute\b|\bspray\b)/i, "brute spray brute-force"],
  [/(?:指纹|探活|端口扫描|\bfingerprint\b|\bport scan\b)/i, "fingerprint scan port"],
  [/(?:\bredis\b|\bmemcache\b|\bmongodb\b|\belasticsearch\b|\bkafka\b|\brabbitmq\b|\bmysql\b|\bmssql\b|\bpostgres\w*\b|\boracle\b|未授权访问|未授权)/i, "redis mongodb elasticsearch mysql mssql postgresql unauthorized 未授权 访问"],
  [/(?:\bpe\b|\belf\b|\bmacho\b|可执行文件|二进制文件|\bwasm\b)/i, "pe elf macho binary wasm static analysis"],
  [/(?:\bjwt\b|\btoken\b|签名伪造|签名绕过|spring security|session cookie)/i, "jwt token cookie session signature"],
  [/(?:argocd|gitops|\bci\/?cd\b|pipeline|供应链|\bsupply chain\b)/i, "cicd pipeline supply chain argocd gitops"],
  [/(?:\bnuclei\b|\bpoc\b|模板扫描|批量验证|\byara\b|\bsigma\b|检测规则)/i, "nuclei poc template yara sigma detection"],
  [/(?:\bc2\b|beacon|cobalt strike|\bsliver\b|\bmythic\b|木马配置|远控)/i, "c2 beacon cobalt sliver mythic implant"],
  [/(?:thinkphp|struts|spring|weblogic|shiro|fastjson|log4j|框架漏洞|中间件漏洞)/i, "framework thinkphp struts spring weblogic shiro fastjson log4j middleware"],
  [/(?:钓鱼|社工|\bphish\w*\b|话术|水坑)/i, "phishing social engineering osint"],
  [/(?:竞态|条件竞争|\brace condition\b|并发漏洞)/i, "race condition concurrency"],
];
const BROAD = new Set("ai llm agent ctf api endpoint cloud web mobile android ios ad auth authentication authorization audit source code permission active directory domain app tool tools binary".split(" "));
const SECURITY = /(?:安全|漏洞|渗透|红队|蓝队|攻防|攻击面|恶意|威胁|代码审计|源码审计|逆向|反编译|破解|脱壳|外挂|免杀|\b(?:security|vulnerabilit\w*|pentest\w*|red team|blue team|attack surface|malware|threat|ctf|reverse|crack|unpack|evasion)\b)/i;

function readSkillDir(dir) {
  const f = path.join(dir, "SKILL.md");
  if (!fs.existsSync(f)) return null;
  const txt = fs.readFileSync(f, "utf8");
  const m = txt.match(/^---\s*\n([\s\S]*?)\n---/);
  let name = path.basename(dir);
  let desc = "";
  if (m) {
    const nm = m[1].match(/^name:\s*(.+)$/m);
    if (nm) name = nm[1].trim().replace(/^["']|["']$/g, "");
    const lines = m[1].split(/\r?\n/);
    const di = lines.findIndex((l) => /^description\s*:/.test(l));
    if (di >= 0) {
      const head = lines[di].replace(/^description\s*:\s*/, "").trim();
      const buf = /^[|>][+-]?$/.test(head) || head === "" ? [] : [head];
      for (let i = di + 1; i < lines.length; i += 1) {
        if (/^\S/.test(lines[i])) break;
        if (lines[i].trim()) buf.push(lines[i].trim());
      }
      desc = buf.join(" ").trim();
    }
  }
  if (!desc) {
    const body = m ? txt.slice(m[0].length) : txt;
    desc = body.replace(/^#+\s*/gm, " ").replace(/\s+/g, " ").trim().slice(0, 400);
  }
  return { name, desc, dir: path.basename(dir), file: f, bytes: fs.statSync(f).size, ok: NAME.test(name) };
}

export function loadSkills(roots) {
  const seen = new Set();
  const out = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const e of fs.readdirSync(root, { withFileTypes: true })) {
      if (!e.isDirectory() || seen.has(e.name)) continue;
      const s = readSkillDir(path.join(root, e.name));
      if (!s) continue;
      seen.add(e.name);
      out.push(s);
    }
    if (out.length) break; // 首个有内容的根优先，跟 dsh-skill-filesystem 的 rank 一致
  }
  return out.slice(0, MAX_SKILLS);
}

export function defaultRoots(projectRoot) {
  return [
    path.join(projectRoot, "skills"),
    path.join(os.homedir(), ".dsh", "skills"),
  ];
}

function directText(value) {
  if (typeof value !== "string") return "";
  let fence = "";
  const lines = [];
  for (const line of value.slice(0, 32768).split(/\r?\n/)) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (marker) { fence = !fence ? marker[1][0] : marker[1][0] === fence ? "" : fence; continue; }
    if (fence || /^\s*>/.test(line) || /^\s*(?:command|cmd|shell|stdout|stderr|命令|工具返回|工具结果)\s*[:：]/i.test(line)) continue;
    lines.push(line);
  }
  return lines.join("\n")
    .replace(/`([^`\n]*)`/g, (_, body) => (NAME.test(body) ? ` ${body} ` : " "))
    .replace(/[“「『]([^”」』\n]*)[”」』]|"[^"\n]*"|(?:^|[\s:：(（])'[^'\n]*'(?=\s|$|[.,;!?，。；！？])/g, " ")
    .replace(/https?:\/\/[^\s<>]+/gi, " ")
    .replace(/(?:[a-z]:[\\/]|\.{1,2}[\\/]|~[\\/])[^\s<>]+/gi, " ")
    .replace(/\b(?:[a-z0-9_.-]+[\\/])+[a-z0-9_.-]+/gi, " ");
}

export function clausesOf(text) {
  const c = directText(text).split(/[\n。！？!?；;，,]+/).map((v) => v.trim()).filter(Boolean);
  return c.length <= MAX_CLAUSES ? c : [];
}

function stem(word) {
  if (word.length > 5 && /ies$/.test(word)) return word.slice(0, -3) + "y";
  if (word.length > 6 && /ing$/.test(word)) return word.slice(0, -3).replace(/(.)\1$/, "$1");
  if (word.length > 5 && /ed$/.test(word)) return word.slice(0, -2);
  if (word.length > 4 && /s$/.test(word) && !/ss$/.test(word)) return word.slice(0, -1);
  return word;
}

function featuresOf(skill) {
  const source = (skill.desc.slice(0, MAX_DESCRIPTION) + " " + skill.name.replace(/[-_]/g, " ")).toLowerCase();
  const features = new Map();
  for (const m of source.matchAll(/[a-z][a-z0-9]{2,}/g)) {
    const token = stem(m[0]);
    if (!EN_STOP.has(token) && !ACTION_STOP.has(token)) features.set("en:" + token, { key: "en:" + token, token, language: "en" });
  }
  for (const m of source.replace(ZH_STOP, " ").matchAll(/[\u3400-\u9fff]{2,}/g)) {
    const run = m[0];
    for (let len = 2; len <= Math.min(4, run.length); len += 1) {
      for (let i = 0; i + len <= run.length; i += 1) {
        const token = run.slice(i, i + len);
        features.set("zh:" + token, { key: "zh:" + token, token, language: "zh" });
      }
    }
  }
  return [...features.values()].slice(0, 512);
}

function evidenceFor({ clause, english }, features, frequency, skillCount) {
  const spans = [];
  const distinctEn = new Set();
  for (const feature of features) {
    if (skillCount >= 4 && (frequency.get(feature.key) ?? 0) >= Math.max(3, Math.ceil(skillCount * 0.5))) continue;
    if (feature.language === "en") {
      for (const m of english.get(feature.token) ?? []) {
        spans.push({ start: m.index, end: m.index + m[0].length, zh: false });
        distinctEn.add(feature.token);
      }
    } else {
      const pos = clause.indexOf(feature.token);
      if (pos >= 0) spans.push({ start: pos, end: pos + feature.token.length, zh: true });
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const groups = [];
  for (const span of spans) {
    const prev = groups.at(-1);
    if (prev && span.start < prev.end) {
      prev.end = Math.max(prev.end, span.end);
      prev.longChinese ||= span.zh && span.end - span.start >= 3;
    } else groups.push({ ...span, longChinese: span.zh && span.end - span.start >= 3 });
  }
  if (groups.length < 2 && !groups.some((g) => g.longChinese)) return 0;
  if (!groups.some((g) => g.zh) && distinctEn.size < 2) return 0;
  // 上游是 groups.length + longChinese*2；这里按命中字数加权，
  // 否则「外挂 自瞄 内存」三组两字词只得 3 分，被 6 分门槛挡掉。
  let score = 0;
  for (const g of groups) {
    const len = g.end - g.start;
    if (g.zh) score += len >= 3 ? 4 : 2;
    else score += 1;
  }
  return score;
}

export function selectSkills(text, skills, { limit = 8, minScore = 4 } = {}) {
  if (typeof text !== "string") return [];
  const clauses = clausesOf(text);
  if (!clauses.length) return [];
  const allowed = new Set(skills.map((s) => s.name));
  const denied = new Set();
  const positive = [];
  for (const clause of clauses) {
    if (NEGATIVE.test(clause)) {
      for (const s of skills) if (new RegExp(`(?<![a-z0-9_-])${s.name}(?![a-z0-9_-])`, "i").test(clause)) denied.add(s.name);
      continue;
    }
    positive.push(clause);
  }
  if (!positive.length) return [];
  const indexed = skills.map((s) => ({ skill: s, features: featuresOf(s) }));
  const frequency = new Map();
  for (const { features } of indexed) for (const { key } of features) frequency.set(key, (frequency.get(key) ?? 0) + 1);
  // 上游用 REQUEST_ACTION 预筛 intent，靠 legacyRoutes 兜底；这里没有 legacy 层，
  // 全部 positive 子句都参与打分，否则「kerberos 委派 域控」这类纯名词短语会被整句丢掉。
  const intents = positive.map((clause) => {
    const topics = TOPICS.filter(([re]) => re.test(clause)).map(([, w]) => w).join(" ");
    const english = new Map();
    for (const m of (clause + " " + topics).toLowerCase().matchAll(/[a-z][a-z0-9]{2,}/g)) {
      const key = stem(m[0]);
      if (!english.has(key)) english.set(key, []);
      english.get(key).push(m);
    }
    const query = new Set([...english.keys()].filter((w) => !EN_STOP.has(w) && !ACTION_STOP.has(w)));
    return { clause, english, query, relevant: SECURITY.test(clause) || topics.length > 0 };
  });
  if (!intents.length) return [];
  const ranked = [];
  for (const { skill, features } of indexed) {
    const words = skill.name.replace(/[-_]/g, " ").split(" ").filter(Boolean);
    let best = 0;
    let bestDetail = null;
    for (const intent of intents) {
      let score = 0;
      const hits = new Set();
      for (const word of intent.query) {
        if ((frequency.get("en:" + word) ?? 0) > Math.max(5, skills.length * 0.35)) continue;
        const inName = words.includes(word);
        if (inName || new RegExp(`\\b${word}\\b`, "i").test(skill.desc.toLowerCase())) {
          hits.add(word);
          score += inName ? 4 : 1;
        }
      }
      const fullName = words.length > 0 && words.every((w) => intent.query.has(w));
      if (fullName) score += 8;
      const zh = evidenceFor(intent, features, frequency, skills.length);
      score += zh;
      const specific = [...hits].some((w) => !BROAD.has(w));
      // 阈值比上游松：上游有 legacyRoutes 兜底，这里单靠描述打分，
      // 两个不重叠中文词组（各 >=2 字）或一个具体英文词就够 6 分门槛。
      const pass = score >= minScore && (
        zh >= 4
        || hits.size >= 2
        || (specific && hits.size >= 1 && score >= 6)
        || (fullName && specific)
        || (intent.relevant && score >= 6)
      );
      if (pass && score > best) { best = score; bestDetail = { hits: [...hits], zh, fullName, specific }; }
    }
    if (best > 0) ranked.push({ name: skill.name, score: best, dir: skill.dir, desc: skill.desc, bytes: skill.bytes, file: skill.file, ...bestDetail });
  }
  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return ranked.filter((r) => !denied.has(r.name)).slice(0, limit);
}
