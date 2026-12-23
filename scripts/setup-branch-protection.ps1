# 配置 GitHub main 分支保护：禁止直推/删除，合并必须走 PR
# 用法（已 gh auth login 且仓库已创建后）：
#   .\scripts\setup-branch-protection.ps1 -Owner <github用户名> -Repo dyz

param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$Repo
)

$ErrorActionPreference = "Stop"
$gh = Get-Command gh -ErrorAction SilentlyContinue
if (-not $gh) {
  $fallback = Join-Path $env:TEMP "gh\bin\gh.exe"
  if (Test-Path $fallback) { $ghExe = $fallback } else { throw "gh not found" }
} else {
  $ghExe = $gh.Source
}

$jsonPath = Join-Path $PSScriptRoot "branch-protection.json"
& $ghExe api `
  -X PUT `
  "repos/$Owner/$Repo/branches/main/protection" `
  -H "Accept: application/vnd.github+json" `
  --input $jsonPath

Write-Host "OK: main branch protection enabled for $Owner/$Repo"
Write-Host "  - require PR to merge"
Write-Host "  - no force push"
Write-Host "  - no deletion"
