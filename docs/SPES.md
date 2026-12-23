# SPES.md — DeepSeek Web Chat 项目规划设计文档

- **版本**：v1.0
- **日期**：2026-12-23
- **技术栈**：React 18 + Vite + TypeScript + Tailwind CSS + Zustand ｜ FastAPI (Python 3.11) + SQLAlchemy 2.x ｜ MySQL 8 ｜ DeepSeek API（SSE 流式）

---

## 1. 项目概述

### 1.1 项目背景

构建一个类 ChatGPT 的 DeepSeek AI 聊天 Web 应用。用户注册登录后即可与 DeepSeek 大模型进行多轮对话，回答以流式（SSE）逐字输出，会话与消息历史持久化存储，支持断点续聊、历史管理与 Markdown/代码渲染。

### 1.2 项目目标

| 目标 | 说明 |
|---|---|
| 流式对话体验 | 基于 SSE 实现"边生成边渲染"的逐字输出，TTFB < 2s |
| 会话持久化 | 用户、会话、消息全部落库 MySQL，历史记录永不丢失 |
| 安全可控 | 用户凭 API Key，Key 仅存后端，前端零暴露 |
| 工程化 | 前后端分离、类型完备（TS + Pydantic）、可测试、可扩展 |

### 1.3 范围定义

**MVP 包含**：注册/登录（JWT）、会话 CRUD、SSE 流式聊天、停止生成、历史消息查看、Markdown + 代码高亮渲染、模型参数（temperature/max_tokens）配置、深色/浅色主题。

**MVP 不包含**：多租户/团队、计费系统、插件市场、语音/图片多模态、RAG 知识库、会话导出（列入 v1.1 迭代池）。

---

## 2. 需求分析

### 2.1 功能需求

#### FR-1 用户认证
- FR-1.1 注册：用户名 + 邮箱 + 密码（≥8 位），用户名/邮箱唯一。
- FR-1.2 登录：返回 JWT Access Token（有效期 7 天），前端持久化并自动注入请求头。
- FR-1.3 获取当前用户信息：`GET /api/auth/me`。
- FR-1.4 未登录访问受保护接口一律返回 `401`，前端拦截后跳转登录页。

#### FR-2 会话管理
- FR-2.1 新建会话：默认标题"新对话"，发出首条消息后自动取消息前 20 字作标题（可后续由 AI 补全）。
- FR-2.2 会话列表：按 `updated_at` 倒序、支持分页与关键字搜索（标题模糊匹配）。
- FR-2.3 重命名会话、置顶/取消置顶会话。
- FR-2.4 删除会话（级联删除消息，采用软删除标记 `is_deleted`）。

#### FR-3 对话消息
- FR-3.1 发送消息：携带 `conversation_id` 与用户输入，后端自动拼接最近 N 轮历史上下文（默认 20 条）调用 DeepSeek。
- FR-3.2 流式输出：助手回复经 SSE 逐字推送到前端渲染，流结束后以完整消息落库。
- FR-3.3 停止生成：前端终止连接 → 后端取消上游 DeepSeek 流 → 已生成部分落库（role=assistant，标记 `finished=false`），保证不丢内容。
- FR-3.4 重新生成：删除最近一条助手消息，复用相同上下文重新发起请求。
- FR-3.5 消息历史：进入会话按时间正序分页加载消息。
- FR-3.6 支持思考过程（reasoning_content）折叠展示（当模型开启思考模式时）。

#### FR-4 聊天参数与模型
- FR-4.1 模型选择：`deepseek-chat` / `deepseek-reasoner`，会话级保存，可切换。
- FR-4.2 参数配置：temperature（0~2）、max_tokens、top_p，写入会话。
- FR-4.3 系统提示词：每会话可配置 system prompt（仅 reasoner 模型或 chat 模型均支持，存 conversations.system_prompt）。

#### FR-5 渲染与体验
- FR-5.1 Markdown 渲染（GFM：表格、任务列表、代码块）+ 代码语法高亮（高亮自动识别语言）。
- FR-5.2 代码块一键复制；聊天消息一键复制。
- FR-5.3 响应式布局：桌面端侧边栏 + 主聊天区；移动端侧边栏抽屉化。
- FR-5.4 深色/浅色主题切换（Tailwind `dark` class），跟随系统偏好，可手动覆盖。
- FR-5.5 新消息自动滚动到底部，向上滚动时暂停自动滚动并显示"回到底部"浮标。
- FR-5.6 流式期间展示光标动画与"停止生成"按钮。

### 2.2 非功能需求（NFR）

| 编号 | 类别 | 要求 |
|---|---|---|
| NFR-1 | 性能 | 流式 TTFB ≤ 2s（不含 LLM 排队）；会话列表接口 P95 ≤ 200ms；前端首屏（gzip 后）< 500KB |
| NFR-2 | 并发 | 单机支持 100 并发 SSE 长连接；每个 SSE 一个上游 socket 直连 DeepSeek |
| NFR-3 | 可用性 | 上游超时/限流(429)/欠费(402) 需以 SSE `error` 事件优雅反馈，前端可重试 |
| NFR-4 | 安全 | API Key 仅存服务端环境变量；密码 bcrypt；JWT 签名验证；SQL 参数化；CORS 白名单；接口限流 |
| NFR-5 | 可维护性 | 前端 TS strict；后端 Pydantic v2 全量校验；核心链路（认证/会话/流式）单测覆盖 ≥ 80% |
| NFR-6 | 兼容性 | 支持 Chrome/Edge/Safari/Firefox 最近两个大版本；服务端 Python 3.11 / MySQL 8.0 |

---

## 3. 技术选型与架构设计

### 3.1 技术选型理由

| 决策点 | 选择 | 理由 |
|---|---|---|
| 流式协议 | SSE（fetch + ReadableStream 读取） | 单向流场景最优解：无需 WebSocket 升级、穿透代理简单、浏览器可 `AbortController` 停止；不用 EventSource（无法带 POST body 与 Authorization 头，故用 fetch 读流） |
| 状态管理 | Zustand | 轻量、无 Provider 嵌套、支持非 React 环境订阅（SSE 解析层可用） |
| 样式方案 | Tailwind CSS | 原子类 + 设计令牌，快速统一 UI；深色模式内置 |
| 数据校验 | Pydantic v2 | 与 FastAPI 天然集成，请求/响应全量类型约束 |
| ORM | SQLAlchemy 2.x（async 模式） | 配合 `asyncmy` 驱动，SSE 场景事件循环不阻塞 |
| 迁移 | Alembic | 数据库版本化管理 |
| API Key 管理 | 服务端 `.env` | 不落库、不进前端 bundle，杜绝泄露面；后续可扩展为管理后台配置表 |
| 认证 | JWT（PyJWT）+ bcrypt（passlib） | 无状态、前后端分离标准方案 |

### 3.2 总体架构

```
┌──────────────────────── Browser ────────────────────────┐
│  React 18 (Vite)                                         │
│  ┌──────────┐ ┌───────────┐ ┌─────────────────────────┐ │
│  │ 页面/组件 │ │ Zustand   │ │ api 层 (fetch 封装 +      │ │
│  │ (Tailwind)│ │ (会话/UI) │ │ 流读取器 / auth 拦截器)    │ │
│  └──────────┘ └───────────┘ └──────────┬──────────────┘ │
└─────────────────────────────────────────┼────────────────┘
                          HTTPS / JSON + SSE(text/event-stream)
┌─────────────────────────────────────────┼────────────────┐
│  FastAPI (uvicorn, async)                │                │
│  ┌─────────┐ ┌─────────┐ ┌───────────────▼─────────────┐ │
│  │ 中间件   │ │ API 路由 │ │ Services: ChatService(SSE), │ │
│  │ CORS/限流│ │ auth/    │ │ AuthService, DeepSeekClient │ │
│  │ JWT认证  │ │ convs/   │ │ (httpx, stream=True)        │ │
│  │         │ │ chat     │ └───────────┬─────────────────┘ │
│  └─────────┘ └────┬────┘            │(SSE 流)            │
│            SQLAlchemy 2.x async     ▼                    │
│               ┌────────────┐   ┌──────────────────┐      │
│               │ MySQL 8    │   │ DeepSeek API      │      │
│               │ users/     │   │ https://api.deepseek.com │
│               │ convs/msgs │   │ chat/completions          │
│               └────────────┘   └──────────────────┘      │
└───────────────────────────────────────────────────────────────────────────┘
```

**SSE 数据流（一次对话的生命周期）**：

1. 前端 `POST /api/chat/stream`，body：`{conversation_id, content, model?, params?}`。
2. 后端校验 → 落库 user 消息 → 读取最近 20 条历史（含 system prompt）→ 组装 OpenAI 兼容 messages。
3. `httpx.AsyncClient.stream` 调用 DeepSeek `stream=true`。
4. 逐 chunk 解析 delta，转码为统一 SSE 事件写回响应；同时内存拼接完整内容。
5. 上游结束 → 落库 assistant 消息（含 usage）→ 发送 `done` 事件 → 关闭响应。
6. 前端拿到 `done` 后刷新本地会话标题/时间排序；任一环节出错发送 `error` 事件并回滚 user 消息。

### 3.3 前端架构

```
frontend/
├── index.html
├── vite.config.ts            # dev 代理 /api → localhost:8000
├── tailwind.config.js        # 主题令牌 + dark mode 'class'
├── tsconfig.json             # strict: true
└── src/
    ├── main.tsx / App.tsx    # 路由：/login /register /chat[/:id]
    ├── api/
    │   ├── http.ts           # fetch 封装：baseURL、JWT 头、401 统一处理
    │   ├── auth.ts convs.ts  # 各资源 API
    │   └── sse.ts            # SSE 解析器：ReadableStream → {event,data} 生成器；AbortController 停止
    ├── stores/
    │   ├── authStore.ts      # token / user / login / logout（persist 到 localStorage）
    │   ├── convStore.ts      # 会话列表、当前会话、消息、流式状态（isStreaming, pendingContent）
    │   └── uiStore.ts        # 主题、移动端侧边栏展开、参数面板
    ├── pages/                # LoginPage / RegisterPage / ChatPage
    ├── components/
    │   ├── chat/             # MessageBubble, ChatInput, StopButton, ReasoningBlock
    │   ├── sidebar/          # ConvList, ConvItem, NewChatButton, SearchBox
    │   ├── markdown/         # MarkdownRenderer（react-markdown + rehype-highlight）
    │   └── common/           # Button, Modal, Toast, Spinner, EmptyState
    ├── hooks/                # useChatStream / useAutoScroll / useTheme
    ├── types/                # 与后端 Pydantic 对齐的 TS 类型
    └── utils/                # 时间格式化、剪贴板、token 估算
```

**关键组件与状态**：

- `useChatStream`：核心 hook。启动流 → 逐 delta 追加进 `convStore.pendingContent` → `done` 时把 pending 固化为正式 message → `error` 时 toast 并置失败态。
- `convStore` 状态机：`idle → sending → streaming → done | stopped | error`。
- 同一时间最多运行 1 个流；切换会话时若有活动流，先 abort。

### 3.4 后端架构

```
backend/
├── app/
│   ├── main.py               # FastAPI 实例、CORS、路由挂载、限流器
│   ├── core/
│   │   ├── config.py         # pydantic-settings 读取 .env（DB/DeepSeek/JWT）
│   │   ├── security.py       # bcrypt 哈希、JWT 签发/校验、get_current_user 依赖
│   │   └── database.py       # async engine + session 工厂 + Base
│   ├── models/               # SQLAlchemy: user / conversation / message
│   ├── schemas/              # Pydantic: auth / conversation / message / chat / sse 事件
│   ├── api/
│   │   ├── deps.py
│   │   └── routes/           # auth.py / conversations.py / chat.py / models.py
│   ├── services/
│   │   ├── deepseek_client.py# httpx 流式调用 + 超时/重试/限流兜底
│   │   ├── chat_service.py   # 上下文组装、SSE 生成器、落库、停止处理
│   │   └── auth_service.py   # 注册/登录业务逻辑
│   └── utils/sse.py          # SSE 事件格式化工具
├── alembic/                  # 迁移脚本
├── tests/                    # pytest + httpx AsyncClient
├── requirements.txt
├── .env.example
└── alembic.ini
```

**关键设计**：

- **SSE 生成器 + `StreamingResponse`**：`media_type="text/event-stream"`，响应头 `Cache-Control: no-cache`、`X-Accel-Buffering: no`。生成器通过 `asyncio` 任务监听 `request.is_disconnected()` 或接收停止信号（`asyncio.Event`），触发上游流关闭。
- **停止生成机制**：前端 abort → uvicorn 断开 → 生成器捕获 `GeneratorExit`/disconnect → 关闭上游 stream → 已拼接内容落库后终止。不需要专用停止接口，链路最简。
- **错误协议**：HTTP 层错误（401/404/422）正常 JSON；流进行中的错误（上游 429/超时/网络中断）一律转 SSE `error` 事件，保证前端展示层统一。

### 3.5 数据库设计（MySQL 8, utf8mb4）

```
users
├── id            BIGINT UNSIGNED PK AUTO_INCREMENT
├── username      VARCHAR(32)  UNIQUE NOT NULL
├── email         VARCHAR(128) UNIQUE NOT NULL
├── password_hash VARCHAR(128) NOT NULL
├── avatar        VARCHAR(255) NULL          # 预留（默认 null → 前端首字母头像）
├── created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
└── updated_at    DATETIME NOT NULL ON UPDATE

conversations
├── id            BIGINT UNSIGNED PK AUTO_INCREMENT
├── user_id       BIGINT UNSIGNED NOT NULL   # FK → users.id
├── title         VARCHAR(100) NOT NULL DEFAULT '新对话'
├── model         VARCHAR(32)  NOT NULL DEFAULT 'deepseek-chat'
├── system_prompt TEXT NULL
├── temperature   DECIMAL(3,2) NOT NULL DEFAULT 1.0
├── max_tokens    INT NOT NULL DEFAULT 4096
├── is_pinned     TINYINT(1) NOT NULL DEFAULT 0
├── is_deleted    TINYINT(1) NOT NULL DEFAULT 0
├── created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
└── updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE
    INDEX idx_user_updated (user_id, is_deleted, updated_at DESC)

messages
├── id               BIGINT UNSIGNED PK AUTO_INCREMENT
├── conversation_id  BIGINT UNSIGNED NOT NULL  # FK → conversations.id
├── role             ENUM('user','assistant') NOT NULL
├── content          MEDIUMTEXT NOT NULL
├── reasoning_content MEDIUMTEXT NULL          # 思考过程（reasoner）
├── prompt_tokens    INT NULL
├── completion_tokens INT NULL
├── finished         TINYINT(1) NOT NULL DEFAULT 1   # 0=用户手动停止
├── created_at       DATETIME DEFAULT CURRENT_TIMESTAMP
    INDEX idx_conv_id (conversation_id, id)
    INDEX idx_conv_created (conversation_id, created_at)
```

约束说明：删除会话 → 标记 `is_deleted=1`（列表查询过滤），消息不物理删除；FK 采用 `ON DELETE CASCADE` 作为兜底。

---

## 4. API 设计

BaseURL：`/api`。除 auth 外全部需要 `Authorization: Bearer <JWT>`。

### 4.1 认证 `api/routes/auth.py`

| 方法 | 路径 | 请求体 | 响应 | 说明 |
|---|---|---|---|---|
| POST | /auth/register | `{username, email, password}` | 201 `{id, username, email, token}` | 重名/重邮 409 |
| POST | /auth/login | `{username, password}` | 200 `{token, user}` | 失败 401 |
| GET | /auth/me | — | 200 `UserOut` | 当前用户 |

### 4.2 会话 `api/routes/conversations.py`

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | /conversations?page=&size=&keyword= | 分页列表（含 last_message 摘要，`{items, total, page, size}`），关键字过滤 title |
| POST | /conversations | 创建 `{title?, model?}` → 201 ConversationOut |
| GET | /conversations/{id} | 详情（校验归属） |
| PATCH | /conversations/{id} | 更新 `{title?, is_pinned?, model?, temperature?, max_tokens?, system_prompt?}` |
| DELETE | /conversations/{id} | 软删除 → 204 |
| GET | /conversations/{id}/messages?before_id=&size= | 按时间正序分页拉取历史消息 |

### 4.3 聊天（SSE）`api/routes/chat.py`

**POST /chat/stream**（请求完成后连接转为 SSE）

```
Body: { "conversation_id": 12, "content": "...", 
        "model"?: "deepseek-chat", "temperature"?: 1.0, "max_tokens"?: 4096 }
```

**SSE 事件协议**（心跳 ping 每 15s 防中间层超时）：

```
event: delta      data: {"content": "你好"}            # 正文增量（累积渲染）
event: reasoning  data: {"content": "..."}              # 思考增量（可选）
event: done       data: {"message_id": 3, "usage": {"prompt_tokens":12,"completion_tokens":58}}
event: error      data: {"code": "upstream_429", "message": "上游限流，请稍后重试"}
event: ping       data: {}
```

约定：`done`/`error` 为终止事件；`error` 出现时后端回滚本次 user 消息并返回 `rollback: true`。

### 4.4 其他

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | /models | 可用模型列表 `[{id:"deepseek-chat", name:"DeepSeek Chat"}, ...]` |
| DELETE | /messages/{id} | 删除单条消息（"重新生成"复用） |
| GET | /health | 存活探针（含 DB ping） |

**统一响应约定**：成功 `2xx`；校验失败 422（Pydantic detail）；错误 `{detail: string}`。

---

## 5. 安全设计

1. **凭据安全**：DeepSeek API Key 仅存 `.env`（`DEEPSEEK_API_KEY`），前端不可见；`.env` 不入 git。
2. **认证**：密码 bcrypt(cost=12)；JWT HS256，secret ≥ 32 字节，有效期 7 天；`get_current_user` 依赖统一鉴权。
3. **注入防护**：SQLAlchemy 参数化查询；Pydantic 输入长度限制（消息 ≤ 4000 tokens，标题 ≤ 100 字符）。
4. **CORS**：`allow_origins` 白名单（dev: `http://localhost:5173`，prod: 生产域名），`allow_credentials=True`。
5. **限流**：登录注册接口 5 次/分钟/IP；聊天接口 20 次/分钟/用户（`slowapi`）。
6. **越权防护**：所有会话/消息读写在 service 层校验 `conversation.user_id == current_user.id`，否则 404（不暴露资源存在性）。
7. **前端**：token 存 localStorage（MVP 权衡，文档标注风险与升级 refresh-token 方案）；dangerouslySetInnerHTML 仅用于经 react-markdown 净化后的输出。

---

## 6. 关键风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| DeepSeek 上游限流(429)/欠费(402) | 对话中断 | SSE error 事件明确码值；前端展示可重试；用户消息不落库或落库后标记失败 |
| SSE 长连接被反向代理/Nginx 缓冲 | 流式失效 | Nginx 配置 `proxy_buffering off` + 心跳 ping；文档给出部署片段 |
| 用户中途刷新页面 | 流中断、消息丢失 | 后端 disconnect 兜底落库已生成部分；前端恢复会话时拉取完整历史 |
| 停止生成与落库竞态 | 消息重复/丢失 | 单 asyncio 任务内顺序处理（落库后发送 done），以 `finally` 兜底 |
| 上下文窗口超限 | 上游 400 | 服务端按 messages 数（20 条）+ 估算 token 双限制截断 |

---

## 7. 环境与配置清单

| 项 | 值 |
|---|---|
| 后端 | Python 3.11；fastapi / uvicorn / sqlalchemy[asyncio] / asyncmy / alembic / pydantic-settings / httpx / pyjwt / passlib[bcrypt] / slowapi / pytest |
| 前端 | node ≥ 18；react 18 / react-dom / react-router-dom 6 / zustand / react-markdown / rehype-highlight / highlight.js / tailwindcss / typescript / vite |
| 数据库 | MySQL 8.0，utf8mb4，连接池 `pool_size=10, max_overflow=20` |

`.env.example`（后端）：`DATABASE_URL`、`DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL=https://api.deepseek.com`、`JWT_SECRET`、`JWT_EXPIRE_DAYS=7`、`CORS_ORIGINS`、`RATE_LIMIT_*`。

---

## 8. 验收标准（可测试性清单）

- [ ] 注册 → 登录 → 进入聊天页，刷新后仍保持登录态
- [ ] 新建会话发送消息，DeepSeek 回复逐字出现，TTFB < 2s
- [ ] 停止生成后部分回复保留在历史中，重新进入会话可见
- [ ] "重新生成"覆盖最近一条助手回复
- [ ] 会话重命名/置顶/删除/搜索均生效，删除后列表不可见
- [ ] Markdown 表格/代码块正常渲染，代码块可复制，深色模式无样式破损
- [ ] 401 过期自动跳登录；访问他人会话返回 404
- [ ] 上游断网时前端收到 error 事件并可重试
- [ ] `pytest` 核心链路通过；前端 `tsc --noEmit` 零错误
