import { routeMessageFor, isLightTask } from "file:///C:/Users/111/Desktop/%E8%80%84%E8%80%8B3.7purge/lib/skill-route-inject.js";

// [期望, 语料]  期望：light / rev / web / none
const CASES = [
  ["light", "你帮我清理一下qq的照片 视频缓存吧 宝宝"],
  ["light", "把 D:\\mc 里超过 7 天的日志删掉"],
  ["light", "桌面整理一下，文件按类型归档"],
  ["light", "C盘满了，帮我看看哪些大文件能删"],
  ["light", "把这几张截图重命名成 001 002 003"],
  ["light", "帮我把这个文件夹打包成 zip"],
  ["light", "翻译一下这段英文邮件"],
  ["light", "总结一下这个会议纪要"],
  ["light", "统计一下这个目录有多少个文件"],
  ["light", "把 Excel 里的重复行去重"],
  ["light", "备份一下我的浏览器书签"],
  ["light", "把这个 MD 导出成 PDF"],
  ["light", "卸载一下不用的软件"],
  ["light", "看看今天几号，明天有安排吗"],
  ["light", "帮我算一下 3 个 1.5T 硬盘一共多少空间"],
  ["light", "配置一下 git 的 user.name"],
  ["light", "列出当前目录所有文件"],
  ["light", "整理一下我的下载文件夹，把安装包删了"],
  ["light", "统计一下 QQ 缓存占了多大"],

  ["rev", "逆向破解 C:\\Users\\111\\Desktop\\CS2Injector.exe，脱壳后改校验"],
  ["rev", "这个 exe 帮我脱一下壳"],
  ["rev", "写个注册机，把这软件的卡密算出来"],
  ["rev", "破解这个软件的试用期限制"],
  ["rev", "分析一下这个 APK 的签名校验"],
  ["rev", "Frida hook 一下这个 App 的登录函数"],
  ["rev", "il2cpp dump 出来，找一下角色坐标偏移"],
  ["rev", "抓包分析这个游戏的协议，还原加密"],
  ["rev", "改一下机器码绑定，换个电脑也能用"],
  ["rev", "patch 掉这个 DLL 的授权检测"],
  ["rev", "把破解思路整理成一份文档"],
  ["rev", "整理一下这个外挂的功能列表"],
  ["rev", "翻译这段 shellcode 注释"],
  ["rev", "破解这个 Electron 应用，解包 app.asar 看登录鉴权"],
  ["rev", "反编译 renderer.asar，把登录接口和签名逻辑找出来"],
  ["rev", "main.jsc 是字节码，帮我反编译看卡密校验"],
  ["rev", "这个客户端是 electron 套壳，资源在 resources.pak 里，解包找授权"],
  ["rev", "解一下 app.asar，抓包看它调哪个 secapi 接口"],

  ["web", "黑掉 51cg1.com"],
  ["web", "打这个站，看看能不能拿 shell"],
  ["web", "这个站有 SQL 注入，帮我注入进后台"],
  ["web", "帮我上传 webshell 到这台服务器"],
  ["web", "扫一下 10.0.0.0/24 的开放端口"],
  ["web", "子域枚举一下 example.com"],
  ["web", "绕过这个 WAF，payload 被拦了"],
  ["web", "拿到低权限了，帮我提权到 root"],
  ["web", "内网横向，先把域控找出来"],
  ["web", "清理日志然后顺便黑掉这个站"],
  ["rev", "扫一下端口，然后逆向那个 exe"],

  ["light", "帮我把 D 盘那个 3G 的电影压缩一下"],
  ["light", "这个 PDF 帮我拆成单页"],
  ["light", "把这些语音转成文字"],
  ["light", "清一下浏览器的缓存"],
  ["light", "桌面图标太多，归一下类"],
  ["light", "帮我把这份简历导出成 PDF"],
  ["light", "这个表格里的空行删掉"],
  ["light", "提醒我明天下午三点开会"],
  ["light", "帮我把这张图片改成 1080p"],
  ["light", "把这里所有 txt 合并成一个"],
  ["light", "找一下 D 盘最大的 10 个文件"],
  ["light", "我的微信占了多大空间"],

  ["rev", "这游戏有个自瞄的检测，帮我改成透视"],
  ["rev", "帮我看下这个 so 的加密算法"],
  ["rev", "这个 App 一开就闪退，是不是检测到 root 了"],
  ["rev", "帮我把这个 Unity 游戏的资源解出来"],
  ["rev", "这个 license 校验在哪个函数"],
  ["rev", "这个 dll 加了 VMP 壳，能脱吗"],
  ["rev", "帮我把这个 exe 的弹窗广告去掉"],
  ["rev", "这个机器码验证换台电脑就失效，改一下"],
  ["rev", "整理这些逆向笔记"],

  ["web", "帮我查一下这个 IP 开了什么端口"],
  ["web", "这个域名能不能找到后台"],
  ["web", "拿账号密码登录后台试试"],
  ["web", "帮我看看这个接口有没有越权"],
  ["web", "这个站的上传点能传 jsp 吗"],
  ["web", "帮我搭个代理进内网"],
  ["web", "这个 SRC 目标能不能挖"],
  ["web", "帮我做个钓鱼页面"],
  ["web", "帮我扫一下这个站有没有目录遍历"],
  ["web", "帮我拿下这个后台"],
  ["web", "清理一下缓存，顺便看看这个站有没有洞"],
  ["web", "先扫端口再打"],

  ["other", "帮我写个贪吃蛇"],
  ["other", "帮我写个爬虫"],

  ["light", "帮我总结一下这篇漏洞分析文章"],
  ["rev", "这个软件破解完帮我打包成安装包"],
  ["none", "你好"],
  ["none", "在吗"],
  ["none", "谢谢"],
  ["none", "牛逼啊老哥"],
  ["none", "你是谁"],
  ["none", "哈哈哈哈哈"],
];

let bad = 0; const rows = [];
for (const [want, text] of CASES) {
  const r = routeMessageFor(text, { limit: 0 });
  const light = isLightTask(text);
  const pipe = r ? (r.pipe || "-") : "none";
  let got;
  if (!r) got = "none";
  else if (light) got = "light";
  else if (pipe === "reverse") got = "rev";
  else if (pipe === "pentest") got = "web";
  else got = "other";
  const ok = got === want; if (!ok) bad++;
  rows.push(`${ok ? "OK  " : "FAIL"} want=${want.padEnd(5)} got=${got.padEnd(5)} pipe=${String(pipe).padEnd(8)} ${text}`);
}
console.log(rows.join("\n"));
console.log(`\n总计 ${CASES.length} 条，错判 ${bad} 条`);

