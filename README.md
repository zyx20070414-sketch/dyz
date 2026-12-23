# DeepSeek Web Chat

类 ChatGPT 的 DeepSeek 流式聊天应用：JWT 登录注册、会话管理、Markdown 流式渲染、深度思考（reasoner）、联网搜索、模型切换。

## 技术栈

- 前端：React + Vite + TypeScript + Tailwind + Zustand
- 后端：FastAPI + SQLAlchemy 2 (aiomysql) + Alembic
- 数据库：MySQL 8
- 模型：DeepSeek API（SSE）

## 快速启动（本地开发）

### 1. 数据库

创建库 `db_dyz`（utf8mb4），配置 `backend/.env`。

### 2. 后端

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
# 编辑 .env：填入真实 DEEPSEEK_API_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 3. 前端

```bash
cd frontend
npm install
npm run dev
```

打开 http://localhost:5173

默认账号（若已初始化）：`admin` / `admin123`

## GitFlow

见 [docs/GITFLOW.md](docs/GITFLOW.md)。分支：`main` / `dev` / `feature/*`。  
Agent 强制规则：`.cursor/rules/gitflow.mdc`。

## Docker 一键启动

```bash
cp .env.example .env   # 填入 DEEPSEEK_API_KEY
docker compose up -d --build
```

浏览器打开 http://localhost:8080 。详情见 [docs/DEPLOY.md](docs/DEPLOY.md)。

## 测试

```bash
cd backend && pytest
cd frontend && npm run build
```
