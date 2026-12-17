param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin')

$ErrorActionPreference = 'Stop'
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$root = Join-Path $tempRoot ('kell-schedule-test-' + [guid]::NewGuid().ToString('N'))
$data = Join-Path $root 'data'
$pgCtl = Join-Path $PostgresBin 'pg_ctl.exe'
$psql = Join-Path $PostgresBin 'psql.exe'
$started = $false
$jobs = @()
try {
    New-Item -ItemType Directory -Path $root | Out-Null
    & (Join-Path $PostgresBin 'initdb.exe') -D $data -A trust -U postgres --no-locale | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'initdb falhou.' }
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $listener.Start()
    $port = $listener.LocalEndpoint.Port
    $listener.Stop()
    # Evita que o servidor herde o pipe do PowerShell.
    $startArgs = '-D "' + $data + '" -l "' + (Join-Path $root 'postgres.log') + '" -o "-h 127.0.0.1 -p ' + $port + '" -w start'
    $start = Start-Process -FilePath $pgCtl -ArgumentList $startArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root 'start.out') -RedirectStandardError (Join-Path $root 'start.err')
    $start.WaitForExit()
    if ($start.ExitCode -ne 0) { throw 'PostgreSQL local não iniciou.' }
    $started = $true
    $connection = @('-h','127.0.0.1','-p',"$port",'-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1')
    $fixture = Join-Path $root 'fixture.sql'
    @'
CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA kell_security;
CREATE TABLE kell_security.tenant_members(tenant_id uuid);
CREATE TABLE public.configuracoes(tenant_id uuid PRIMARY KEY, horario_funcionamento jsonb);
CREATE TABLE public.usuarios(tenant_id uuid, id text, papel text, ativo boolean);
CREATE TABLE public.ordens_servico(id text PRIMARY KEY, tenant_id uuid, id_mecanico text,
  data_agendamento timestamptz, duracao_estimada integer, status text);
'@ | Set-Content -LiteralPath $fixture -Encoding UTF8
    & $psql @connection -f $fixture | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Fixture falhou.' }
    $migration = Join-Path $PSScriptRoot '../supabase/migrations/20261217002453_enforce_mechanic_scheduling.sql'
    & $psql @connection -f $migration | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Migration falhou.' }
    & $psql @connection -c "INSERT INTO configuracoes VALUES ('10000000-0000-4000-8000-000000000001', '{}'); INSERT INTO usuarios VALUES ('10000000-0000-4000-8000-000000000001','m1','MECHANIC',true);" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Dados de teste falharam.' }
    $insert = "INSERT INTO ordens_servico VALUES ('ID','10000000-0000-4000-8000-000000000001','m1','2026-12-16 11:00:00-03',60,'SCHEDULED');"
    $jobs += Start-Job -ScriptBlock {
        param($exe, $port, $sql)
        $ErrorActionPreference = 'Continue'
        $output = & $exe -h 127.0.0.1 -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -c $sql 2>&1 | Out-String
        @{ code = $LASTEXITCODE; output = $output }
    } -ArgumentList $psql, $port, ("BEGIN; " + $insert.Replace('ID','1') + " SELECT pg_sleep(4); COMMIT;")
    $locked = $false
    for ($i = 0; $i -lt 60; $i++) {
        $count = & $psql @connection -t -A -c "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted;"
        if ([int]$count -gt 0) { $locked = $true; break }
        Start-Sleep -Milliseconds 100
    }
    if (!$locked) { throw 'A primeira sessão não adquiriu a trava.' }
    $jobs += Start-Job -ScriptBlock {
        param($exe, $port, $sql)
        $ErrorActionPreference = 'Continue'
        $output = & $exe -h 127.0.0.1 -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -c $sql 2>&1 | Out-String
        @{ code = $LASTEXITCODE; output = $output }
    } -ArgumentList $psql, $port, $insert.Replace('ID','2')
    $first = Receive-Job -Job $jobs[0] -Wait
    $second = Receive-Job -Job $jobs[1] -Wait
    if ($first.code -ne 0 -or $second.code -eq 0 -or $second.output -notmatch 'OS #1') {
        throw "Resultado inesperado: primeira $($first.code), segunda $($second.code). $($second.output)"
    }
    Write-Output 'Concorrência validada em duas sessões PostgreSQL.'
} finally {
    if ($jobs.Count) { $jobs | Remove-Job -Force }
    if ($started) { & $pgCtl -D $data -m fast -w stop | Out-Null }
    $resolved = [System.IO.Path]::GetFullPath($root)
    if ($resolved.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path $resolved -Leaf) -match '^kell-schedule-test-[0-9a-f]{32}$' -and
        (Test-Path -LiteralPath $resolved)) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
