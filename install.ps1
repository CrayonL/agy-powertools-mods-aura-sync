# 一键安装 agy-powertools-mods-aura-sync 到 Antigravity 标准插件目录
$ErrorActionPreference = 'Stop'

$pluginId = 'agy-powertools-mods-aura-sync'
$sourceDir = $PSScriptRoot
$targetDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\$pluginId"

Write-Host "[install] 正在安装 $pluginId -> $targetDir"
if ((Resolve-Path $sourceDir).Path.TrimEnd('\') -ine $targetDir.TrimEnd('\')) {
  New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
  $items = @('plugin.json', 'README.md', 'LICENSE', 'assets', 'sidecars', 'test')
  foreach ($item in $items) {
    $src = Join-Path $sourceDir $item
    if (Test-Path $src) {
      Copy-Item -Path $src -Destination (Join-Path $targetDir $item) -Recurse -Force
    }
  }
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  $fallback = Join-Path $env:APPDATA 'Antigravity\bin\agy-node.cmd'
  if (Test-Path $fallback) { $nodeCmd = @{ Source = $fallback } }
}
if (-not $nodeCmd) {
  throw '未找到 Node.js，请先安装 Node.js 22+ 或先启动一次 Antigravity。'
}

Write-Host '[install] 正在编译 64 位 Aura SDK 引擎并探测设备...'
Push-Location (Join-Path $targetDir 'sidecars\aura_sync')
try {
  & $nodeCmd.Source 'server.mjs' '--build-only'
} finally {
  Pop-Location
}

Write-Host '[install] 安装完成！请在 Antigravity 插件页确认启用，或重启一次 Antigravity 生效。'
