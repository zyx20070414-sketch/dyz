# 配置 GitHub main 分支保护：禁止直推/删除，合并必须走 PR
# 用法：在已登录 gh 且已 push 远程后执行
#   .\scripts\setup-branch-protection.ps1 -Owner <github用户名> -Repo dyz

param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$Repo
)

$ErrorActionPreference = "Stop"

gh api `
  -X PUT `
  "repos/$Owner/$Repo/branches/main/protection" `
  -H "Accept: application/vnd.github+json" `
  -f required_status_checks='' `
  -F enforce_admins=true `
  -f required_pull_request_reviews='{"required_approving_review_count":0}' `
  -F restrictions='' `
  -F allow_force_pushes=false `
  -F allow_deletions=false `
  -F block_creations=false `
  -F required_linear_history=false `
  -F allow_squash_merge=true `
  -F allow_merge_commit=true `
  -F allow_rebase_merge=true

Write-Host "OK: main branch protection enabled for $Owner/$Repo"
Write-Host "  - require PR to merge"
Write-Host "  - no force push"
Write-Host "  - no deletion"
