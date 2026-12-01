# Creates the app's own Postgres role + database from server/.env.
# psql will ask for YOUR postgres superuser password once; it is never stored.
$ErrorActionPreference = 'Stop'
$envFile = Join-Path $PSScriptRoot '..\server\.env'
$line = Get-Content $envFile | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
if ($line -notmatch '^DATABASE_URL=postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+):(\d+)/(\w+)') { throw 'DATABASE_URL in server/.env is not in the expected form' }
$user = $Matches[1]; $pass = $Matches[2]; $pghost = $Matches[3]; $port = $Matches[4]; $db = $Matches[5]

$psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $psql) { throw 'psql.exe not found under C:\Program Files\PostgreSQL' }

$sql = @"
DO `$`$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$user') THEN
    CREATE ROLE $user LOGIN PASSWORD '$pass';
  ELSE
    ALTER ROLE $user WITH LOGIN PASSWORD '$pass';
  END IF;
END `$`$;
SELECT 'CREATE DATABASE $db OWNER $user' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$db')\gexec
"@
$tmp = New-TemporaryFile
Set-Content -Path $tmp -Value $sql -Encoding ascii
try {
  Write-Host "Creating role '$user' and database '$db' on ${pghost}:$port ..." -ForegroundColor Cyan
  & $psql.FullName -U postgres -h $pghost -p $port -d postgres -v ON_ERROR_STOP=1 -f $tmp
  if ($LASTEXITCODE -ne 0) { throw "psql failed ($LASTEXITCODE)" }
  Write-Host "Done. Database '$db' is ready." -ForegroundColor Green
} finally {
  Remove-Item $tmp -ErrorAction SilentlyContinue
}
