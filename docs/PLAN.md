# PLAN.md — DeepSeek Web Chat 开发计划

- **日期**：2026-12-23
- **依据文档**：`docs/SPES.md`
- **计划周期**：14 个工作日（2026-12-23 起），单人全职开发节奏
- **分支策略**：不设 git 远程前以本地主干开发 + 每里程碑打 tag（`M0` ~ `M7`）

---

## 0. 里程碑总览

| 里程碑 | 内容 | 预估 | 日期 | 状态 |
|---|---|---|---|---|
| M0 | 项目初始化与环境 | 0.5d | 12-23 | ⬜ 未开始 |
| M1 | 后端地基：配置/DB/认证 | 2d | 12-23 ~ 12-25 | ⬜ 未开始 |
| M2 | 后端会话 CRUD + 测试 | 1.5d | 12-25 ~ 12-26 | ⬜ 未开始 |
| M3 | 前端地基：Vite/TS/Tailwind/路由/登录 | 2d | 12-23 ~ 12-26 | ⬜ 未开始 |
| M4 | 核心链路：DeepSeek 接入 + SSE 流式 | 2.5d | 12-26 ~ 12-30 | ⬜ 未开始 |
| M5 | 前端聊天核心：流式渲染/停止/重新生成 | 2.5d | 12-30 ~ 01-02 | ⬜ 未开始 |
| M6 | 会话管理 UI + 体验打磨 | 2d | 01-02 ~ 01-05 | ⬜ 未开始 |
| M7 | 测试补全、部署、文档收尾 | 1d | 01-05 ~ 01-06 | ⬜ 未开始 |

**依赖图**：`M0 → (M1 与 M3 并行) → M2；M4 依赖 M1 + M2；M5 依赖 M3 + M4；M6 依赖 M5；M7 依赖全部。`

---

## M0 — 项目初始化与环境（0.5d，12-23）

- [ ] **T0.1 后端脚手架**：`python -m venv .venv`；写 `requirements.txt`（fastapi、uvicorn[standard]、sqlalchemy[asyncio]、asyncmy、alembic、pydantic-settings、httpx、pyjwt、passlib[bcrypt]、slowapi、python-multipart、pytest、pytest-asyncio、httpx 测试端）。
  - 产出：`backend/requirements.txt`、虚拟环境可用、`uvicorn app.main:app --reload` 可启动并返回 `/api/health`。
  - 验收：`curl localhost:8000/api/health` → `{"status":"ok"}`。
- [ ] **T0.2 前端脚手架**：`npm create vite@latest frontend -- --template react-ts`；安装 tailwindcss + zustand + react-router-dom + react-markdown + rehype-highlight + highlight.js；vite.config.ts 配 `/api` 代理到 `http://localhost:8000`；tailwind 开 `darkMode:'class'`。
  - 产出：`npm run dev` 启动、tailwind 样式生效、TS strict 编译通过。
  - 验收：浏览器打开 `http://localhost:5173` 显示模板页。
- [ ] **T0.3 数据库与配置**：本地 MySQL 8 建库 `deepseek_chat`（utf8mb4）；写 `backend/.env.example` 与 `.env`（DATABASE_URL / DEEPSEEK_API_KEY / JWT_SECRET / CORS_ORIGINS）；Alembic 初始化。
  - 验收：`alembic upgrade head` 成功；手动 `SELECT 1` 连通。

## M1 — 后端地基：配置 / DB / 认证（2d，12-23 ~ 12-25）

- [ ] **T1.1 核心模块**：`core/config.py`（pydantic-settings）、`core/database.py`（async engine + AsyncSession 工厂 + get_db 依赖）、`core/security.py`（bcrypt 哈希、JWT 签发/校验、`get_current_user` 依赖）、`main.py`（CORS 白名单、限流器、路由注册、health）。
- [ ] **T1.2 模型与迁移**：`models/user.py`、`models/conversation.py`、`models/message.py`（按 SPES §3.5 表结构）；生成首个 Alembic 迁移并 upgrade。
- [ ] **T1.3 认证 API**：`schemas/auth.py`（注册/登录/UserOut 校验规则）；`services/auth_service.py`；`api/routes/auth.py`：POST /auth/register（409 重名/重邮）、POST /auth/login（401 失败）、GET /auth/me。
- [ ] **T1.4 认证单测**：注册→登录→me 主链路；错误密码 401；重名 409；无 token 401。
  - 验收：`pytest` 全绿；手工 `curl` 走通注册登录。

## M2 — 后端会话 CRUD + 集成测试（1.5d，12-25 ~ 12-26）

- [ ] **T2.1 会话 CRUD API**：`schemas/conversation.py`、`api/routes/conversations.py`：列表（分页+keyword 过滤+last_message 摘要）、创建、详情、PATCH（title/is_pinned/model/temperature/max_tokens/system_prompt）、DELETE（软删）。
- [ ] **T2.2 消息 API**：`GET /conversations/{id}/messages`（before_id 游标分页、正序）；`DELETE /messages/{id}`；`GET /models`。
- [ ] **T2.3 越权防护**：service 层统一 `get_owned_conversation`（校验 user_id，失败 404）。
- [ ] **T2.4 集成测试**：会话 CRUD 全链路、搜索、分页、软删后不可见、跨用户访问 404。
  - 验收：`pytest` 全绿，覆盖数 ≥ 30。

## M3 — 前端地基：脚手架 / 路由 / 认证页（2d，12-23 ~ 12-26）

- [ ] **T3.1 基础设施**：`api/http.ts`（fetch 封装：baseURL、JWT 注入、401 统一跳登录、错误解析）；`types/` 定义与后端 Pydantic 对齐的接口；`stores/authStore.ts`（persist 登录态）。
- [ ] **T3.2 布局与主题**：AppLayout（侧边栏占位 + 内容区）、路由 `/login` `/register` `/chat[/:id]` + 路由守卫（未登录重定向）；`uiStore` 深色/浅色切换 + 系统偏好跟随。
- [ ] **T3.3 认证页面**：LoginPage / RegisterPage（表单校验、错误提示、成功后跳 /chat）；首字母头像组件。
  - 验收：浏览器注册→登录→跳转聊天空态页，刷新不掉线；401 手工造现场（改 token）跳登录。

## M4 — 核心链路：DeepSeek 接入 + SSE（2.5d，12-26 ~ 12-30）

- [ ] **T4.1 DeepSeek 客户端（后端）**：`services/deepseek_client.py`：httpx.AsyncClient 流式调用 `/chat/completions`（stream=True）；超时/重试（429 指数退避 1 次）/异常转自定义 `UpstreamError(code, message)`。
- [ ] **T4.2 Chat 服务与 SSE 路由**：`services/chat_service.py`：落库 user 消息 → 拼上下文（system_prompt + 最近 20 条 + token 估算截断）→ 生成器逐 delta `yield` → 结束后落库 assistant 消息与 usage → `done` 事件；`utils/sse.py` 事件格式化；`api/routes/chat.py`：`StreamingResponse`（no-cache、heartbeat 15s、disconnect 检测、异常时 `error` 事件 + user 消息回滚）。
- [ ] **T4.3 停止生成**：生成器监听 `request.is_disconnected()` 与取消机制，中断上游流，已生成内容落库（`finished=false`）。
- [ ] **T4.4 后端 SSE 测试**：fake DeepSeek（httpx MockTransport 或本地 mock server）逐 chunk 回放；断言事件序列 delta…done、usage 落库、error 场景（上游 429、超时、disconnect 部分落库）。
  - 验收：`curl -N` 观察到逐字输出与 done；`pytest` 流式用例全绿。

## M5 — 前端聊天核心（2.5d，12-30 ~ 01-02）

- [ ] **T5.1 SSE 前端解析器**：`api/sse.ts`（ReadableStream → 事件解析，处理分片/多事件/心跳裁剪）+ `AbortController` 停止封装。
- [ ] **T5.2 聊天状态与 hook**：`stores/convStore.ts`（消息列表、pendingContent、streamState 状态机、并发互斥）；`hooks/useChatStream.ts`（sendMessage / stopStreaming / regenerate / errorToast）。
- [ ] **T5.3 聊天 UI**：ChatPage 主区、MessageBubble（user/assistant 气泡区别）、思考过程折叠（reasoning）、流式光标动画、ChatInput（textarea 自适应、Enter 发送 / Shift+Enter 换行）、\"停止生成\"按钮、错误重试卡片。
- [ ] **T5.4 渲染增强**：MarkdownRenderer（react-markdown + GFM + rehype-highlight）、代码块复制、消息复制、自动滚动 + \"回到底部\"浮标、空会话引导页。
- [ ] **T5.5 参数面板**：发送区旁 model 切换（deepseek-chat / deepseek-reasoner）、temperature / max_tokens 滑杆、系统提示词编辑（弹窗）。
  - 验收：端到端手测：发送→逐字渲染→停止保留部分内容→重新生成→刷新后历史一致。

## M6 — 会话管理 UI + 体验打磨（2d，01-02 ~ 01-05）

- [ ] **T6.1 侧边栏**：ConvList（列表、置顶排序、相对时间、hover 菜单：重命名/置顶/删除）、NewChat 按钮、搜索框（防抖）、移动端抽屉模式。
- [ ] **T6.2 会话操作接后端**：重命名/置顶/删除实时刷新；删除当前会话自动切新会话；首条消息自动出标题。
- [ ] **T6.3 打磨项**：路由 `/chat/:id` 进入加载历史、骨架屏、空态插画、错误全局 Toast、Loading 态、键盘可访问性（焦点、Esc 关闭弹层）。
- [ ] **T6.4 兼容检查**：Chrome / Edge / Safari / Firefox 深色浅色过一遍；375px 移动端布局。
  - 验收：SPES §8 验收清单逐条人工过检。

## M7 — 测试补全 / 部署 / 文档（1d，01-05 ~ 01-06）

- [ ] **T7.1 前端构建校验**：`tsc --noEmit` 零错误；`npm run build` 产物可静态预览；核心 hook（sse 解析、convStore reducer）补 vitest 单测（≥ 10 条）。
- [ ] **T7.2 后端质量门**：`pytest` 全量回归；补齐 NFR-4 限流用例；`requirements.txt` 锁定主版本。
- [ ] **T7.3 部署文档**：`docs/DEPLOY.md`：uvicorn 生产启动（gunicorn/worker 或 systemd）、React 产物由 Nginx 托管 + `/api` 反代、`proxy_buffering off` 与超时参数、MySQL 备份方案、环境变量清单。
- [ ] **T7.4 收尾**：README（快速启动、架构图、目录说明）；对照 SPES §8 验收清单终检。
  - 验收：全新机器按 DEPLOY.md 可一键跑起；验收清单全勾。

---

## 风险与调整预案

| 风险 | 应对 |
|---|---|
| DeepSeek API 限频影响联调 | 后端 MockServer（T4.4 产物）先行，真实 Key 仅在验收阶段使用 |
| 单人并行 M1/M3 穿插导致节奏紊乱 | 每完成任务勾选，M 里程碑结束时 `git tag` 冻结基线，禁止跳里程碑抢跑 |
| asyncmy / SQLAlchemy 2.x 兼容坑 | M0 用 `SELECT 1` + alembic upgrade 提前暴露问题，必要时降级方案：同步 SQLAlchemy + `run_in_threadpool`（记录在案） |
| scope 蔓延（v1.1 池中需求混入） | 严格对照 SPES §1.3 范围；新需求只入 backlog 不进本次计划 |

## 每日节奏建议

1. 开工前核对昨日勾选与阻塞项；每完成一个任务立即更新本文件勾选状态。
2. 每里程碑结束：跑后端 `pytest` + 前端 `tsc --noEmit`，两个门禁都绿才可 `git tag M{n}` 进入下一阶段。
3. 调试时间盒：任何单点卡壳 > 2h，记录问题并切换到下一任务，日终集中攻坚。
