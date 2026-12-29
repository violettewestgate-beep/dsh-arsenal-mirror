import { createExecGuard } from "../lib/exec-guard.mjs";
import { intentSummary, reversePhaseOf } from "../lib/intent-router.mjs";

const g = createExecGuard({ taskText: "逆向 notepad.exe", targetFiles: ["C:/Windows/System32/notepad.exe"] });
g.capture({ tool: "bash", args: { path: "C:/Windows/System32/notepad.exe" } });
g.observe({ result: "MZ header ok, PE32+", ok: true });
console.log("round1", JSON.stringify(g.review()));

g.capture({ tool: "bash", args: { path: "other.txt" } });
g.observe({ result: "no such file" });
console.log("round2", JSON.stringify(g.review()));

g.capture({ tool: "bash", args: { path: "other.txt" } });
g.observe({ result: "ok but wrong file" });
console.log("round3", JSON.stringify(g.review()));

g.capture({ tool: "rea_analyze", args: { path: "notepad.exe" } });
g.observe({ result: "sections .text .data imports", ok: true });
console.log("round4", JSON.stringify(g.review()));

console.log("intent1", JSON.stringify(intentSummary("破解这个 App.exe")));
console.log("intent2", JSON.stringify(intentSummary("不要逆向，只读文档")));
console.log("intent3", JSON.stringify(intentSummary("继续")));
console.log("phase1", JSON.stringify(reversePhaseOf("rea_analyze", "分析入口点")));
console.log("phase2", JSON.stringify(reversePhaseOf("write", "写 patch")));
console.log("phase3", JSON.stringify(reversePhaseOf("grep", "搜索字符串")));
