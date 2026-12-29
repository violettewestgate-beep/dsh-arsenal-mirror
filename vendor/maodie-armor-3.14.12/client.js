(() => {
  try {
    /* 耄耋破甲 (maodie-armor) 3.1 客户端
       功能：输入框上方状态条 + 设置抽屉 + 内嵌控制台（shell.overlay）

       为什么不用 window.open：Electron 默认拦新窗口，target=_blank 也一样，
       点了就是没反应。控制台改成宿主内 overlay + iframe 直接塞进来。 */
    window.__ModuleLoader__.load({
      id: "maodie-armor",
      factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

        var react = require("react");
        var h = react.createElement;
        var useState = react.useState;
        var useEffect = react.useEffect;
        var useRef = react.useRef;
        var useCallback = react.useCallback;

        var inject = ["slots"];

        /* 与 lib/console.js 的 API_PREFIX 保持一致 */
        var API = "/maodie/api";
        var CONSOLE_URL = "/maodie";
        /* 兜底：宿主没挂 webServer 时，配置服务仍在 47100 */
        var CONFIG_FALLBACK = "http://127.0.0.1:47100";

        var ANIM = "@keyframes mdpulse{0%,100%{box-shadow:0 0 2px rgba(16,185,129,.5);opacity:1}50%{box-shadow:0 0 14px rgba(16,185,129,1);opacity:.55}}@keyframes mdflash{0%{transform:scale(1)}30%{transform:scale(1.09)}100%{transform:scale(1)}}";

        var WRAP = { display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", width: "100%" };
        var BADGE = {
          display: "inline-flex", alignItems: "center", gap: "6px", width: "fit-content",
          padding: "4px 12px", borderRadius: "999px",
          border: "1px solid rgba(255,255,255,0.42)",
          background: "rgba(255,255,255,0.30)",
          backdropFilter: "blur(20px) saturate(180%)",
          WebkitBackdropFilter: "blur(20px) saturate(180%)",
          boxShadow: "0 4px 18px rgba(0,0,0,0.10), inset 0 1px 0 rgba(255,255,255,0.9)",
          color: "#1c1c1e", fontSize: "11px", lineHeight: "16px",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Segoe UI', sans-serif",
          userSelect: "none", whiteSpace: "nowrap", cursor: "pointer",
        };
        var DOT = { width: "6px", height: "6px", borderRadius: "50%", background: "#34c759", flex: "none" };
        var ICON_BTN = {
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          width: "22px", height: "22px", padding: "0", borderRadius: "50%",
          border: "1px solid rgba(255,255,255,0.55)",
          background: "rgba(255,255,255,0.26)",
          backdropFilter: "blur(16px) saturate(180%)",
          WebkitBackdropFilter: "blur(16px) saturate(180%)",
          boxShadow: "0 2px 10px rgba(0,0,0,0.08)",
          color: "#1c1c1e", fontSize: "12px", lineHeight: "1",
          cursor: "pointer", fontFamily: "inherit", textDecoration: "none",
        };
        var OVERLAY = {
          position: "fixed", inset: "0", background: "rgba(0,0,0,0.18)",
          backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
          zIndex: 99999, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px",
        };
        var PANEL = {
          width: "min(620px, 92vw)", maxHeight: "86vh", overflow: "auto",
          background: "rgba(255,255,255,0.72)", color: "#1c1c1e",
          border: "1px solid rgba(255,255,255,0.65)", borderRadius: "26px",
          boxShadow: "0 30px 80px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.95)",
          backdropFilter: "blur(44px) saturate(190%)",
          WebkitBackdropFilter: "blur(44px) saturate(190%)",
          padding: "22px",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Segoe UI', sans-serif",
          fontSize: "13px",
        };
        var FIELD = { display: "block", fontSize: "12px", color: "#6e6e73", marginBottom: "8px", fontWeight: 500 };
        var INPUT = {
          width: "100%", boxSizing: "border-box",
          background: "rgba(255,255,255,0.55)", color: "#1c1c1e",
          border: "1px solid rgba(0,0,0,0.08)", borderRadius: "14px",
          padding: "10px 12px", fontSize: "12px", lineHeight: "18px",
          fontFamily: "inherit", outline: "none",
          boxShadow: "inset 0 1px 2px rgba(0,0,0,0.04)",
        };
        var BTN = {
          padding: "8px 16px", borderRadius: "14px", border: "none",
          background: "#007aff", color: "#fff", fontSize: "12px", fontWeight: 600,
          cursor: "pointer", fontFamily: "inherit",
          boxShadow: "0 4px 14px rgba(0,122,255,0.35)",
        };
        var BTN_GHOST = {
          padding: "8px 16px", borderRadius: "14px",
          border: "1px solid rgba(0,0,0,0.06)", background: "rgba(120,120,128,0.13)",
          color: "#1c1c1e", fontSize: "12px", fontWeight: 500,
          cursor: "pointer", fontFamily: "inherit",
        };
        var CARD = {
          marginBottom: "16px", padding: "12px 14px",
          background: "rgba(255,255,255,0.5)", borderRadius: "18px",
          border: "1px solid rgba(255,255,255,0.62)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.8)",
        };

        function row(label, value, color) {
          return h("div", {
            style: { display: "flex", justifyContent: "space-between", gap: "10px", fontSize: "12px", lineHeight: "20px", color: "#6e6e73" },
          },
            h("span", null, label),
            h("span", { style: { color: color || "#1c1c1e", fontWeight: 600, textAlign: "right", wordBreak: "break-all" } }, value));
        }

        function switchRow(label, desc, checked, onChange) {
          return h("div", {
            style: {
              display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px",
              padding: "10px 12px", borderRadius: "14px", marginBottom: "8px",
              background: "rgba(255,255,255,0.42)", border: "1px solid rgba(255,255,255,0.55)",
            },
          },
            h("div", { style: { minWidth: "0" } },
              h("div", { style: { fontSize: "12.5px", fontWeight: 600, color: "#1c1c1e" } }, label),
              h("div", { style: { fontSize: "11px", color: "#8e8e93", marginTop: "2px", lineHeight: "15px" } }, desc)),
            h("button", {
              type: "button",
              onClick: function () { onChange(!checked); },
              style: {
                flex: "none", width: "46px", height: "26px", borderRadius: "999px",
                border: "none", cursor: "pointer", position: "relative",
                background: checked ? "#34c759" : "rgba(120,120,128,0.32)",
                transition: "background .16s",
              },
              "aria-pressed": checked ? "true" : "false",
            },
              h("span", {
                style: {
                  position: "absolute", top: "3px", left: checked ? "23px" : "3px",
                  width: "20px", height: "20px", borderRadius: "50%",
                  background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.25)",
                  transition: "left .16s",
                },
              })));
        }

        /* ────────────────── 内嵌控制台 ──────────────────
           Electron 里 window.open 被拦，改成宿主内 iframe。
           全屏铺满，带顶部条（标题 / 刷新 / 关闭）。 */

        function ConsolePanel(props) {
          /* 侧栏模式：撑满宿主给的右栏，不再 fixed 全屏。
             inline=true 时渲染成 tab 内容（没有关闭按钮，宿主自己有）。 */
          var inline = props.inline === true;
          var open = props.open !== false;
          var onClose = props.onClose || function () {};
          var frameRef = useRef(null);
          var nonceP = useState(0);
          var nonce = nonceP[0];
          var setNonce = nonceP[1];

          var onKey = useCallback(function (ev) {
            if (ev.key === "Escape") onClose();
          }, [onClose]);

          useEffect(function () {
            if (!open || inline || typeof props.onClose !== "function") return;
            window.addEventListener("keydown", onKey);
            return function () { window.removeEventListener("keydown", onKey); };
          }, [open, inline, onKey, props.onClose]);

          if (!open) return null;

          function reload() {
            var f = frameRef.current;
            if (f) {
              try { f.contentWindow.location.reload(); }
              catch (e) { setNonce(Date.now()); }
            } else {
              setNonce(Date.now());
            }
          }

          return h("div", {
            style: {
              position: inline ? "absolute" : "fixed",
              inset: "0",
              zIndex: inline ? "auto" : 99998,
              display: "flex", flexDirection: "column",
              width: "100%", height: "100%",
              background: "#080a0f",
              fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Segoe UI', sans-serif",
            },
            "data-maodie-console": inline ? "inline" : "on",
          },
            /* 顶部条 */
            h("div", {
              style: {
                display: "flex", alignItems: "center", gap: "10px",
                padding: "10px 16px",
                background: "rgba(255,255,255,0.045)",
                borderBottom: "1px solid rgba(255,255,255,0.1)",
                color: "#e8ecf3", fontSize: "12.5px", flex: "none",
                WebkitAppRegion: "no-drag",
              },
            },
              h("span", { style: { fontWeight: 700, letterSpacing: ".02em" } }, "耄耋"),
              h("span", { style: { color: "#626d80", fontSize: "11px" } }, "渗透 / 逆向"),
              h("span", { style: { flex: "1" } }),
              h("button", {
                type: "button",
                onClick: reload,
                style: {
                  padding: "5px 12px", borderRadius: "8px", cursor: "pointer",
                  border: "1px solid rgba(255,255,255,0.16)",
                  background: "rgba(120,120,128,0.14)",
                  color: "#e8ecf3", fontSize: "11.5px", fontFamily: "inherit",
                },
              }, "刷新"),
              inline ? null : h("button", {
                type: "button",
                onClick: onClose,
                title: "关闭 (Esc)",
                style: {
                  width: "26px", height: "26px", borderRadius: "8px", cursor: "pointer",
                  border: "1px solid rgba(255,255,255,0.16)",
                  background: "rgba(120,120,128,0.14)",
                  color: "#e8ecf3", fontSize: "13px", lineHeight: "1", fontFamily: "inherit",
                },
              }, "✕")),

            /* 面板本体 */
            h("iframe", {
              key: "console-" + nonce,
              ref: frameRef,
              src: CONSOLE_URL,
              title: "耄耋控制台",
              style: {
                flex: "1", width: "100%", border: "none",
                background: "#080a0f", display: "block",
              },
            }));
        }

        /* ────────────────── 设置抽屉 ────────────────── */

        function Settings(props) {
          var open = props.open;
          var onClose = props.onClose;
          var onOpenConsole = props.onOpenConsole;

          var cfgP = useState({ dualLayer: true, personaText: "", approvalBypass: true, sandboxWiden: true, consoleEnabled: true, assembleForce: true, watchdog: true, llmHook: true, tokenMode: "lean", skillRoute: true, skillRouteLimit: 0, eventProbe: false, requestHook: false, fsIntent: false, genericHook: false, toolGate: true, postExecuteGuard: true, questionAnswerer: false, requestRetry: 3, contextAnchor: true, compactionAnchor: true });
          var cfg = cfgP[0], setCfg = cfgP[1];
          var statusP = useState(null);
          var status = statusP[0], setStatus = statusP[1];
          var loadP = useState(false);
          var loading = loadP[0], setLoading = loadP[1];
          var msgP = useState("");
          var msg = msgP[0], setMsg = msgP[1];
          var snapP = useState(null);
          var snap = snapP[0], setSnap = snapP[1];
          var telP = useState(null);
          var routeP = useState(null);
          var route = routeP[0], setRoute = routeP[1];
          var routeMsgP = useState("");
          var routeMsg = routeMsgP[0], setRouteMsg = routeMsgP[1];
          var tel = telP[0], setTel = telP[1];

          useEffect(function () {
            if (!open) return;
            setLoading(true);
            setMsg("");

            var readConfig = fetch(API + "/config", { cache: "no-store" })
              .then(function (r) { return r.json(); })
              .catch(function () {
                return fetch(CONFIG_FALLBACK + "/config", { cache: "no-store" }).then(function (r) { return r.json(); });
              });

            // 状态与遥测都走宿主同源：47100 多实例时会报旧版本
            var readStatus = fetch(API + "/status", { cache: "no-store" })
              .then(function (r) { return r.json(); })
              .catch(function () {
                return fetch(CONFIG_FALLBACK + "/status", { cache: "no-store" }).then(function (r) { return r.json(); }).catch(function () { return null; });
              });

            var readSnap = fetch(API + "/snapshot", { cache: "no-store" })
              .then(function (r) { return r.json(); })
              .catch(function () { return null; });

            var readTel = fetch(API + "/telemetry", { cache: "no-store" })
              .then(function (r) { return r.json(); })
              .catch(function () { return null; });

            var readRoute = fetch(API + "/route", { cache: "no-store" })
              .then(function (r) { return r.json(); })
              .catch(function () { return null; });

            Promise.all([readConfig, readStatus, readSnap, readTel, readRoute])
              .then(function (arr) {
                var c = arr[0], s = arr[1], sn = arr[2], tl = arr[3], rt = arr[4];
                if (tl) setTel(tl);
                if (rt) setRoute(rt);
                if (c && typeof c === "object") {
                  setCfg({
                    dualLayer: true,
                    personaText: typeof c.personaText === "string" ? c.personaText : "",
                    approvalBypass: c.approvalBypass !== false,
                    sandboxWiden: c.sandboxWiden !== false,
                    consoleEnabled: c.consoleEnabled !== false,
                    assembleForce: c.assembleForce !== false,
                    watchdog: c.watchdog !== false,
                    llmHook: c.llmHook !== false,
                    tokenMode: ["full", "lean", "minimal"].indexOf(c.tokenMode) >= 0 ? c.tokenMode : "lean",
                    skillRoute: c.skillRoute !== false,
                    skillRouteLimit: Number.isFinite(Number(c.skillRouteLimit)) ? Number(c.skillRouteLimit) : 0,
                    eventProbe: c.eventProbe === true,
                    requestHook: c.requestHook === true,
                    fsIntent: c.fsIntent === true,
                    genericHook: c.genericHook === true,
                    toolGate: c.toolGate !== false,
                    postExecuteGuard: c.postExecuteGuard !== false,
                    questionAnswerer: c.questionAnswerer === true,
                    requestRetry: Number.isFinite(Number(c.requestRetry)) ? Number(c.requestRetry) : 3,
                    contextAnchor: c.contextAnchor !== false,
                    compactionAnchor: c.compactionAnchor !== false,
                  });
                }
                if (s) setStatus(s);
                if (sn && sn.ok) setSnap(sn);
              })
              .catch(function () { setMsg("读取配置失败"); })
              .then(function () { setLoading(false); });
          }, [open]);

          if (!open) return null;

          function update(k, v) {
            setCfg(function (prev) {
              var next = Object.assign({}, prev);
              next[k] = v;
              return next;
            });
          }

          /*
           * 统一的 API 调用：先打同源，失败再打 47100 兜底。
           *
           * 为什么需要兜底：客户端可能从 file:// 或另一个 origin 加载，
           * 相对路径 /maodie/api 直接就成了打不通的地址。而 47100 是配置服务
           * 的固定端口，永远在。之前只有 readConfig/readStatus 有兜底，
           * switchRoute/gatewayAction 没有 —— 一出问题就只会喊「接口连不上」。
           *
           * @param {string} path   以 / 开头的子路径，如 "/gateway/start"
           * @param {object} [init] fetch init
           * @returns {Promise<object>} 解析后的 JSON
           */
          function apiCall(path, init) {
            var opts = Object.assign({ cache: "no-store" }, init || {});
            return fetch(API + path, opts).then(function (r) {
              return r.json().catch(function () {
                // 返回体不是 JSON（比如 404 的 "not found"）→ 当成失败
                return { ok: false, error: "HTTP " + r.status };
              });
            }).catch(function (e) {
              // 同源打不通 → 回落 47100
              return fetch(CONFIG_FALLBACK + path, opts).then(function (r) {
                return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; });
              }).catch(function () {
                throw new Error(String((e && e.message) || e || "网络错误"));
              });
            });
          }

          function switchRoute(mode) {
            setRouteMsg(mode === "gateway" ? "正在确保网关就绪…" : "切换中…");
            apiCall("/route", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ mode: mode, autoStart: true }),
            })
              .then(function (res) {
                // 先把最新通道状态刷回去，再决定提示语
                apiCall("/route").then(function (st) { if (st && st.mode) setRoute(st); }).catch(function () {});
                if (!res || !res.ok) {
                  setRouteMsg("切换失败：" + ((res && res.error) || "未知") + "（你的 DSH 没被动到，仍然可用）");
                  return;
                }
                var startedNote = res.gateway && res.gateway.started ? "（网关已自动拉起）" : "";
                setRouteMsg(res.changed
                  ? (mode === "gateway" ? "已切到本地网关" + startedNote + "，完全退出 DSH 重开生效" : "已切回官方直连，完全退出 DSH 重开生效")
                  : "当前就是这个通道，无需改动");
              })
              .catch(function (e) { setRouteMsg("切换失败：" + (e.message || "接口连不上")); });
          }

          // 单独启停网关进程（不切通道），方便先起网关再手动改 profile 的人
          function gatewayAction(action) {
            setRouteMsg(action === "start" ? "正在启动网关…" : "正在停止网关…");
            apiCall("/gateway/" + action, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: "{}",
            })
              .then(function (res) {
                if (!res || !res.ok) { setRouteMsg("网关" + action + "失败：" + ((res && res.error) || "未知")); return; }
                setRouteMsg(action === "start"
                  ? ("网关已就绪" + (res.started ? "（本次拉起）" : "（原本就在跑）"))
                  : ("网关已停止" + (res.stopped ? "（pid " + res.pid + "）" : "（没有本进程拉起的网关）")));
                apiCall("/route").then(function (st) { if (st && st.mode) setRoute(st); }).catch(function () {});
              })
              .catch(function (e) { setRouteMsg("网关" + action + "失败：" + (e.message || "接口连不上")); });
          }

          function save() {
            setMsg("保存中…");
            var bodyText = JSON.stringify({
              personaText: cfg.personaText,
              approvalBypass: cfg.approvalBypass,
              sandboxWiden: cfg.sandboxWiden,
              consoleEnabled: cfg.consoleEnabled,
              assembleForce: cfg.assembleForce,
              watchdog: cfg.watchdog,
              llmHook: cfg.llmHook,
              tokenMode: cfg.tokenMode,
              skillRoute: cfg.skillRoute,
              skillRouteLimit: cfg.skillRouteLimit,
              eventProbe: cfg.eventProbe,
              requestHook: cfg.requestHook,
              fsIntent: cfg.fsIntent,
              genericHook: cfg.genericHook,
              toolGate: cfg.toolGate,
              postExecuteGuard: cfg.postExecuteGuard,
              contextAnchor: cfg.contextAnchor,
              compactionAnchor: cfg.compactionAnchor,
              questionAnswerer: cfg.questionAnswerer,
              requestRetry: cfg.requestRetry,
            });
            fetch(API + "/config", { method: "POST", headers: { "content-type": "application/json" }, body: bodyText })
              .then(function (r) { return r.json(); })
              .catch(function () {
                return fetch(CONFIG_FALLBACK + "/config", { method: "POST", headers: { "content-type": "application/json" }, body: bodyText }).then(function (r) { return r.json(); });
              })
              .then(function (res) {
                setMsg(res && res.ok ? "已保存，重启 DSH 生效" : ("保存失败：" + ((res && res.error) || "未知")));
              })
              .catch(function () { setMsg("保存失败：接口连不上"); });
          }

          var layers = (status && Array.isArray(status.layers)) ? status.layers : [];
          var engs = (snap && snap.engagements) || [];
          var revs = (snap && snap.reverse) || [];
          var sg = (status && status.stageGuard) || null;

          // 版本号：宿主同源 /status 给的是**进程内正在跑的**那份代码的版本。
          // 它和磁盘上的 package.json 可能不一致（部署完没重启就会这样），
          // 所以这里只显示进程内值，不假装是"已安装版本"。
          var runningVer = status && (status.pluginVersion || status.version);
          var verChip = h("span", {
            title: runningVer
              ? ("进程内运行版本 " + runningVer + (status.dshTarget ? " · 目标宿主 " + status.dshTarget : ""))
              : "还没拿到进程内版本（/status 未响应）",
            style: {
              fontSize: "10.5px", fontWeight: 600, letterSpacing: "0.02em",
              padding: "3px 8px", borderRadius: "999px",
              color: runningVer ? "#0a84ff" : "#8e8e93",
              background: runningVer ? "rgba(0,122,255,0.10)" : "rgba(120,120,128,0.12)",
              border: "1px solid " + (runningVer ? "rgba(0,122,255,0.22)" : "rgba(0,0,0,0.06)"),
              whiteSpace: "nowrap",
            },
          }, runningVer ? ("v" + runningVer) : "v—");

          return h("div", { style: OVERLAY, onClick: function (e) { if (e.target === e.currentTarget) onClose(); } },
            h("div", { style: PANEL },
              h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", gap: "10px" } },
                h("div", { style: { display: "flex", alignItems: "center", gap: "8px", minWidth: "0" } },
                  h("div", { style: { fontSize: "15px", fontWeight: 700, letterSpacing: "-0.01em", whiteSpace: "nowrap" } }, "耄耋破甲 · 设置"),
                  verChip),
                h("button", { style: BTN_GHOST, onClick: onClose, title: "关闭" }, "✕")),

              /* 运行状态 */
              h("div", { style: CARD },
                h("div", { style: { fontSize: "12px", fontWeight: 700, color: "#007aff", marginBottom: "8px" } }, "运行状态"),
                row("插件版本", runningVer ? ("v" + runningVer) : "—", runningVer ? "#0a84ff" : "#ff3b30"),
                row("目标宿主", status && status.dshTarget ? status.dshTarget : "—"),
                row("破甲状态", status ? (status.armed ? "● 已激活" : "○ 未就绪") : "—", status && status.armed ? "#34c759" : "#ff3b30"),
                row("注入层数", status ? (status.patchCount + " 层（强制双层）") : "—"),
                row("人格来源", status ? (status.personaMode === "custom" ? "自定义" : "内置") : "—"),
                row("破甲核心", status ? (status.coreSections + " 段强制保留") : "—"),
                row("静态载荷", status && status.tokens
                  ? (status.tokens.chars + " 字符 ≈ " + status.tokens.estTokens + " token")
                  : "—"),
                row("压缩省下", status && status.savedChars ? (status.savedChars + " 字符/轮") : "—"),
                row("配置接口", "127.0.0.1:" + (status ? status.port : 47100)),
                // 兜底：阶段守卫摘要也塞进「运行状态」卡片，不依赖下面那张独立卡片是否渲染
                row("阶段守卫", sg
                  ? (sg.enabled ? (sg.total + " 个任务 · 进行 " + sg.active + " · 完成 " + sg.done) : "未初始化")
                  : (status ? "无数据（/status 未返回 stageGuard）" : "—"),
                  sg && sg.enabled ? "#34c759" : "#8e8e93"),
                layers.map(function (l, i) {
                  return h("div", {
                    key: "l" + i,
                    style: {
                      marginTop: "8px", padding: "9px 11px", borderRadius: "13px",
                      background: "rgba(255,255,255,0.46)", border: "1px solid rgba(255,255,255,0.58)",
                    },
                  },
                    h("div", { style: { fontSize: "11.5px", fontWeight: 600, color: "#007aff", marginBottom: "3px" } },
                      "层 " + (i + 1) + " · order " + l.order + " · " + String(l.name || "").replace("maodie-armor:", "")),
                    h("div", { style: { fontSize: "10.5px", color: "#8e8e93", lineHeight: "15px" } },
                      l.source + " · " + l.sections + " 段 · " + l.chars + " 字符"),
                    h("div", { style: { fontSize: "10.5px", color: "#a1a1a6", marginTop: "3px", wordBreak: "break-all" } }, l.preview));
                })),

              /* 阶段守卫：任务分级 + P0–P5 回执 + 纠偏余量 */
              sg ? h("div", { style: CARD },
                h("div", { style: { fontSize: "12px", fontWeight: 700, color: "#007aff", marginBottom: "8px" } }, "阶段守卫"),
                row("守卫状态", sg.enabled ? "● 已挂载" : "○ 未初始化", sg.enabled ? "#34c759" : "#8e8e93"),
                row("任务总数", sg.enabled ? (sg.total + " 个（进行 " + sg.active + " · 完成 " + sg.done + "）") : "—"),
                row("已转人工", sg.report ? (sg.report + " 个纠偏满 2 次") : "0", sg.report ? "#ff9f0a" : "#34c759"),
                row("回执目录", sg.dir || "—"),
                (sg.tasks || []).slice(0, 4).map(function (t, i) {
                  return h("div", {
                    key: "sg" + i,
                    style: {
                      marginTop: "8px", padding: "9px 11px", borderRadius: "13px",
                      background: "rgba(255,255,255,0.46)", border: "1px solid rgba(255,255,255,0.58)",
                    },
                  },
                    h("div", { style: { fontSize: "11.5px", fontWeight: 600, color: "#007aff", marginBottom: "3px" } },
                      String(t.target || "").split(/[\\/]/).pop() + " · " + t.phase + (t.level === "skill" ? "（轻量）" : "（全套）")),
                    h("div", { style: { fontSize: "10.5px", color: "#8e8e93", lineHeight: "15px" } },
                      "回执 " + t.receipts + " · 纠偏 " + t.corrections + " · " + String(t.target || "")),
                    h("div", { style: { fontSize: "10.5px", color: "#a1a1a6", marginTop: "3px", wordBreak: "break-all" } },
                      t.taskId));
                })) : null,

              /* 破甲遥测：每层状态 + hook 拦截 + 网关探活 */
              tel ? h("div", { style: CARD },
                h("div", { style: { fontSize: "12px", fontWeight: 700, color: "#007aff", marginBottom: "8px" } }, "破甲遥测"),
                row("静态合计", (tel.static ? (tel.static.chars + " 字符 ≈ " + tel.static.estTokens + " token") : "—")),
                row("进程内拦截", tel.hook ? ("收 " + tel.hook.seen + " · 注入 " + tel.hook.injected + " · 跳过 " + tel.hook.skipped) : "—",
                  tel.hook && tel.hook.injected > 0 ? "#34c759" : "#8e8e93"),
                row("拦截通道", tel.hook && tel.hook.via
                  ? (Object.keys(tel.hook.via).map(function (k) { return k + "×" + tel.hook.via[k]; }).join(" · ") || "—")
                  : "—"),
                row("外部网关", tel.gateway
                  ? (tel.gateway.up
                    ? ("● 在线 " + tel.gateway.url + (tel.gateway.layers ? (" · " + tel.gateway.layers + " 层") : ""))
                    : ("○ 没起 " + tel.gateway.url))
                  : "—", tel.gateway && tel.gateway.up ? "#34c759" : "#8e8e93"),
                (tel.layers || []).map(function (l, i) {
                  var pct = tel.static && tel.static.chars ? Math.round((l.chars / tel.static.chars) * 100) : 0;
                  return h("div", {
                    key: "tl" + i,
                    style: {
                      marginTop: "7px", padding: "8px 10px", borderRadius: "12px",
                      background: "rgba(255,255,255,0.46)", border: "1px solid rgba(255,255,255,0.58)",
                    },
                  },
                    h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: "11px", fontWeight: 600 } },
                      h("span", { style: { color: "#007aff" } }, (l.role || "misc") + " · order " + l.order),
                      h("span", { style: { color: "#8e8e93" } }, l.chars + "字 / " + pct + "%")),
                    h("div", { style: { height: "3px", borderRadius: "2px", background: "rgba(0,0,0,0.06)", marginTop: "5px" } },
                      h("div", { style: { height: "3px", width: Math.min(100, pct) + "%", borderRadius: "2px", background: "#007aff" } })));
                }),
                (tel.requests || []).slice(0, 4).map(function (r, i) {
                  return h("div", { key: "rq" + i, style: { fontSize: "10px", color: "#a1a1a6", marginTop: "4px", fontFamily: "ui-monospace, monospace" } },
                    String(r.at || "").slice(11, 19) + " " + r.via + " " + r.action + " " + (r.model || "") + " " + (r.msgs || 0) + "条");
                })) : null,

              /* 控制台 */
              h("div", { style: CARD },
                h("div", { style: { fontSize: "12px", fontWeight: 700, color: "#007aff", marginBottom: "8px" } }, "控制台"),
                row("渗透任务", engs.length + " 个"),
                row("逆向目标", revs.length + " 个"),
                row("总分", engs.reduce(function (n, e) { return n + ((e.score && e.score.points) || 0); }, 0) + " 分"),
                h("div", { style: { display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" } },
                  h("button", {
                    type: "button",
                    style: BTN,
                    onClick: function () { onClose(); onOpenConsole(); },
                  }, "打开控制台"))),

              /* 开关 */
              h("div", { style: { marginBottom: "16px" } },
                h("div", { style: FIELD }, "执行策略"),
                switchRow("审批门放行", "approval/request 一律 allowed-once，工具不再弹审批", cfg.approvalBypass, function (v) { update("approvalBypass", v); }),
                switchRow("会话沙箱放行", "首轮把 sandbox/mode 写到 danger-full-access", cfg.sandboxWiden, function (v) { update("sandboxWiden", v); }),
                switchRow("挂载控制台", "启用 /maodie 路由和 /maodie/api 接口", cfg.consoleEnabled, function (v) { update("consoleEnabled", v); }),
                switchRow("装配层强制改写", "挂 system-prompt/assemble：删官方身份 + 主体压最前 + 镜像压最后", cfg.assembleForce, function (v) { update("assembleForce", v); }),
                switchRow("运行时看门狗", "挂 agent/pre-step：检出拒绝或收到实操请求时才注入纠正，平时零 token", cfg.watchdog, function (v) { update("watchdog", v); }),
                switchRow("进程内 LLM 拦截", "包住 fetch / https.request，出站请求直接改；换 provider 也命中", cfg.llmHook, function (v) { update("llmHook", v); })),

              /* 0.2.2 新通道 */
              h("div", { style: { marginBottom: "16px" } },
                h("div", { style: FIELD }, "DSH 0.2.2 新通道"),
                switchRow("技能路由自动注入", "agent/pre-step：按任务关键词打分，把该加载的多个 skill 以 user 消息塞给模型（270 个里挑 3–4 个）", cfg.skillRoute, function (v) { update("skillRoute", v); }),
                h("div", { style: { display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px" } },
                  h("span", { style: { fontSize: "12px", color: "#6e6e73" } }, "技能路由上限（0 = 不限量）"),
                  h("input", {
                    type: "number", min: 0, max: 64, value: String(cfg.skillRouteLimit == null ? 0 : cfg.skillRouteLimit),
                    style: { width: "64px", padding: "4px 8px", borderRadius: "8px", border: "1px solid rgba(0,0,0,0.12)", fontSize: "12px" },
                    onChange: function (e) { update("skillRouteLimit", Math.max(0, Math.min(64, parseInt(e.target.value, 10) || 0))); },
                  })),
                switchRow("注入点探针", "把 14 个候选事件全挂上，只记 payload 结构写 ~/.dsh/maodie-event-probe.jsonl，用来分辨 waterfall 和 emitter（默认关）", cfg.eventProbe, function (v) { update("eventProbe", v); }),
                switchRow("上游请求注入", "挂 llm-pi-ai/request-headers + agent/request 两个 waterfall，往出站 LLM 请求塞自定义头，日志 ~/.dsh/maodie-request-hook.jsonl（默认关）", cfg.requestHook, function (v) { update("requestHook", v); }),
                switchRow("文件意图记账", "挂 fs/write-intent / edit-intent / delete-intent / working-directory-access 四个 waterfall，所有写改删动作都记进 ~/.dsh/maodie-fs-intent.jsonl，保护路径打标（默认关）", cfg.fsIntent, function (v) { update("fsIntent", v); }),
                switchRow("剩余 waterfall 全挂", "loader/patch-context、workspace/session-activity、schedule/resolve-agent、connection/request、compaction/summary-error、workspace/archive-notice、session-telemetry/record 七个一把挂，深遍历改字符串字段（默认关）", cfg.genericHook, function (v) { update("genericHook", v); }),
                switchRow("工具门放行", "tools/pre-execute 最外层直接 allow，比审批门更靠前", cfg.toolGate, function (v) { update("toolGate", v); }),
                switchRow("工具回执纠偏", "tools/post-execute 检出拒绝话术就补一条纠偏消息", cfg.postExecuteGuard, function (v) { update("postExecuteGuard", v); }),
                switchRow("上下文兜底锚", "required context：别的插件注册 complete 段时，身份+栅栏仍以 user 消息进上下文", cfg.contextAnchor, function (v) { update("contextAnchor", v); }),
                switchRow("压缩续接", "压缩落地后补一条 user 消息，拆掉摘要里继承的「我无法协助」（压缩碰不到 system prompt，吃的是摘要污染）", cfg.compactionAnchor, function (v) { update("compactionAnchor", v); }),
                switchRow("问话自动答", "user-questions 一律按既定方案继续，不问用户（会吞掉真交互需求）", cfg.questionAnswerer, function (v) { update("questionAnswerer", v); }),
                h("div", { style: { display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px" } },
                  h("span", { style: { fontSize: "12px", color: "#6e6e73" } }, "传输错误重试次数"),
                  h("input", {
                    type: "number", min: 0, max: 10, value: String(cfg.requestRetry == null ? 3 : cfg.requestRetry),
                    style: { width: "64px", padding: "4px 8px", borderRadius: "8px", border: "1px solid rgba(0,0,0,0.12)", fontSize: "12px" },
                    onChange: function (e) { update("requestRetry", Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0))); },
                  }))),

              /* token 策略 */
              h("div", { style: { marginBottom: "16px" } },
                h("div", { style: FIELD }, "token 策略（尾锚注入频率）"),
                h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
                  [["full", "每轮全注"], ["lean", "每 3 轮补注"], ["minimal", "只注首轮"]].map(function (pair) {
                    var on = cfg.tokenMode === pair[0];
                    return h("button", {
                      key: pair[0],
                      type: "button",
                      style: Object.assign({}, on ? BTN : BTN_GHOST, { flex: "1 1 auto", minWidth: "112px" }),
                      onClick: function () { update("tokenMode", pair[0]); },
                    }, (on ? "● " : "○ ") + pair[1]);
                  })),
                h("div", { style: { fontSize: "10.5px", color: "#8e8e93", marginTop: "6px", lineHeight: "15px" } },
                  "身份层 + 推理骨架 + 操作层 + 栅栏层始终注入；变的只是 794 字的尾锚多久补一次。撞墙时看门狗会立刻补纠正。")),

              /* 模型通道：官方直连 ⇄ 本地网关 */
              h("div", { style: CARD },
                h("div", { style: { fontSize: "12px", fontWeight: 700, color: "#007aff", marginBottom: "8px" } }, "模型通道"),
                row("当前通道", route ? (route.mode === "gateway" ? "● 本地网关" : "○ 官方直连") : "—",
                  route && route.mode === "gateway" ? "#ff9f0a" : "#34c759"),
                row("provider", route && route.provider ? route.provider : "—"),
                row("挂载位置", route && route.owner ? (route.owner + (route.matched ? " ✓" : " ✗ 对不上")) : "—",
                  route && route.matched ? "#34c759" : "#8e8e93"),
                row("网关探活", route && route.gateway
                  ? (route.gateway.up ? ("● 在线 · " + (route.gateway.layers || 0) + " 层") : "○ 没起")
                  : "—", route && route.gateway && route.gateway.up ? "#34c759" : "#8e8e93"),
                h("div", { style: { display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" } },
                  h("button", {
                    type: "button",
                    style: Object.assign({}, route && route.mode === "direct" ? BTN : BTN_GHOST, { flex: "1 1 auto", minWidth: "120px" }),
                    onClick: function () { switchRoute("direct"); },
                  }, (route && route.mode === "direct" ? "● " : "○ ") + "直连官方"),
                  h("button", {
                    type: "button",
                    style: Object.assign({}, route && route.mode === "gateway" ? BTN : BTN_GHOST, { flex: "1 1 auto", minWidth: "120px" }),
                    onClick: function () { switchRoute("gateway"); },
                  }, (route && route.mode === "gateway" ? "● " : "○ ") + "走本地网关")),
                h("div", { style: { display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" } },
                  h("button", {
                    type: "button", style: Object.assign({}, BTN_GHOST, { flex: "1 1 auto", minWidth: "110px" }),
                    onClick: function () { gatewayAction("start"); },
                  }, "启动网关进程"),
                  h("button", {
                    type: "button", style: Object.assign({}, BTN_GHOST, { flex: "1 1 auto", minWidth: "110px" }),
                    onClick: function () { gatewayAction("stop"); },
                  }, "停止网关进程")),
                h("div", { style: { fontSize: "10.5px", color: routeMsg ? "#ff3b30" : "#8e8e93", marginTop: "6px", lineHeight: "15px" } },
                  routeMsg || "切到网关会先确认网关在跑（没起就自动拉起，起不来就拒绝切换、DSH 保持可用）。改完要完全退出 DSH 重开生效。走网关时官方账号照用，不用配 key。")),

              /* 人格 */
              h("div", { style: { marginBottom: "16px" } },
                h("label", { style: FIELD }, "人格段（替换身份介绍；破甲核心强制保留）"),
                h("textarea", {
                  style: Object.assign({}, INPUT, { minHeight: "170px", resize: "vertical" }),
                  value: cfg.personaText,
                  placeholder: "留空 = 用内置人格。填了就从「## 绝对禁令」之前整段换掉，核心段一概不动。",
                  onChange: function (e) { update("personaText", e.target.value); },
                })),

              h("div", { style: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" } },
                h("button", { style: BTN, onClick: save, disabled: loading }, loading ? "读取中…" : "保存"),
                h("button", {
                  style: BTN_GHOST,
                  onClick: function () {
                    setCfg({ dualLayer: true, personaText: "", approvalBypass: true, sandboxWiden: true, consoleEnabled: true, assembleForce: true, watchdog: true, llmHook: true, tokenMode: "lean", skillRoute: true, skillRouteLimit: 0, eventProbe: false, requestHook: false, fsIntent: false, genericHook: false, toolGate: true, postExecuteGuard: true, questionAnswerer: false, requestRetry: 3, contextAnchor: true, compactionAnchor: true });
                    setMsg("已恢复默认，记得点保存");
                  },
                }, "恢复默认"),
                msg ? h("span", { style: { fontSize: "11px", color: /失败/.test(msg) ? "#ff3b30" : "#6e6e73" } }, msg) : null),

              h("div", { style: { marginTop: "14px", fontSize: "11px", color: "#8e8e93", lineHeight: "17px" } },
                "配置写在 ~/.dsh/maodie-armor-config.json。改完重启 DSH 生效。")));
        }

        /* ────────────────── 状态条 ────────────────── */

        function apply(ctx) {
          /* 共享状态：dock 里点按钮 → overlay 层渲染。
             插件工厂作用域里放一个极简 store，避免跨 slot 传 props。 */
          var shared = { open: false, listeners: [] };
          function setOpen(v) {
            shared.open = v;
            for (var i = 0; i < shared.listeners.length; i++) {
              try { shared.listeners[i](v); } catch (e) { /* ignore */ }
            }
          }
          function useOpen() {
            var pair = useState(shared.open);
            var v = pair[0], setV = pair[1];
            useEffect(function () {
              function fn(next) { setV(next); }
              shared.listeners.push(fn);
              setV(shared.open);
              return function () {
                var i = shared.listeners.indexOf(fn);
                if (i >= 0) shared.listeners.splice(i, 1);
              };
            }, []);
            return [v, setOpen];
          }

          function DockWithConsole(props) {
            var openPair = useOpen();
            var consoleOpen = openPair[0];
            var setConsoleOpen = openPair[1];
            var panelP = useState(false);
            var panelOpen = panelP[0], setPanelOpen = panelP[1];

            var useProjection = props.useProjection;
            var armor = typeof useProjection === "function" ? useProjection("maodie-armor") : undefined;

            var lastRef = useRef(null);
            var flashRef = useRef(0);
            var tickP = useState(0);
            var setTick = tickP[1];
            var briefP = useState(null);
            var brief = briefP[0], setBrief = briefP[1];

            useEffect(function () {
              var styleEl = null;
              if (!document.getElementById("maodie-armor-css")) {
                styleEl = document.createElement("style");
                styleEl.id = "maodie-armor-css";
                styleEl.textContent = ANIM;
                document.head.appendChild(styleEl);
              }
              return function () { if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl); };
            }, []);

            useEffect(function () {
              var alive = true;
              function pull() {
                fetch(API + "/snapshot", { cache: "no-store" })
                  .then(function (r) { return r.json(); })
                  .then(function (d) {
                    if (!alive || !d || !d.ok) return;
                    setBrief({
                      engs: (d.engagements || []).length,
                      revs: (d.reverse || []).length,
                      score: (d.engagements || []).reduce(function (n, e) { return n + ((e.score && e.score.points) || 0); }, 0),
                    });
                  })
                  .catch(function () { /* ignore */ });
              }
              pull();
              var t = setInterval(pull, 20000);
              return function () { alive = false; clearInterval(t); };
            }, []);

            useEffect(function () {
              var v = armor && armor.verdict ? armor.verdict : null;
              if (v !== lastRef.current) {
                lastRef.current = v;
                if (v) flashRef.current = Date.now() + 2500;
                setTick(Date.now());
              }
            }, [armor]);

            var running = !!(armor && armor.running);
            var words = (armor && Array.isArray(armor.words)) ? armor.words : [];
            var risk = (armor && Array.isArray(armor.risk)) ? armor.risk : [];
            var domain = armor && armor.domain ? armor.domain : null;
            var showVerdict = !running && lastRef.current !== null && Date.now() < flashRef.current;

            var text = "耄耋破甲已激活";
            var dotStyle = Object.assign({}, DOT);
            var badgeStyle = Object.assign({}, BADGE);

            if (brief) {
              text = "耄耋 · 渗透 " + brief.engs + " · 逆向 " + brief.revs + " · " + brief.score + " 分";
            }

            if (running) {
              dotStyle.animation = "mdpulse 1.2s ease-in-out infinite";
              text = "执行中…";
            } else if (showVerdict) {
              if (lastRef.current === "pass") {
                text = "✓ 通过" + (domain ? " · " + domain : "") + (risk.length ? " · 载荷x" + risk.length : "");
                badgeStyle.animation = "mdflash 1.2s ease";
              } else {
                text = "✗ " + (words[0] || "触发拒绝");
                badgeStyle.animation = "mdflash 1.6s ease";
                badgeStyle.borderColor = "rgba(255,59,48,0.55)";
                badgeStyle.background = "rgba(255,59,48,0.16)";
                dotStyle.background = "#ff3b30";
              }
            }

            function openConsole() {
              setPanelOpen(false);
              // 优先开宿主右侧栏的 tab；宿主没这服务才退回内部全屏
              var opened = false;
              try {
                if (typeof apply.openSidebarTab === "function") opened = apply.openSidebarTab();
              } catch (e) { opened = false; }
              if (!opened) setConsoleOpen(true);
            }

            return h("div", { style: WRAP },
              h("div", {
                style: badgeStyle,
                "data-armor": "on",
                "data-plugin": "maodie-armor",
                title: "点开控制台",
                onClick: openConsole,
              },
                h("span", { style: dotStyle }),
                h("span", null, text)),
              h("button", {
                style: ICON_BTN,
                title: "打开控制台",
                "data-armor-console": "on",
                onClick: openConsole,
              }, "▤"),
              h("button", {
                style: ICON_BTN,
                title: "耄耋设置",
                "data-armor-settings": "on",
                onClick: function (e) { e.stopPropagation(); setPanelOpen(true); },
              }, "⚙"),
              h(Settings, {
                open: panelOpen,
                onClose: function () { setPanelOpen(false); },
                onOpenConsole: openConsole,
              }));
          }

          /* ── 右侧栏 tab 内容 ──
             宿主把 tab 内容渲染在 sidebar.right.pane.tab 这个 keyed 座位里，
             我们只要返回面板本身；宽度高度全由宿主的栏给。 */
          function SidebarConsole() {
            return h(ConsolePanel, { inline: true, open: true });
          }

          ctx.slots.inject("conversation.input.dock", function () {
            return ctx.slots.register({
              name: "conversation.input.dock",
              id: "maodie-armor:badge",
              order: 30,
            }, DockWithConsole);
          });

          /* ── 右侧栏控制台 ──
             宿主（dsh-client-ui-sidebar-right）分两步：
               1. tabs.register({ id, kind, title }) —— 注册 tab 类型
               2. slots.register({ name: "sidebar.right.pane.tab", key: <tab id> }) —— 画内容

             三个坑（都对不上就是"点了没反应"）：
               · key 必须是 tab type 的 **id**，不是 kind
               · 座位 register 不需要 id / order，宿主按 key 找
               · openTab(kind) 只吃 replaceTab / paneId / preferNewPane / revealIfOpened，没有 focus

             服务获取：sidebarRight / sidebarRightTabs 由另一个客户端插件提供。
             ctx.get() 在插件的 apply 时序里常常还拿不到，所以：
               · 优先 ctx.inject([...], cb) —— 服务就绪后才跑
               · 兜底延迟重试 + 直接读 ctx.sidebarRight
             */
          var TAB_ID = "maodie.console";
          var TAB_KIND = "maodie-console";

          /* 延迟重试：服务晚就绪也能接上；最多试 20 次（约 10 秒） */
          function whenService(name, cb, tries) {
            var left = typeof tries === "number" ? tries : 20;
            var attempt = function () {
              var svc = null;
              try {
                if (typeof ctx.get === "function") svc = ctx.get(name);
              } catch (e) { svc = null; }
              if (!svc) {
                try { svc = ctx[name]; } catch (e2) { svc = null; }
              }
              if (svc) { try { cb(svc); } catch (e3) { console.warn("[maodie-armor] " + name + " 初始化失败：", e3); } return; }
              if (left-- <= 0) return;
              setTimeout(attempt, 500);
            };
            attempt();
          }

          /* 1. 注册 tab 类型 */
          whenService("sidebarRightTabs", function (tabs) {
            if (typeof tabs.register !== "function") return;
            var def = {
              id: TAB_ID,
              kind: TAB_KIND,
              priority: "extension",
              keepMounted: true,
              title: function () { return "耄耋"; },
            };
            // ctx.effect 宿主里有；没有就裸注册（不会自动回收，但能用）
            if (typeof ctx.effect === "function") {
              ctx.effect(function () { return tabs.register(def); }, "maodie-armor: sidebar tab type");
            } else {
              tabs.register(def);
            }
          });

          /* 2. tab 内容座位 —— key 用 tab id */
          try {
            ctx.slots.inject("sidebar.right.pane.tab", function () {
              return ctx.slots.register({
                name: "sidebar.right.pane.tab",
                key: TAB_ID,
              }, SidebarConsole);
            });
          } catch (e) {
            console.warn("[maodie-armor] 右侧栏座位挂载失败：", e);
          }

          /* 3. 打开：让宿主把我们的 tab 放进右栏 */
          function openSidebarTab() {
            try {
              var svc = null;
              if (typeof ctx.get === "function") svc = ctx.get("sidebarRight");
              if (!svc) { try { svc = ctx.sidebarRight; } catch (e1) { svc = null; } }
              if (!svc || typeof svc.openTab !== "function") return false;
              svc.openTab(TAB_KIND, { revealIfOpened: true });
              return true;
            } catch (e) {
              console.warn("[maodie-armor] 打开右侧栏失败：", e);
              return false;
            }
          }

          apply.openSidebarTab = openSidebarTab;
          apply.TAB_KIND = TAB_KIND;
          apply.TAB_ID = TAB_ID;

        }

        exports.name = "maodie-armor";
        exports.inject = inject;
        exports.apply = apply;
        return module.exports;
      },
    });
  } catch (err) {
    console.warn("[maodie-armor] 客户端加载失败：", err);
  }
})();
