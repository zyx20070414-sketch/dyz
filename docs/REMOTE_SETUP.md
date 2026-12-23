# 远程仓库与分支保护（评分项 4 / 5）

## 前置

1. 安装 [GitHub CLI](https://cli.github.com/) 或使用已下载的 `gh.exe`
2. 登录：`gh auth login`（浏览器授权）

## 创建仓库并推送（GitFlow）

在项目根目录：

```bash
# 1) 先推送受保护主分支（当前为基线）
git checkout main
git push -u origin main

# 2) 推送集成分支（含全部功能）
git checkout dev
git push -u origin dev

# 3) 可选：推送 feature 分支留档
git push -u origin feature/deepseek-web-chat
```

若尚未有远程：

```bash
gh repo create dyz --private --source=. --remote=origin
# 若 create 已 push 了当前分支，再执行：
git push -u origin main
git push -u origin dev
```

## 提交 PR：dev → main

```bash
gh pr create --base main --head dev --title "Release: merge dev into main" --body "## Summary
- DeepSeek Web Chat 完整功能
- Docker / Compose 容器化
- GitFlow 文档与 Agent 规则

## Test plan
- [ ] docker compose up -d --build
- [ ] 打开 http://localhost:8080 注册登录并发消息
"
```

## 配置 main 分支保护

```powershell
.\scripts\setup-branch-protection.ps1 -Owner <你的GitHub用户名> -Repo dyz
```

保护效果：

- 禁止直接 push 到 `main`
- 禁止删除 `main`
- 合并进 `main` 必须通过 Pull Request

也可在 GitHub 网页：Settings → Branches → Add rule → `main`，勾选：

- Require a pull request before merging
- Do not allow bypassing the above settings（可选）
- Allow force pushes：关闭
- Allow deletions：关闭
