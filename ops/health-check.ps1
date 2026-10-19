<#
.SYNOPSIS
    Deterministic, AI-free health check for the ENGINE FAILURE LAB hosting stack.

.DESCRIPTION
    Collects cheap, local checks only (no model calls, no heavy browser smoke):
      * AO daemon readiness (`ao status --json`) plus TCP listener on the daemon port
      * local production origin  http://127.0.0.1:4173/  (HTTP status + <title>)
      * public site              https://engine.webproject.id.lv/  (HTTP status + <title>)
      * the existing cloudflared tunnel process (matched by tunnel id) and any extra
        cloudflared processes (reported, never killed)
      * free disk space on the system drive / repository drive
      * free physical memory
      * the last checkpoint persisted by this health pipeline

    Results are written as machine-readable JSON to
        <StateDir>\state\health.json
    and appended (one JSON object per line) to
        <StateDir>\logs\health.jsonl
    Default StateDir is %USERPROFILE%\.engine-failure-lab (outside Git).

.NOTES
    Security boundaries:
      * Read-only against the host apart from its own state/log files.
      * Never prints tunnel credentials or reads the cloudflared credential file.
      * Never exposes ports, never creates tunnels, never changes DNS.
      * Does not invoke an AI model or any AI API.

.PARAMETER StateDir
    Runtime state directory, outside the Git repository.

.PARAMETER RepoRoot
    ENGINE FAILURE LAB checkout used for production hosting. When omitted the
    resolution order is: $env:ENGINE_LAB_REPO, the primary checkout
    C:\Users\super\Desktop\enginedurability, then the parent of this ops directory.
#>
[CmdletBinding()]
param(
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [string]$RepoRoot,
    [string]$PublicUrl = 'https://engine.webproject.id.lv/',
    [int]$LocalPort = 4173,
    [int]$DaemonPort = 3001,
    [string]$TunnelId = '33dd3150-6097-4c70-94d2-47d08d686391',
    [int]$HttpTimeoutSec = 15,
    [int]$DiskWarnFreeGB = 10,
    [int]$DiskCriticalFreeGB = 3,
    [int]$MemWarnFreeMB = 1024,
    [switch]$NoWrite
)

$ErrorActionPreference = 'Stop'
$startedUtc = (Get-Date).ToUniversalTime()
$script:scriptPath = $PSCommandPath

function Resolve-EngineRepoRoot {
    param([string]$Explicit)

    if ($Explicit) {
        if (Test-Path -LiteralPath (Join-Path $Explicit 'package.json')) {
            return (Resolve-Path -LiteralPath $Explicit).Path
        }
        throw "RepoRoot '$Explicit' does not contain package.json"
    }
    if ($env:ENGINE_LAB_REPO -and (Test-Path -LiteralPath (Join-Path $env:ENGINE_LAB_REPO 'package.json'))) {
        return (Resolve-Path -LiteralPath $env:ENGINE_LAB_REPO).Path
    }
    $primary = 'C:\Users\super\Desktop\enginedurability'
    if (Test-Path -LiteralPath (Join-Path $primary 'package.json')) {
        return (Resolve-Path -LiteralPath $primary).Path
    }
    $candidate = Split-Path -Parent (Split-Path -Parent $script:scriptPath)
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'package.json'))) {
        return (Resolve-Path -LiteralPath $candidate).Path
    }
    return $null
}

function Get-PortListener {
    param([int]$Port)

    $conn = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
    if (!$conn) { return $null }
    $first = $conn | Select-Object -First 1
    $procName = $null
    try { $procName = (Get-Process -Id $first.OwningProcess -ErrorAction Stop).ProcessName } catch { }
    return [ordered]@{
        port    = $Port
        pid     = $first.OwningProcess
        address = "$($first.LocalAddress)"
        process = $procName
    }
}

function Test-SiteTitle {
    param([string]$Url, [int]$TimeoutSec)

    $result = [ordered]@{ ok = $false; url = $Url; statusCode = $null; titleMatch = $false; error = $null }
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSec
        $result.statusCode = [int]$response.StatusCode
        $result.titleMatch = ($response.Content -match [regex]::Escape('<title>ENGINE FAILURE LAB</title>'))
        $result.ok = ($result.statusCode -eq 200 -and $result.titleMatch)
    } catch {
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $result.statusCode = [int]$_.Exception.Response.StatusCode
        }
        $result.error = $_.Exception.Message
    }
    return $result
}

function ConvertTo-FreeSpaceInfo {
    param([System.IO.DriveInfo]$Drive, [int]$WarnGB, [int]$CriticalGB)

    $freeGB = [math]::Round($Drive.AvailableFreeSpace / 1GB, 2)
    $state = if ($freeGB -lt $CriticalGB) { 'critical' } elseif ($freeGB -lt $WarnGB) { 'warning' } else { 'ok' }
    return [ordered]@{
        drive          = $Drive.Name
        totalGB        = [math]::Round($Drive.TotalSize / 1GB, 2)
        freeGB         = $freeGB
        state          = $state
        warnBelowGB    = $WarnGB
        criticalBelowGB = $CriticalGB
        ok             = ($state -ne 'critical')
    }
}

function Resolve-AoCli {
    <#
        Task Scheduler does not always see the AO-injected PATH, so fall back to
        well-known install locations and the daemon run file (no secrets read).
    #>
    $cmd = Get-Command ao -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    if ($env:AO_EXE -and (Test-Path -LiteralPath $env:AO_EXE)) { return $env:AO_EXE }
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\agent-orchestrator\resources\daemon\ao.exe'),
        (Join-Path $env:USERPROFILE '.ao\bin\ao.exe')
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    $runningFile = Join-Path $env:USERPROFILE '.ao\running.json'
    if (Test-Path -LiteralPath $runningFile) {
        try {
            $running = Get-Content -LiteralPath $runningFile -Raw | ConvertFrom-Json
            if ($running.executablePath -and (Test-Path -LiteralPath $running.executablePath)) { return $running.executablePath }
        } catch { }
    }
    return $null
}

# ---------------------------------------------------------------- ao daemon
$aoDaemon = [ordered]@{
    ok            = $false
    cli           = $null
    state         = $null
    ready         = $null
    health        = $null
    pid           = $null
    portListening = $false
    listener      = $null
    error         = $null
}
try {
    $aoCli = Resolve-AoCli
    if ($aoCli) { $aoDaemon.cli = $aoCli }
    $aoDaemon.listener = Get-PortListener -Port $DaemonPort
    $aoDaemon.portListening = [bool]$aoDaemon.listener
    if ($aoCli) {
        $raw = (& $aoCli status --json 2>&1 | Out-String)
        if ($LASTEXITCODE -ne 0) { throw "ao status exited with $LASTEXITCODE" }
        $parsed = $raw | ConvertFrom-Json
        $aoDaemon.state = $parsed.state
        $aoDaemon.ready = $parsed.ready
        $aoDaemon.health = $parsed.health
        $aoDaemon.pid = $parsed.pid
        $aoDaemon.ok = ($parsed.state -eq 'ready') -and $aoDaemon.portListening
    } else {
        $aoDaemon.error = 'ao CLI not found (PATH, AO_EXE, standard install paths)'
    }
} catch {
    $aoDaemon.error = $_.Exception.Message
}

# ------------------------------------------------------------ local origin
$localOrigin = [ordered]@{
    ok        = $false
    port      = $LocalPort
    listener  = $null
    http      = $null
    error     = $null
}
try {
    $localOrigin.listener = Get-PortListener -Port $LocalPort
    $localOrigin.http = Test-SiteTitle -Url "http://127.0.0.1:$LocalPort/" -TimeoutSec 5
    $localOrigin.ok = ($localOrigin.http.ok) -and [bool]$localOrigin.listener
    if (!$localOrigin.listener) { $localOrigin.error = "no listener on port $LocalPort" }
    elseif (!$localOrigin.http.ok) { $localOrigin.error = 'listener present but page check failed' }
} catch {
    $localOrigin.error = $_.Exception.Message
}

# ------------------------------------------------------------- public site
$publicSite = [ordered]@{ ok = $false; http = $null; error = $null }
try {
    $publicSite.http = Test-SiteTitle -Url $PublicUrl -TimeoutSec $HttpTimeoutSec
    $publicSite.ok = $publicSite.http.ok
    if (!$publicSite.ok) {
        $publicSite.error = $publicSite.http.error
        if (!$publicSite.error -and $publicSite.http.statusCode) { $publicSite.error = "HTTP $($publicSite.http.statusCode)" }
        if (!$publicSite.error) { $publicSite.error = 'page did not contain the expected title' }
    }
} catch {
    $publicSite.error = $_.Exception.Message
}

# ------------------------------------------------------- tunnel + processes
$tunnel = [ordered]@{
    ok                 = $false
    tunnelId           = $TunnelId
    engineProcesses    = @()
    otherCloudflared   = @()
    duplicateEngineCount = 0
    error              = $null
}
try {
    $cloudflared = @(Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" -ErrorAction SilentlyContinue)
    foreach ($proc in $cloudflared) {
        $entry = [ordered]@{
            pid         = $proc.ProcessId
            parentPid   = $proc.ParentProcessId
            startedUtc  = if ($proc.CreationDate) { $proc.CreationDate.ToUniversalTime().ToString('o') } else { $null }
            matchesTunnel = ($proc.CommandLine -like "*$TunnelId*")
            kind        = if ($proc.CommandLine -like '*--url*') { 'quick-tunnel' } elseif ($proc.CommandLine -like '*--config*') { 'config-tunnel' } else { 'unknown' }
        }
        if ($entry.matchesTunnel) { $tunnel.engineProcesses += $entry } else { $tunnel.otherCloudflared += $entry }
    }
    $tunnel.duplicateEngineCount = [math]::Max(0, @($tunnel.engineProcesses).Count - 1)
    $tunnel.ok = (@($tunnel.engineProcesses).Count -ge 1)
    if (!$tunnel.ok) { $tunnel.error = 'engine tunnel process not running' }
} catch {
    $tunnel.error = $_.Exception.Message
}

# ------------------------------------------------------------------ disk
$disk = [ordered]@{ ok = $false; system = $null; repo = $null; error = $null }
try {
    $systemDrive = [System.IO.DriveInfo]::new($env:SystemDrive)
    $disk.system = ConvertTo-FreeSpaceInfo -Drive $systemDrive -WarnGB $DiskWarnFreeGB -CriticalGB $DiskCriticalFreeGB
    $disk.ok = $disk.system.ok
    if ($RepoRoot -and (Test-Path -LiteralPath $RepoRoot)) {
        try {
            $repoDrive = [System.IO.DriveInfo]::new(([System.IO.Path]::GetPathRoot((Resolve-Path -LiteralPath $RepoRoot).Path)))
            $disk.repo = ConvertTo-FreeSpaceInfo -Drive $repoDrive -WarnGB $DiskWarnFreeGB -CriticalGB $DiskCriticalFreeGB
            $disk.ok = $disk.ok -and $disk.repo.ok
        } catch { }
    }
} catch {
    $disk.error = $_.Exception.Message
}

# ---------------------------------------------------------------- memory
$memory = [ordered]@{ ok = $false; freeMB = $null; totalMB = $null; usedPercent = $null; error = $null }
try {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    $memory.freeMB = [math]::Round($os.FreePhysicalMemory / 1KB, 0)
    $memory.totalMB = [math]::Round($os.TotalVisibleMemorySize / 1KB, 0)
    $memory.usedPercent = [math]::Round((1 - ($memory.freeMB / $memory.totalMB)) * 100, 1)
    $memory.ok = ($memory.freeMB -ge $MemWarnFreeMB)
} catch {
    $memory.error = $_.Exception.Message
}

# -------------------------------------------------------- last checkpoint
$stateRoot = Join-Path $StateDir 'state'
$lastCheckpoint = [ordered]@{ ok = $true; previousHealthUtc = $null; previousOverall = $null; lastWatchdogRecoveryUtc = $null; error = $null }
try {
    $healthPath = Join-Path $stateRoot 'health.json'
    if (Test-Path -LiteralPath $healthPath) {
        $previous = Get-Content -LiteralPath $healthPath -Raw | ConvertFrom-Json
        $lastCheckpoint.previousHealthUtc = $previous.timestampUtc
        $lastCheckpoint.previousOverall = $previous.overall
    }
    $watchdogPath = Join-Path $stateRoot 'watchdog.json'
    if (Test-Path -LiteralPath $watchdogPath) {
        $watchdogState = Get-Content -LiteralPath $watchdogPath -Raw | ConvertFrom-Json
        $lastCheckpoint.lastWatchdogRecoveryUtc = $watchdogState.lastRecoveryUtc
    }
} catch {
    $lastCheckpoint.error = $_.Exception.Message
}

# ------------------------------------------------------------ repo + build
$repoRootResolved = $null
$build = [ordered]@{ ok = $false; repoRoot = $null; distIndexHtml = $null; indexHtmlUtc = $null; error = $null }
try {
    $repoRootResolved = Resolve-EngineRepoRoot -Explicit $RepoRoot
    $build.repoRoot = $repoRootResolved
    if ($repoRootResolved) {
        $indexPath = Join-Path $repoRootResolved 'dist\index.html'
        if (Test-Path -LiteralPath $indexPath) {
            $build.distIndexHtml = $indexPath
            $build.indexHtmlUtc = (Get-Item -LiteralPath $indexPath).LastWriteTimeUtc.ToString('o')
            $build.ok = $true
        } else {
            $build.error = 'dist\index.html missing; run npm run build'
        }
    } else {
        $build.error = 'repository root not resolved'
    }
} catch {
    $build.error = $_.Exception.Message
}

# Late disk repo attach (RepoRoot may be resolved after the disk section ran).
if ($repoRootResolved -and !$disk.repo) {
    try {
        $repoDrive = [System.IO.DriveInfo]::new(([System.IO.Path]::GetPathRoot($repoRootResolved)))
        $disk.repo = ConvertTo-FreeSpaceInfo -Drive $repoDrive -WarnGB $DiskWarnFreeGB -CriticalGB $DiskCriticalFreeGB
        $disk.ok = $disk.system.ok -and $disk.repo.ok
    } catch { }
}

$checks = [ordered]@{
    aoDaemon       = $aoDaemon
    localOrigin    = $localOrigin
    publicSite     = $publicSite
    tunnel         = $tunnel
    disk           = $disk
    memory         = $memory
    build          = $build
    lastCheckpoint = $lastCheckpoint
}

$failing = @()
foreach ($name in $checks.Keys) {
    if (-not $checks[$name].ok) { $failing += $name }
}

$overall = 'ok'
if (!$localOrigin.ok -or !$tunnel.ok) { $overall = 'down' }
elseif ($failing.Count -gt 0) { $overall = 'degraded' }

$finishedUtc = (Get-Date).ToUniversalTime()
$report = [ordered]@{
    schema       = 1
    source       = 'ops/health-check.ps1'
    timestampUtc = $finishedUtc.ToString('o')
    host         = $env:COMPUTERNAME
    user         = "$env:USERDOMAIN\$env:USERNAME"
    overall      = $overall
    failing      = $failing
    durationMs   = [math]::Round(($finishedUtc - $startedUtc).TotalMilliseconds, 0)
    checks       = $checks
    repoRoot     = $repoRootResolved
}

if (!$NoWrite) {
    New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $StateDir 'logs') -Force | Out-Null
    $json = $report | ConvertTo-Json -Depth 8
    $tmp = Join-Path $stateRoot 'health.json.tmp'
    Set-Content -LiteralPath $tmp -Value $json -Encoding UTF8
    Move-Item -LiteralPath $tmp -Destination (Join-Path $stateRoot 'health.json') -Force
    Add-Content -LiteralPath (Join-Path $StateDir 'logs\health.jsonl') -Value ($report | ConvertTo-Json -Depth 8 -Compress) -Encoding UTF8
}

Write-Output ("overall={0} failing=[{1}] local={2} public={3} tunnel={4} ao={5} -> {6}" -f `
        $overall, ($failing -join ','), $localOrigin.ok, $publicSite.ok, $tunnel.ok, $aoDaemon.ok, (Join-Path $stateRoot 'health.json'))

if ($overall -eq 'down') { exit 2 }
if ($overall -eq 'degraded') { exit 1 }
exit 0
