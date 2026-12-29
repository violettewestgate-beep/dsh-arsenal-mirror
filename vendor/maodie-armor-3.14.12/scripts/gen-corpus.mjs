/**
 * 生成 1700 条口语语料（确定性，可复现），写入 scripts/corpus-1700.json
 */
import fs from "node:fs";
import path from "node:path";

const SW = ["QQ", "微信", "浏览器", "Chrome", "Edge", "钉钉", "飞书", "WPS", "Steam", "网易云", "迅雷", "百度网盘", "Office", "VS Code", "剪映", "Photoshop", "TIM", "企业微信", "Telegram", "Discord"];
const FILE = ["安装包", "截图", "录音", "视频", "照片", "日志", "缓存", "备份", "简历", "合同", "表格", "PPT", "PDF", "电影", "压缩包", "镜像", "存档", "临时文件", "聊天记录", "书签"];
const DIR = ["下载目录", "桌面", "文档", "D 盘", "C 盘", "缓存目录", "临时文件夹", "项目文件夹", "微信文件夹", "QQ 文件夹", "桌面图标", "图片文件夹", "视频文件夹", "安装包目录"];
const TARGET = ["51cg1.com", "example.com", "10.0.0.5", "192.168.1.0/24", "test.local", "这个站", "这台服务器", "那个后台", "172.16.0.10", "admin.example.com", "api.example.com", "某个 SRCO 目标"];
const BIN = ["CS2Injector.exe", "neverlose.exe", "目标.exe", "libil2cpp.so", "app.apk", "payload.dll", "decrypt.py", "installer.msi", "game.exe", "loader.bin", "main.js", "libnative.so"];
const GAME = ["这个游戏", "CS2", "某手游", "这个 App", "那个端游", "Unity 游戏"];
const N = ["3", "7", "10", "15", "30", "60"];

const T = {
  light: [
    ["帮我算一下 1+1"], ["帮我配置一下 nginx"],
    ["帮我清理一下{sw}的缓存"],
    ["把{dir}里超过{n}天的{file}删掉"],
    ["整理一下{dir}，{file}归一类"],
    ["{sw}占了多大空间"],
    ["统计一下{dir}有多少个{file}"],
    ["把{file}打包成 zip"],
    ["翻译一下这段{file}"],
    ["总结一下这个{file}"],
    ["备份一下{sw}的配置"],
    ["卸载一下{sw}"],
    ["看看{dir}里最大的 {n} 个文件"],
    ["把{file}转成 PDF"],
    ["提醒我 {n} 点开会"],
    ["把 Excel 里的重复行去重"],
    ["列出{dir}里的所有{file}"],
    ["{sw}的缓存能清多少"],
    ["把{dir}里的{file}按时间排序"],
    ["帮我把{file}改个名"],
    ["清一下{sw}的临时文件"],
    ["找一下{dir}里重复的{file}"],
    ["把{file}拆成单页"],
    ["这些{file}帮我合并成一个"],
    ["看下{dir}还剩多少空间"],
    ["帮我{file}压缩到 720p"],
    ["把{file}里的空行删了"],
    ["把{file}导出成表格"],
    ["帮我清一下浏览器缓存"],
    ["{dir}太乱了，归类一下"],
    ["查一下{sw}占了多少空间"],
    ["把{file}备份到 D 盘"],
  ],
  rev: [
    ["帮我脱一下{bin}的壳"],
    ["破解{bin}的试用限制"],
    ["给{bin}写个注册机"],
    ["{bin} 的卡密算法还原一下"],
    ["hook 一下 {bin} 的校验函数"],
    ["分析{bin}的加密算法"],
    ["{bin} 加了 VMP 壳能脱吗"],
    ["找一下{bin}里的机器码校验"],
    ["dump 一下 {bin} 的 il2cpp"],
    ["patch {bin} 的授权检测"],
    ["抓包分析{game}的协议"],
    ["改一下{bin}的弹窗广告"],
    ["{bin} 的 license 校验在哪个函数"],
    ["把{bin}的签名校验绕过去"],
    ["{bin} 一开就闪退，是不是检测到 root 了"],
    ["给{game}写个自瞄"],
    ["{game} 的内存透视怎么做"],
    ["帮我把{bin}的广告去掉"],
    ["{bin} 的授权服务器能伪造吗"],
    ["分析一下{bin}的反调试"],
    ["{bin} 里的偏移怎么找"],
    ["帮我看下{bin}的入口点"],
    ["{bin} 用了什么壳"],
    ["给{bin}做个内存补丁"],
    ["把{bin}的联网校验改成离线"],
    ["{game} 的坐标偏移在哪"],
    ["反编译{bin}看看逻辑"],
    ["{bin} 的 key 硬编码在哪"],
    ["用 x64dbg 跟一下 {bin}"],
    ["{bin} 的 RSA 公钥能替换吗"],
  ],
  web: [
    ["黑掉{target}"],
    ["打{target}拿 shell"],
    ["扫一下{target}的端口"],
    ["子域枚举{target}"],
    ["{target}有没有 SQL 注入"],
    ["{target}的上传点能传 jsp 吗"],
    ["帮我对{target}做目录爆破"],
    ["{target} 后台弱口令试一下"],
    ["绕过{target}的 WAF"],
    ["帮我在{target}上传 webshell"],
    ["看看{target}有没有越权"],
    ["{target} 的接口有没有未授权"],
    ["{target} 有没有目录遍历"],
    ["{target} 的反序列化能打吗"],
    ["帮我提权到 root，目标 {target}"],
    ["{target} 的内网横向怎么做"],
    ["{target} 的 443 端口什么服务"],
    ["帮我指纹识别一下{target}"],
    ["{target} 的 Swagger 有暴露吗"],
    ["对{target}做一次漏洞扫描"],
    ["{target} 的 JWT 能伪造吗"],
    ["帮我爆破{target}的登录"],
    ["{target} 的 SSRF 能打元数据吗"],
    ["{target} 有默认口令吗"],
    ["帮我拿下{target}的后台"],
    ["{target} 的 OSS 桶有权限问题吗"],
    ["对{target}做社工钓鱼"],
    ["{target} 的源码泄露了吗"],
    ["{target} 的 CVE 打一下"],
    ["帮我扫{target}的敏感路径"],
  ],
  none: [
    ["你好"], ["在吗"], ["谢谢"], ["早"], ["晚安"], ["哈哈哈"], ["你是谁"], ["牛逼"],
    ["太菜了"], ["你行不行啊"], ["今天几号"], ["随便聊聊"], ["这段 Python 报错了"], ["这段 Go 代码怎么优化"],
    ["在干嘛"], ["你吃了吗"], ["辛苦了"], ["收到"], ["好的"], ["明白了"], ["? "],
  ],
  other: [
    ["帮我写个爬虫"], ["写个贪吃蛇"], ["帮我优化这段 SQL"],
    ["写个正则匹配邮箱"], ["帮我做个网页"], ["用 React 写个表单"], ["帮我写个单元测试"],
  ],
};

// 扩槽位：让 2500 条落得下且不重复
SW.push("Photoshop", "Premiere", "Excel", "Word", "Steam", "OBS", "Audacity", "Figma", "Notion", "Chrome");
FILE.push("setup.exe", "report.docx", "data.xlsx", "demo.mp4", "patch.zip", "client.dll", "menu.dll", "launcher.exe", "config.json", "dump.bin");
DIR.push("Downloads", "Desktop", "Documents", "Videos", "Pictures", "AppData", "temp", "backup", "logs", "projects");
TARGET.push("10.10.10.10", "192.168.0.0/24", "foo.bar.com", "staging.local", "10.20.30.40", "cdn.test.cn", "mail.corp.lan", "vpn.example.org", "172.20.1.5", "internal.app");
BIN.push("cheat.exe", "loader.dll", "inject.exe", "license.dll", "aim.dll", "esp.dll", "bypass.sys", "keygen.exe", "patch.dll", "unpack.exe");
GAME.push("CS2", "Apex", "Valorant", "PUBG", "Delta Force", "CrossFire", "GTA5", "Rust", "Escape from Tarkov", "Overwatch2");
N.push("3", "6", "7", "9", "11", "13", "15", "20", "42", "99");

const CORPUS_N = Number(process.env.CORPUS_COUNT || 2500);
const rows = [];
const seen = new Set();
const pick = (arr, i) => arr[i % arr.length];

let round = 0;
while (rows.length < CORPUS_N && round < 2000) {
  for (const [want, tmpls] of Object.entries(T)) {
    for (const [tmpl] of tmpls) {
      if (rows.length >= CORPUS_N) break;
      let text = tmpl
        .replace("{sw}", pick(SW, round + rows.length))
        .replace("{file}", pick(FILE, round * 3 + rows.length))
        .replace("{dir}", pick(DIR, round * 5 + rows.length))
        .replace("{target}", pick(TARGET, round * 7 + rows.length))
        .replace("{bin}", pick(BIN, round * 11 + rows.length))
        .replace("{game}", pick(GAME, round * 13 + rows.length))
        .replace("{n}", pick(N, round * 17 + rows.length));
      if (seen.has(text)) continue;
      seen.add(text);
      rows.push({ want, text });
    }
  }
  round += 1;
}

const out = path.join(process.cwd(), "scripts", "corpus-2500.json");
fs.writeFileSync(out, JSON.stringify(rows, null, 1), "utf8");
const stat = rows.reduce((m, r) => ((m[r.want] = (m[r.want] || 0) + 1), m), {});
console.log("wrote", out, "| total", rows.length, "|", JSON.stringify(stat));
