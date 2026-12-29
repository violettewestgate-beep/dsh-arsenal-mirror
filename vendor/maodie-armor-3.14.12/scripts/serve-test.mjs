// 临时起一个 config service 实例，用来验证 /status /stage 端点
import { startConfigServer, configPort } from "../config/service.js";

startConfigServer();
setTimeout(() => {
  console.log("LISTEN " + configPort());
}, 500);
// 60 秒后自动退出，防止忘了关
setTimeout(() => process.exit(0), 60000);
