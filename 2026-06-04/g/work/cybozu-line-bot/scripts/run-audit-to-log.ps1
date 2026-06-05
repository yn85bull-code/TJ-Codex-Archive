$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $Root "workflow-audits"
$LogPath = Join-Path $LogDir "last-run.log"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

Set-Location $Root
node scripts/audit-cybozu-workflows.mjs --limit 3 *> $LogPath

