# GitFlow 说明

## 分支

```
main  ←── PR only ──  dev  ←── merge ──  feature/*
```

- **main**：发布分支。禁止直接 push / 删除；仅接受来自 `dev` 的 PR。
- **dev**：日常集成分支。feature 开发完成后合并到此，并可推送远程。
- **feature/\***：从 `dev` 拉出，单任务开发，完成后合并回 `dev`（建议 `--no-ff`）。

## 远程保护（GitHub）

对 `main` 启用 Branch protection：

1. Require a pull request before merging
2. Do not allow force pushes
3. Do not allow deletions
4. Restrict who can push（或不允许任何人直推）

## Agent 规则

项目内 `.cursor/rules/gitflow.mdc` 对 Agent **始终生效**，必须按上述流程开发。

## ��֧�����嵥

- [x] main ��ֱֹ�� push
- [x] main ��ֹɾ��
- [x] �ϲ� main ����ͨ�� PR
- [x] ������ feature/* �������ϲ��� dev

