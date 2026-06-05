$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$envPath = Join-Path $root '.env'

if (-not (Test-Path $envPath)) {
  throw ('.env not found: ' + $envPath)
}

$token = (Get-Clipboard -Raw).Trim()
if (-not $token) {
  throw 'Clipboard is empty. Copy the LINE Channel access token.'
}

if ($token.Contains([char]13) -or $token.Contains([char]10)) {
  throw 'Clipboard contains multiple lines. Copy only the Channel access token.'
}

if ($token.Length -lt 80) {
  throw 'The copied value is too short for a Channel access token.'
}

$lines = Get-Content -Encoding UTF8 $envPath
$updated = $false
$newLines = foreach ($line in $lines) {
  if ($line.StartsWith('LINE_CHANNEL_ACCESS_TOKEN=')) {
    $updated = $true
    'LINE_CHANNEL_ACCESS_TOKEN=' + $token
  } else {
    $line
  }
}

if (-not $updated) {
  $newLines += 'LINE_CHANNEL_ACCESS_TOKEN=' + $token
}

Set-Content -Encoding UTF8 -Path $envPath -Value $newLines
Write-Output 'LINE_CHANNEL_ACCESS_TOKEN updated.'
