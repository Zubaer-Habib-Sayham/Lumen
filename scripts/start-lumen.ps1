# Runs Lumen in the background: syncs the B.net servers, fetches artwork, and publishes the public
# site to GitHub Pages. Started at Windows log-on by the "Lumen" scheduled task; restarts itself if it
# ever stops. Logs: logs\lumen.log (rotated at 5 MB).
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force (Join-Path $root 'logs') | Out-Null
$log = Join-Path $root 'logs\lumen.log'

function Write-Log($msg) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg" | Out-File -FilePath $log -Append -Encoding utf8 }

while ($true) {
  if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Move-Item $log "$log.old" -Force }
  Write-Log 'starting Lumen (build + server)'
  # Build the local web app so the server also serves it at http://localhost:4000
  & npm.cmd run build 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
  $env:NODE_ENV = 'production'
  & npm.cmd start 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
  Write-Log "Lumen exited with code $LASTEXITCODE; restarting in 30 s"
  Start-Sleep -Seconds 30
}
