# Docker 部署

## 组成

| 服务 | 镜像/构建 | 端口 |
|---|---|---|
| frontend | `frontend/Dockerfile`（Nginx） | 8080→80 |
| backend | `backend/Dockerfile`（Uvicorn） | 8000 |
| db | `mysql:8.0` | 3306 |

## 启动

```bash
cp .env.example .env
# 编辑 .env，填入 DEEPSEEK_API_KEY

docker compose up -d --build
```

访问：http://localhost:8080

查看日志：

```bash
docker compose logs -f backend
```

停止：

```bash
docker compose down
```

数据卷保留：`docker compose down` 不删 `mysql_data`；彻底清理加 `-v`。
