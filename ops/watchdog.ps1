<#
.SYNOPSIS
    Bounded recovery watchdog for the ENGINE FAILURE LAB public hosting stack.

.DESCRIPTION
    Runs outside the AI runtime and does not invoke a model. Each run:

      1. Takes a single-instance lock so overlapping scheduled runs cannot race.
      2. Runs ops/health-check.ps1 (deterministic checks + JSON state).
      3. If the local origin or the existing tunnel is down, restarts the stack
         through the existing scripts/start-public.ps1. That script reuses the
         existing Cloudflare tunnel configuration and never creates a tunnel,
         hostname or DNS record.
      4. Applies a circuit breaker: repeated failures or too many recovery
         attempts per hour put the watchdog into quarantine instead of
         restarting forever. Quarantine is recorded; the next run logs and exits.
      5. Deploy-induced outages are handled by their own rule: when the origin
         is down and the last deploy is recent, the outage is attributed to the
         deploy, it is recovered immediately (it does not count towards the
         consecutive-failure breaker), and the recovery is recorded in the
         reliability log so it shows up in the daily report as a recovered
         failure.
      6. Appends every recovery attempt and its outcome to
         <StateDir>\logs\watchdog.jsonl and keeps state in
         <StateDir>\state\watchdog.json (both outside Git).

    Explicit safety rules:
      * Never kills processes. A port occupied by a foreign application is
        reported and treated as non-recoverable, not terminated.
      * Never creates a new tunnel, never edits DNS, never prints credentials.
      * Only the game site may be public; the watchdog never starts or exposes
        AO, AI APIs, file managers or unrelated local ports.

.PARAMETER StateDir
    Runtime state directory outside Git (default %USERPROFILE%\.engine-failure-lab).

.PARAMETER RepoRoot
    Production checkout. Resolution: explicit value, $env:ENGINE_LAB_REPO,
    C:\Users\super\Desktop\enginedurability, then the parent of ops/.

.PARAMETER FailureThreshold
    Consecutive failed health runs before quarantine.

.PARAMETER QuarantineMinutes
    How long the watchdog stays quarantined after tripping the breaker.

.PARAMETER MaxRecoveriesPerHour
    Hard cap on recovery attempts in a rolling hour.

.PARAMETER DeployRecoveryWindowMinutes
    How long after a deploy an outage still counts as deploy-induced. The
    default is 30 minutes.

.PARAMETER DryRun
    Run checks and record state, but never start anything.
#>
[CmdletBinding()]
param(
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [string]$OpsDir,
    [string]$RepoRoot,
    [int]$FailureThreshold = 3,
    [int]$QuarantineMinutes = 30,
    [int]$MaxRecoveriesPerHour = 3,
    [int]$RecoveryTimeoutSec = 120,
    [int]$DeployRecoveryWindowMinutes = 30,
    [string]$ReliabilityLogPath = (Join-Path $env:USERPROFILE '.engine-failure-lab\logs\reliability.jsonl'),
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$nowUtc = (Get-Date).ToUniversalTime()
if (!$OpsDir) { $OpsDir = $PSScriptRoot }
if (!$OpsDir) { throw 'OpsDir could not be resolved; pass -OpsDir explicitly' }
$stateRoot = Join-Path $StateDir 'state'
$logsRoot = Join-Path $StateDir 'logs'
$statePath = Join-Path $stateRoot 'watchdog.json'
$healthPath = Join-Path $stateRoot 'health.json'
$logPath = Join-Path $logsRoot 'watchdog.jsonl'
$deployStatePath = Join-Path $stateRoot 'deploy.json'

$libDeployPath = Join-Path $OpsDir 'lib-deploy.ps1'
if (Test-Path -LiteralPath $libDeployPath) { . $libDeployPath }
$libReliabilityPath = Join-Path $OpsDir 'lib-reliability.ps1'
if (Test-Path -LiteralPath $libReliabilityPath) { . $libReliabilityPath }

function Resolve-EngineRepoRoot {
    param([string]$Explicit)

    if ($Explicit) {
        if (Test-Path -LiteralPath (Join-Path $Explicit 'package.json')) { return (Resolve-Path -LiteralPath $Explicit).Path }
        throw "RepoRoot '$Explicit' does not contain package.json"
    }
    if ($env:ENGINE_LAB_REPO -and (Test-Path -LiteralPath (Join-Path $env:ENGINE_LAB_REPO 'package.json'))) {
        return (Resolve-Path -LiteralPath $env:ENGINE_LAB_REPO).Path
    }
    $primary = 'C:\Users\super\Desktop\enginedurability'
    if (Test-Path -LiteralPath (Join-Path $primary 'package.json')) { return (Resolve-Path -LiteralPath $primary).Path }
    $candidate = Split-Path -Parent $OpsDir
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'package.json'))) { return (Resolve-Path -LiteralPath $candidate).Path }
    return $null
}

function Write-WatchdogLog {
    param([hashtable]$Event)

    New-Item -ItemType Directory -Path $logsRoot -Force | Out-Null
    $Event['timestampUtc'] = (Get-Date).ToUniversalTime().ToString('o')
    $Event['host'] = $env:COMPUTERNAME
    Add-Content -LiteralPath $logPath -Value ($Event | ConvertTo-Json -Depth 6 -Compress) -Encoding UTF8
}

function New-DefaultState {
    return [ordered]@{
        schema                = 1
        updatedUtc            = $null
        consecutiveFailures   = 0
        quarantineUntilUtc    = $null
        lastHealthyUtc        = $null
        lastRecoveryUtc       = $null
        lastRecoveryOutcome   = $null
        recoveryHistory       = @()
    }
}

function Read-WatchdogState {
    if (!(Test-Path -LiteralPath $statePath)) { return New-DefaultState }
    try {
        $raw = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        $state = [ordered]@{
            schema              = 1
            updatedUtc          = $raw.updatedUtc
            consecutiveFailures = [int]$raw.consecutiveFailures
            quarantineUntilUtc  = $raw.quarantineUntilUtc
            lastHealthyUtc      = $raw.lastHealthyUtc
            lastRecoveryUtc     = $raw.lastRecoveryUtc
            lastRecoveryOutcome = $raw.lastRecoveryOutcome
            recoveryHistory     = @($raw.recoveryHistory)
        }
        return $state
    } catch {
        Write-WatchdogLog @{ event = 'state-read-error'; error = $_.Exception.Message }
        return New-DefaultState
    }
}

function Save-WatchdogState {
    param($State)

    New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
    $State.updatedUtc = (Get-Date).ToUniversalTime().ToString('o')
    $State.recoveryHistory = @($State.recoveryHistory | Select-Object -Last 50)
    $tmp = "$statePath.tmp"
    Set-Content -LiteralPath $tmp -Value ($State | ConvertTo-Json -Depth 6) -Encoding UTF8
    Move-Item -LiteralPath $tmp -Destination $statePath -Force
}

function Read-HealthState {
    if (!(Test-Path -LiteralPath $healthPath)) { return $null }
    try { return (Get-Content -LiteralPath $healthPath -Raw | ConvertFrom-Json) } catch { return $null }
}

function Invoke-HealthCheck {
    $script = Join-Path $OpsDir 'health-check.ps1'
    $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $script, '-StateDir', $StateDir)
    if ($RepoRoot) { $arguments += @('-RepoRoot', $RepoRoot) }
    & powershell.exe @arguments | Out-Null
    return $LASTEXITCODE
}

# ------------------------------------------------------- single-instance lock
New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
New-Item -ItemType Directory -Path $logsRoot -Force | Out-Null
$lockPath = Join-Path $StateDir 'watchdog.lock'
$lockStream = $null
try {
    $lockStream = [System.IO.File]::Open($lockPath, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
} catch {
    Write-WatchdogLog @{ event = 'skipped-locked'; reason = 'another watchdog instance holds the lock' }
    Write-Output 'watchdog skipped: another instance holds the lock'
    exit 0
}

try {
    # ------------------------------------------------------------- resolve
    $repoRootResolved = Resolve-EngineRepoRoot -Explicit $RepoRoot
    $startScript = if ($repoRootResolved) { Join-Path $repoRootResolved 'scripts\start-public.ps1' } else { $null }
    $state = Read-WatchdogState

    # ---------------------------------------------------- quarantine gate
    if ($state.quarantineUntilUtc) {
        $quarantineUntil = [datetime]::Parse($state.quarantineUntilUtc).ToUniversalTime()
        if ($quarantineUntil -gt (Get-Date).ToUniversalTime()) {
            Write-WatchdogLog @{ event = 'quarantined'; untilUtc = $state.quarantineUntilUtc }
            Write-Output "watchdog quarantined until $($state.quarantineUntilUtc); no recovery attempted"
            exit 2
        }
        $state.quarantineUntilUtc = $null
    }

    # --------------------------------------------------------- check health
    $checkStart = (Get-Date).ToUniversalTime()
    $healthExit = Invoke-HealthCheck
    $health = Read-HealthState
    $healthFresh = $false
    if ($health -and $health.timestampUtc) {
        try { $healthFresh = ([datetime]::Parse($health.timestampUtc).ToUniversalTime() -ge $checkStart.AddSeconds(-2)) } catch { $healthFresh = $false }
    }
    if (!$health -or !$healthFresh) {
        Write-WatchdogLog @{ event = 'health-check-failed'; exitCode = $healthExit; fresh = $healthFresh }
        Write-Output 'watchdog: health state unavailable or stale'
        exit 2
    }

    $originOk = [bool]$health.checks.localOrigin.ok
    $tunnelOk = [bool]$health.checks.tunnel.ok
    $healthy = ($originOk -and $tunnelOk)

    if ($healthy) {
        $wasFailing = $state.consecutiveFailures -gt 0
        $state.consecutiveFailures = 0
        $state.quarantineUntilUtc = $null
        $state.lastHealthyUtc = $health.timestampUtc
        Save-WatchdogState -State $state
        Write-WatchdogLog @{ event = 'healthy'; overall = $health.overall; recovered = $wasFailing }
        Write-Output "watchdog: healthy (overall=$($health.overall))"
        exit 0
    }

    # ------------------------------------------- non-recoverable conditions
    $listener = $health.checks.localOrigin.listener
    $foreignListener = ($listener -and !$originOk)
    if ($foreignListener) {
        $state.consecutiveFailures = [int]$state.consecutiveFailures + 1
        $state.quarantineUntilUtc = (Get-Date).ToUniversalTime().AddMinutes($QuarantineMinutes).ToString('o')
        Save-WatchdogState -State $state
        Write-WatchdogLog @{
            event = 'non-recoverable-foreign-listener'
            port  = $listener.port
            pid   = $listener.pid
            process = $listener.process
            error = $health.checks.localOrigin.error
        }
        Write-Output "watchdog: port $($listener.port) is occupied by a foreign listener (pid $($listener.pid)); quarantined, process not touched"
        exit 2
    }

    # ---------------------------------------------- deploy-induced outage rule
    # A deploy that leaves the origin down must be recovered now, not in the
    # next 5-minute cycle. The outage is attributed to the deploy, it does not
    # count towards the consecutive-failure breaker (a deploy is not a failing
    # host) and it is written to the reliability log.
    $deployState = $null
    if (Test-Path -LiteralPath $deployStatePath) {
        try { $deployState = Read-DeployState -StatePath $deployStatePath } catch { $deployState = $null }
    }
    $deployRecent = $false
    $deployCommit = $null
    if ($deployState -and $deployState.deployedAtUtc) {
        try {
            $deployedAt = [datetime]::Parse($deployState.deployedAtUtc).ToUniversalTime()
            $deployRecent = ($deployedAt -gt (Get-Date).ToUniversalTime().AddMinutes(-$DeployRecoveryWindowMinutes))
            $deployCommit = $deployState.deployedCommit
        } catch {
            $deployRecent = $false
        }
    }
    $deployInduced = (!$originOk -and $deployRecent)
    if ($deployInduced) {
        Write-WatchdogLog @{
            event = 'deploy-induced-outage'
            deployedCommit = $deployCommit
            deployedAtUtc = if ($deployState) { $deployState.deployedAtUtc } else { $null }
            windowMinutes = $DeployRecoveryWindowMinutes
            error = $health.checks.localOrigin.error
        }
        Write-Output "watchdog: the origin is down right after a deploy ($deployCommit); recovering it now instead of waiting for the next cycle"
    }

    # ------------------------------------------------------- circuit breaker
    if (!$deployInduced) {
        $state.consecutiveFailures = [int]$state.consecutiveFailures + 1
    }
    $recentRecoveries = @($state.recoveryHistory | Where-Object {
            $_.attemptedUtc -and (([datetime]::Parse($_.attemptedUtc).ToUniversalTime()) -gt (Get-Date).ToUniversalTime().AddHours(-1))
        })
    $trip = $false
    $tripReason = $null
    if ($state.consecutiveFailures -ge $FailureThreshold) {
        $trip = $true
        $tripReason = "consecutiveFailures=$($state.consecutiveFailures) >= $FailureThreshold"
    } elseif ($recentRecoveries.Count -ge $MaxRecoveriesPerHour) {
        $trip = $true
        $tripReason = "recoveriesLastHour=$($recentRecoveries.Count) >= $MaxRecoveriesPerHour"
    }
    if ($trip) {
        $state.quarantineUntilUtc = (Get-Date).ToUniversalTime().AddMinutes($QuarantineMinutes).ToString('o')
        Save-WatchdogState -State $state
        Write-WatchdogLog @{ event = 'quarantine-tripped'; reason = $tripReason; untilUtc = $state.quarantineUntilUtc }
        Write-Output "watchdog: circuit breaker tripped ($tripReason); quarantined until $($state.quarantineUntilUtc)"
        exit 2
    }

    # ----------------------------------------------------------- recover
    if (!$startScript -or !(Test-Path -LiteralPath $startScript)) {
        Save-WatchdogState -State $state
        Write-WatchdogLog @{ event = 'recovery-skipped'; reason = 'scripts/start-public.ps1 not found'; repoRoot = $repoRootResolved }
        Write-Output 'watchdog: start-public.ps1 not found; cannot recover'
        exit 2
    }
    if ($DryRun) {
        Save-WatchdogState -State $state
        Write-WatchdogLog @{ event = 'recovery-dry-run'; reason = 'origin or tunnel down'; repoRoot = $repoRootResolved }
        Write-Output 'watchdog: dry run, recovery not executed'
        exit 2
    }

    $stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
    $outLog = Join-Path $logsRoot "recovery-$stamp.out.log"
    $errLog = Join-Path $logsRoot "recovery-$stamp.err.log"
    $attempt = [ordered]@{
        attemptedUtc = (Get-Date).ToUniversalTime().ToString('o')
        reason       = if ($deployInduced) { 'deploy-origin-down' } elseif ($originOk) { 'tunnel-down' } elseif (!$tunnelOk) { 'origin-and-tunnel-down' } else { 'origin-down' }
        deployInduced = [bool]$deployInduced
        deployedCommit = $deployCommit
        dryRun       = $false
    }

    Write-WatchdogLog @{ event = 'recovery-started'; reason = $attempt.reason; repoRoot = $repoRootResolved }
    # The recovery is started through a tiny wrapper in its own console: the
    # server it starts lives for hours, and an inherited standard handle would
    # keep the caller's output pipe open forever. The wrapper keeps the logs.
    $wrapper = Join-Path $logsRoot "recovery-$stamp.ps1"
    $wrapperBody = @"
`$ErrorActionPreference = 'Continue'
try {
    & '$startScript' 1> '$outLog' 2> '$errLog'
    exit 0
} catch {
    exit 1
}
"@
    Set-Content -LiteralPath $wrapper -Value $wrapperBody -Encoding UTF8
    $proc = Start-Process -FilePath 'powershell.exe' `
        -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', "`"$wrapper`"") `
        -WorkingDirectory $repoRootResolved -WindowStyle Hidden -PassThru

    $proc | Wait-Process -Timeout $RecoveryTimeoutSec -ErrorAction SilentlyContinue
    if (!$proc.HasExited) {
        $attempt.outcome = 'timeout'
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
    } else {
        $attempt.exitCode = $proc.ExitCode
        $attempt.outcome = if ($proc.ExitCode -eq 0) { 'started' } else { "failed-exit-$($proc.ExitCode)" }
    }
    $state.lastRecoveryUtc = $attempt.attemptedUtc
    $state.lastRecoveryOutcome = $attempt.outcome
    $state.recoveryHistory = @($state.recoveryHistory) + @($attempt)

    # --------------------------------------------------- verify after recovery
    Start-Sleep -Seconds 2
    $null = Invoke-HealthCheck
    $after = Read-HealthState
    $afterHealthy = ($after -and $after.checks.localOrigin.ok -and $after.checks.tunnel.ok)
    $attempt.verifiedHealthy = [bool]$afterHealthy
    if ($afterHealthy) {
        $state.consecutiveFailures = 0
        $state.quarantineUntilUtc = $null
        $state.lastHealthyUtc = $after.timestampUtc
    }

    Save-WatchdogState -State $state
    Write-WatchdogLog @{
        event          = 'recovery-finished'
        outcome        = $attempt.outcome
        verifiedHealthy = [bool]$afterHealthy
        originOk       = [bool]($after -and $after.checks.localOrigin.ok)
        tunnelOk       = [bool]($after -and $after.checks.tunnel.ok)
        outLog         = $outLog
        errLog         = $errLog
    }

    if ($afterHealthy) {
        Write-Output "watchdog: recovered ($($attempt.reason))"
        if ($deployInduced) {
            # The deploy left the origin down. Prove that the deployed release
            # is live again and record the recovery in the reliability log.
            $deployedLive = $null
            if ($deployState -and $deployState.releasePath -and (Test-Path -LiteralPath $deployState.releasePath)) {
                $marker = Get-ReleaseMarker -Path $deployState.releasePath
                $served = Test-ServedRelease -Url 'http://127.0.0.1:4173/' -LocalPort 4173 -ExpectedTitle '<title>ENGINE FAILURE LAB</title>' -Marker $marker
                $deployedLive = [bool]$served.ok
            }
            Write-ReliabilityEntry -LogPath $ReliabilityLogPath -Source 'ops/watchdog.ps1' `
                -Incident 'deploy-origin-died' `
                -Cause "The deploy of $deployCommit left the local origin on port 4173 down; the public URL answered 502 until the origin was back." `
                -RecoveryAction "The watchdog detected the deploy-induced outage and restarted the origin through scripts\start-public.ps1 in the same cycle, instead of waiting for the next 5-minute cycle." `
                -Verification "origin HTTP $($after.checks.localOrigin.http.statusCode), tunnel ok=$($after.checks.tunnel.ok), outcome $($attempt.outcome), deployed release live again: $deployedLive." `
                -Extra @{ deployedCommit = $deployCommit; reason = $attempt.reason; deployedReleaseLive = $deployedLive }
        }
        exit 0
    }
    Write-Output "watchdog: recovery $($attempt.outcome) but stack still unhealthy"
    exit 2
} finally {
    if ($lockStream) {
        $lockStream.Dispose()
        $lockStream = $null
    }
}
