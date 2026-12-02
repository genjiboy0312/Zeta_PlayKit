$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$artifacts = Join-Path $root 'artifacts'

node (Join-Path $PSScriptRoot 'build.mjs')
if ($LASTEXITCODE -ne 0) { throw 'PlayKit build failed.' }

$manifestPath = Join-Path $dist 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$archivePath = Join-Path $artifacts "Zeta_PlayKit-v$($manifest.version)-chrome.zip"
New-Item -ItemType Directory -Path $artifacts -Force | Out-Null
Compress-Archive -Path (Join-Path $dist '*') -DestinationPath $archivePath -Force
Get-FileHash -LiteralPath $archivePath -Algorithm SHA256
