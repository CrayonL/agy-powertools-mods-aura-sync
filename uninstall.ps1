# 一键卸载 agy-powertools-mods-aura-sync
param([switch]$PurgeData)
$ErrorActionPreference = 'Stop'

$pluginId = 'agy-powertools-mods-aura-sync'
$targetDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\$pluginId"
$dataDir = Join-Path $env:USERPROFILE ".gemini\antigravity\plugin_data\$pluginId"

Get-Process -Name 'aura-worker' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 300

if (Test-Path $targetDir) {
  Remove-Item -Path $targetDir -Recurse -Force
  Write-Host "[uninstall] 已删除插件目录: $targetDir"
} else {
  Write-Host "[uninstall] 插件目录不存在: $targetDir"
}

if ($PurgeData -and (Test-Path $dataDir)) {
  Remove-Item -Path $dataDir -Recurse -Force
  Write-Host "[uninstall] 已清理插件数据目录: $dataDir"
}
Write-Host '[uninstall] 卸载完成。'
