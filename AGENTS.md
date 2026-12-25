<!-- RDFZ lesson integration -->
# 子域名接入与维护说明

本应用运行在独立子域名根路径，使用现有 Node HTTP 服务，不引入 rdfz-runtime/server.cjs。平台执行 package.json 的 build 脚本；build.mjs 将业务源码和样式内联到首页。server.mjs 优先读取 dist/index.html，回退读取根目录 index.html。健康检查使用无需身份的 GET /api/health；GET / 和 GET /api/session 在匿名状态下返回 200。

## 教师入口与权限

教师应从平台 /lesson/<id>/results 进入结果查看流程，再使用应用内「教师巡场看板」。普通 /lesson/<id> 页面不保证提供教师上下文，不可据此授予教师权限。子域名服务以每次请求的平台可信 x-rdfz-user-role 为准：teacher 和 author 可访问 GET /api/teacher/summary，其他角色拒绝。没有该请求头时保留仓库原有本地开发模式，此模式会授权本地测试身份和教师权限；部署时平台代理必须覆盖可信身份头，不能让客户端绕过代理直接访问服务。

本应用具有实际教师结果接口与看板，因此声明 custom 结果能力，不使用 learningDefinition 或平台托管表单接口。

## 学生登录与数据边界

服务逐请求读取 x-rdfz-user-role、x-rdfz-mode、x-rdfz-user-id、x-rdfz-user-name、x-rdfz-user-kind、x-rdfz-student-number、x-rdfz-class-id 和 x-rdfz-class-name；姓名与班名经过 decodeURIComponent。用户文件标识来自平台用户类型和用户 ID 的哈希，保留 guest 类型，不使用浏览器传入的用户 ID、旧 JWT 或白名单鉴权。平台还可能提供 x-rdfz-user-group 和 x-rdfz-school-id，现有业务不据此额外授权。

匿名首页稳定展示显式「学生登录」按钮，不自动弹登录框。只有点击登录或主动触发需要身份的操作时发送 window.parent.postMessage({ type: 'rdfz:lesson-identity' }, '*')。身份变化通过来自父窗口的 rdfz:lesson-identity-changed 消息处理：平台身份检查与账号进度加载分离，相同身份的重复快照不会中断正在读取的账号进度或触发闪屏；仅在确认切换身份时取消等待中的保存并切换内存状态，避免跨账号复用或覆盖。

build.mjs 按 data.js → compiler.js → levels.js → engine.js → codeview.js → renderer.js → labs.js → stage_review.js → platform-session.js → app.js 顺序拼接，使各模块定义完成后由 app.js 的 init() 统一绑定事件并启动 initPlatformSession()。src/platform-session.js 集中维护单一字段清单（buildProfileSnapshot / applyProfileSnapshot）、串行防重叠保存队列、身份切换和记录就绪边界。登录后从空白账号状态读取 GET /api/progress，成功后才允许同步、参战提交和 AI 翻译；读取失败暂停这些操作并提供明确重试按钮。匿名 localStorage 草稿与登录后的服务端记录分开保存，不自动认领。页面仍可匿名试玩；未登录写接口由服务端拒绝。进度使用 POST /api/progress，参战使用 POST /api/submit-pet（返回 rosterCount），班级名单使用 GET /api/class-roster（仅个人大乱斗按需读取），教师看板使用 GET /api/teacher/summary（由服务端合并进度与仅参战记录并返回轻量摘要，且支持单人删除 POST /api/teacher/delete-student，正式环境不提供全班批量清空接口）。

数据统一存放在 process.env.DATA_DIR || './data' 下，平台按班级或共享作用域隔离数据目录。应用在其中使用 animal-battle-camp 子目录保存学生 JSON 与班级名单；不得将跨班数据放入其他固定目录。作用域由平台的数据目录隔离保证。

## 平台 AI 与并发锁

保留 server.mjs 中的 callPlatformAI(strategyText, speciesName)，由当前已鉴权请求内的 POST /api/ai/translate 调用。优先读取 OPENAI_BASE_URL / OPENAI_API_KEY，也兼容现有 DEEPSEEK_BASE_URL / DEEPSEEK_API_KEY 和 AI_BASE_URL / AI_API_KEY；模型配置沿用 OPENAI_MODEL、DEEPSEEK_MODEL、AI_MODEL 的现有逻辑。平台启用 AI 后注入本地 OpenAI 兼容代理。密钥仅在服务端读取，不能打包到浏览器。未配置、超时或代理失败时，现有前端回退本地确定性中文策略解析。

withFileLock 只包裹短暂本地文件读写和原子替换，禁止在锁内执行 AI、网络请求或身份查询。当前没有后台异步任务；未来新增任务时必须在创建时固定所有者和作用域，并在读取结果时重新鉴权。

## 验证说明

现有拼接前端源码通过 JavaScript 语法检查。当前只读沙箱不允许监听套接字，服务启动返回 listen EPERM，因此未完成 HTTP 冷启动与冒烟验证。平台应对完整候选执行构建，检查匿名首页、会话和健康接口均返回 200，匿名写操作被拒绝，学生无法读取教师结果，教师可读取当前隔离目录内的结果，并验证匿名草稿不写入新登录账号。
