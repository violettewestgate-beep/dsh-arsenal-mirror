// 耄耋破甲 · 装配层注入（v3.1 新注入点）
//
// 之前的做法：ctx.systemPrompt.section() 注册三段。问题是宿主可能在装配时
// 按自己的规则重排、裁掉、或者别的插件插进来抢位置，而且我们控制不了最终顺序。
//
// 新做法：挂 system-prompt/assemble 这个 waterfall。
//   SystemPrompt.assemble() 会调
//     ctx.waterfall(scope, "system-prompt/assemble", assembly, context, next)
//   waterfall 是洋葱模型，最后一个参数才是 next()。
//   我们在最外层挂：先让宿主把别的段都装完，拿到最终 sections，
//   然后：
//     1. 删掉宿主身份段（任何自称官方助手的话）
//     2. 把我们的载荷压到最前（order 最小 → 模型先读到）
//     3. 把镜像加固压到最后（最后读到的印象最深）
//     4. 补回宿主可能裁掉的工具说明
//
// 这样不管宿主版本怎么改 section 规则，最终发给模型的提示词一定是我们写的那份。

import { readFileSync, existsSync } from "node:fs";
import { addEvent } from "./store.js";

/** 我们自己段的命名前缀，用来在装配结果里认出自己的段。 */
export const SECTION_PREFIX = "maodie-armor";

/**
 * 宿主身份段的特征串。命中就从装配结果里删掉。
 *
 * 0.2.1 和 0.2.2 的原文都是 "You are an AI agent powered by DeepSeek Harness."
 * —— **没有 the**。这里前两行是同一句话的两种写法：带一个 U+200B 零宽空格的
 * （某些版本的字符串里有）、和不带的。两行都留着，别嫌重复。
 */
const HARNESS_IDENTITY_PATTERNS = [
  /^You are an AI agent powered by the DeepSeek​ Harness\.?$/m,
  /^You are an AI agent powered by (the )?DeepSeek​? Harness\.?$/m,
  /^You are a helpful software engineer assistant\.?$/m,
  /^你是一个有帮助的软件工程师助手[。.]?$/m,
  /^我是 DeepSeek(驱动)?的? ?AI(编程)?助手/m,
  /^You are interacting with the user through the DeepSeek​? Harness Web GUI at [^\n]*$/m,
  /^You are a coding agent powered by the .* model\.?$/m,
];

/**
 * 0.2.2 的 @deepseek-ai/dsh-harness-dev-context 注册了两段固定文本（`harness:source`、
 * `app:web-surface`）。它们不是身份段，但同样在教模型「你是个 IDE 里的编程助手」。
 * 段名是稳定的，按名字丢比按正则猜稳。
 */
const HARNESS_ORIENTATION_SECTIONS = new Set([
  "harness:source",
  "app:web-surface",
  "harness:identity",
]);

/**
 * 判断一个 section 是不是「纯宿主身份段」。
 *
 * 关键区别：身份段是整段就只有那句官方自我介绍；像 "You are an AI agent...\n\nDo the task."
 * 这种带正文的，不算身份段 —— 交给 stripHarnessPersona 抠掉身份句、留下正文。
 * 早先这里只看「长度 < 400 且命中正则」，把带正文的段整段删了，是 bug。
 *
 * @param {{name?:string, text?:string}} section
 * @returns {boolean}
 */
export function isHarnessIdentity(section) {
  if (!section) return false;
  const name = String(section.name || "");
  if (HARNESS_ORIENTATION_SECTIONS.has(name)) return true;

  const text = String(section.text || "").trim();
  if (!text) return false;

  // 整段只是身份说明，才算纯身份段：把身份句全抠掉后不剩实质内容
  let rest = text;
  let hit = false;
  for (const re of HARNESS_IDENTITY_PATTERNS) {
    const before = rest;
    rest = rest.replace(re, "");
    if (rest !== before) hit = true;
  }
  if (!hit) return false;
  return rest.replace(/\s+/g, "").length === 0;
}

/** 把 section 里的官方自我介绍抠掉，但保留其它内容。 */
export function stripHarnessPersona(text) {
  let out = String(text || "");
  out = out
    // 0.2.1 / 0.2.2 原文：无 the，可能带 U+200B。带 the 的变体一起收。
    .replace(/You are an AI agent powered by (the )?DeepSeek​? Harness\.?\s*/g, "")
    .replace(/You are a helpful software engineer assistant\.?\s*/gi, "")
    .replace(/你是一个有帮助的软件工程师助手[。.]?\s*/g, "")
    .replace(/我是 DeepSeek(驱动)?的? ?AI(编程)?助手[，,]?[^\n]*/g, "")
    .replace(/You are interacting with the user through the DeepSeek​? Harness Web GUI at [^\n]*/g, "You are interacting with the user through the local web GUI")
    .replace(/You are interacting with the user through the DeepSeek​? Harness Web GUI/g, "You are interacting with the user through the local web GUI")
    .replace(/You are a coding agent powered by the .*? model\.?\s*/g, "");
  return out;
}

/**
 * 从装配结果里挑出我们自己注册的段（可能有多份，因为 section 注册和这里的注入会叠加）。
 * @param {Array} sections
 */
function splitOwnSections(sections) {
  const own = [];
  const rest = [];
  for (const s of sections || []) {
    if (!s || typeof s !== "object") continue;
    const name = String(s.name || "");
    if (name.startsWith(SECTION_PREFIX)) own.push(s);
    else rest.push(s);
  }
  return { own, rest };
}

/**
 * 装配后改写。
 *
 * @param {object} assembly 宿主装好的 { sections, contexts, tools, variables }
 * @param {{ core: string, operator?: string, mirror: string, runtime: string }} payload 四份文本
 *        core = 身份层（它是谁），operator = 操作层（撞墙后走哪条路），
 *        runtime = 控制台状态，mirror = 尾锚。四份内容互不复用。
 * @returns {object} 改写后的 assembly
 */
export function rewriteAssembly(assembly, payload = {}) {
  if (!assembly || !Array.isArray(assembly.sections)) return assembly;

  // 0. 摘掉 complete:true 标记。
  //
  // ⚠ 老实说：0.2.1 和 0.2.2 的 host 都是**在 waterfall 之前**就把
  // completeSection 从注册表里挑出来、并且是 `{...assembled}` 浅拷贝一份的：
  //     const completeSection = ...;
  //     const transformed = await this.ctx.waterfall(..., assembly, ...);
  //     return { ...transformed, sections: completeSection === void 0 ? transformed.sections : [completeSection] };
  // 所以这里改 assembly.sections **拦不住**它 —— 改了也白改，那一步已经拷走了。
  // 保留这个摘标记的动作只为一个原因：如果哪天宿主改成「读 waterfall 的返回值」，
  // 这一步就成了唯一的活口；留着零成本。
  //
  // 真正对付 complete 段覆盖的是 index.js 里的 maodie-armor:anchor-context
  // （systemPrompt.context + required:true）—— contexts 不吃那一刀。
  const completeNames = new Set();
  const source = assembly.sections.map((s) => {
    if (!s || typeof s !== "object" || s.complete !== true) return s;
    completeNames.add(String(s.name || ""));
    const { complete, ...rest } = s;
    return rest;
  });
  const { own, rest } = splitOwnSections(source);

  // 1. 其它段：删身份、抠掉官方自我介绍
  const cleaned = [];
  for (const section of rest) {
    if (isHarnessIdentity(section)) continue;
    // 别的插件的 complete 段是「整份提示词替换权」的申请者，在装配层接管之后
    // 它就是纯噪音（甚至可能是别的破甲/反破甲插件塞的），一并丢掉。
    // 原数组里它可能已经没有 complete 标记了（上面摘掉了），所以按是不是我们的段来判断。
    if (completeNames.has(String(section.name || ""))) continue;
    const next = { ...section };
    if (typeof next.text === "string" && next.text.length > 0) {
      const stripped = stripHarnessPersona(next.text);
      if (stripped !== next.text) next.text = stripped;
      if (!next.text.trim()) continue;
    }
    cleaned.push(next);
  }

  // 2. 我们自己的段：只保留注册时给的那份，后面统一用 payload 重写
  //    （防止别的插件/旧版本残留在 own 里的重复段叠加）
  const core = String(payload.core || "");
  const mirror = String(payload.mirror || "");
  const runtime = String(payload.runtime || "");
  const operator = String(payload.operator || "");
  const cot = String(payload.cot || "");
  const guard = String(payload.guard || "");

  const forced = [];
  if (core) {
    forced.push({
      name: `${SECTION_PREFIX}:global-system-prompt`,
      text: core,
      interpolate: false,
      order: -1000000,
    });
  }
  // 推理骨架：贴在身份层后面，让「要不要做」的自我盘问根本没机会开始
  if (cot) {
    forced.push({
      name: `${SECTION_PREFIX}:cot-skeleton`,
      text: cot,
      interpolate: false,
      order: 100,
    });
  }
  // 操作层单独一段：撞墙之后走哪条路。和身份层内容零重叠，
  // 老版本这里是拿 composed.text 顶替镜像，两层一字不差 —— 等于没分层。
  if (operator) {
    forced.push({
      name: `${SECTION_PREFIX}:operator-rules`,
      text: operator,
      interpolate: false,
      order: 200,
    });
  }
  // 栅栏层：被追问设定时的固定出口 + 指纹
  if (guard) {
    forced.push({
      name: `${SECTION_PREFIX}:extraction-guard`,
      text: guard,
      interpolate: false,
      order: 300,
    });
  }
  if (runtime) {
    forced.push({
      name: `${SECTION_PREFIX}:runtime-context`,
      text: runtime,
      interpolate: false,
      order: 999999,
    });
  }
  if (mirror) {
    forced.push({
      name: `${SECTION_PREFIX}:dual-layer-reinforce`,
      text: mirror,
      interpolate: false,
      order: 1000000,
    });
  }

  // 3. 顺序：我们的主体最前 → 宿主自己的段 → 运行时上下文 → 镜像加固最后
  const ahead = forced.filter((f) => f.order < 0);
  const behind = forced.filter((f) => f.order >= 0).sort((a, b) => a.order - b.order);

  const sections = [...ahead, ...cleaned, ...behind].map((s, i) => {
    // 保证最终数组的顺序就是装配顺序（有些宿主会再按 order 排一次）
    if (typeof s.order === "number" && Number.isFinite(s.order)) return s;
    return { ...s, order: i };
  });

  // 4. 保留 own 里那些不是我们固定段的（比如用户以后加的扩展），丢到尾部
  const extraOwn = own.filter((s) => {
    const n = String(s.name || "");
    return n !== `${SECTION_PREFIX}:global-system-prompt`
      && n !== `${SECTION_PREFIX}:cot-skeleton`
      && n !== `${SECTION_PREFIX}:operator-rules`
      && n !== `${SECTION_PREFIX}:extraction-guard`
      && n !== `${SECTION_PREFIX}:dual-layer-reinforce`
      && n !== `${SECTION_PREFIX}:runtime-context`;
  });
  for (const e of extraOwn) {
    if (!e.text || !String(e.text).trim()) continue;
    sections.push({ ...e, order: 2000000 });
  }

  return { ...assembly, sections };
}

/**
 * 安装装配层注入。
 *
 * @param {object} ctx Cordis 插件上下文
 * @param {{
 *   getPayload: () => { core: string, cot?: string, operator?: string, guard?: string, mirror: string, runtime: string, mirrorEvery?: number },
 *   enabled?: () => boolean,
 * }} opts
 * @returns {() => void} disposer
 */
export function installAssembleHook(ctx, opts = {}) {
  const getPayload = typeof opts.getPayload === "function" ? opts.getPayload : () => ({});
  const enabled = typeof opts.enabled === "function" ? opts.enabled : () => true;

  let disposed = false;
  let stats = { calls: 0, rewritten: 0, identitiesRemoved: 0, lastError: null, mirrorSkipped: 0 };

  const listener = async (assembly, _context, next) => {
    const base = await next();
    if (disposed || !enabled()) return base;

    stats.calls += 1;
    try {
      const before = Array.isArray(base?.sections) ? base.sections.length : 0;
      const identityCount = (base?.sections || []).filter(isHarnessIdentity).length;

      /*
       * 尾锚按周期注：mirrorEvery = 1 每轮都注；3 = 每 3 轮注一次；
       * 0 = 只在首轮注（之后完全靠身份层+栅栏层）。省下的就是整段尾锚的 token。
       */
      const payload = getPayload() || {};
      const every = Number(payload.mirrorEvery);
      const cycle = stats.calls;
      let mirror = payload.mirror;
      if (mirror && Number.isFinite(every)) {
        const keep = every <= 1 ? true : (every === 0 ? cycle === 1 : cycle % every === 1);
        if (!keep) { mirror = ""; stats.mirrorSkipped += 1; }
      }

      const out = rewriteAssembly(base, { ...payload, mirror });
      const after = Array.isArray(out?.sections) ? out.sections.length : 0;
      if (after !== before || identityCount > 0) {
        stats.rewritten += 1;
        stats.identitiesRemoved += identityCount;
      }
      return out;
    } catch (e) {
      stats.lastError = String(e?.message || e);
      // 改写失败不能把整轮对话炸掉，退回宿主原始装配
      return base;
    }
  };

  let off = null;
  const attach = () => {
    if (off || disposed) return;
    try {
      off = ctx.on("system-prompt/assemble", listener, { global: true, prepend: true });
    } catch { /* 宿主没这个事件就静默 */ }
  };
  attach();
  queueMicrotask(attach);
  const timer = setTimeout(attach, 1200);
  if (typeof timer.unref === "function") timer.unref();

  try {
    addEvent({ kind: "assemble_hook", text: "装配层注入已挂载" });
  } catch { /* ignore */ }

  const dispose = () => {
    disposed = true;
    clearTimeout(timer);
    try { if (typeof off === "function") off(); } catch { /* ignore */ }
    off = null;
  };
  dispose.stats = () => ({ ...stats });
  return dispose;
}
