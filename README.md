# 🐾 动物大作战 · 30关智能体调试与自然选择科学营

面向初中生（约 14 岁、零编程基础）设计的 **2 小时 AI 科学营互动课件**：
- **6 大章节 × 5 关 = 30 关渐进闯关**（约 50~60 分钟），每章开头配有「📖 30 秒零基础 Python 小课堂」；
- 穿插 **问答解锁积木、排错调序、技能驯服、自由中文写指令、亲手修改 Python 代码（L8/L14/L24/L28）、控制变量同种子实验、章节 Boss 战**；
- 每关过关直接展示 **红绿 Python Diff（支持一键中英对照）**；
- 毕业后进入 **自由驯兽工坊 + 30 兽派对大乱斗（5 大生态突变）+ 满级萌兽进化奖状**。

## 本地运行与构建

零外部依赖（仅使用 Node.js 内置模块）：

```bash
# 1. 构建单文件成品（同时生成根目录 index.html 与 dist/index.html）
node build.mjs

# 2. 启动本地服务（默认 http://localhost:8089/）
node server.mjs
```

> 也可以直接双击根目录的 `index.html` 纯离线试玩。

## rdfz.ai 平台接入说明

- **健康检查**：`GET /api/health` → `200 { ok: true }`
- **学生身份与登录**：
  - `GET /api/session` 读取平台可信请求头（`x-rdfz-user-role` / `x-rdfz-user-id` / `x-rdfz-user-name` / `x-rdfz-user-kind` / `x-rdfz-class-id` / `x-rdfz-class-name`）；
  - 页面启动不自动弹登录框；仅当用户主动点击「👤 学生登录」或提交参战时派发 `window.parent.postMessage({ type: 'rdfz:lesson-identity' }, '*')`；
  - 匿名草稿保存在浏览器 `localStorage`，与已登录服务端进度隔离。
- **班级数据存储**：写入 `process.env.DATA_DIR || './data'`，按用户哈希拆分 JSON 文件 + 原子重命名 + 短暂文件锁；支持全班同学提交萌兽进入 **30 兽真实同班大乱斗** 与 **教师巡场看板**（`GET /api/teacher/summary`，严格校验 `teacher` / `author` 角色）。
- **后端 AI 模型代理**：`POST /api/ai/translate` 在写锁外读取平台注入的 OpenAI 兼容环境变量（`OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL` 或 `DEEPSEEK_*` / `AI_*`），8 秒超时自动降级回本地确定性中文解析器，保障 30 人高并发课堂零卡顿。
