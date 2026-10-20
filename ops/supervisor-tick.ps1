<#
.SYNOPSIS
    Supervisor tick driver for ENGINE FAILURE LAB (Windows Task Scheduler).
    Replaces the stalled native AO automation with a reliable local tick.

.DESCRIPTION
    Single-instance tick that:
    - Acquires exclusive lock (stale takeover after 10 min; dead-owner fast path)
    - Runs health check (deterministic, no AI)
    - If healthy + dispatchEnabled=false: no-op checkpoint, exit 0, NO AI session
    - If degraded or dispatchEnabled=true or -ForceAiTick: spawns one AI tick session,
      waits for completion (max 12 min), terminates it, reclaims workspace
    - Never overlaps with another live supervisor-tick session
    - Writes state\supervisor-tick.json and logs\supervisor-tick.jsonl

.NOTES
    Requires AO CLI on PATH. Never kills team sessions.
#>
[CmdletBinding()]
param(
    [switch]$ForceAiTick,
    [string]$StateDir = "C:\Users\super\.engine-failure-lab",
    [string]$ProjectId = "enginedurability",
    [string]$RunbookPath = "C:\Users\super\.ao\data\artifacts\enginedurability-1\supervisor-task.md",
    [string]$LockPath = "C:\Users\super\.engine-failure-lab\state\supervisor-tick.lock",
    [string]$StateFile = "C:\Users\super\.engine-failure-lab\state\supervisor-tick.json",
    [string]$LogPath = "C:\Users\super\.engine-failure-lab\logs\supervisor-tick.jsonl",
    [string]$ReliabilityLogPath = "C:\Users\super\.engine-failure-lab\logs\reliability.jsonl",
    [int]$MaxWaitSeconds = 720,  # 12 minutes
    [int]$StaleLockMinutes = 10,
    [string]$RepoRoot  # accepted for compatibility with install-tasks.ps1, not used
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'
$DebugPreference = 'SilentlyContinue'

# Terminal session statuses. The driver ends a run on one of them, so a lock
# whose owning session sits in one of these states belongs to a finished run.
$terminalStatuses = @('idle', 'terminated', 'completed', 'failed', 'error', 'crashed')

# The reliability log has one shared writer, so the tick, the deploy and the
# watchdog all produce the same line format.
$reliabilityLibPath = Join-Path $PSScriptRoot 'lib-reliability.ps1'
$script:hasReliabilityLib = (Test-Path -LiteralPath $reliabilityLibPath)
if ($script:hasReliabilityLib) { . $reliabilityLibPath }

function Write-Log {
    param([string]$Level, [string]$Message, [hashtable]$Extra = @{})
    $entry = [ordered]@{
        timestampUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        level        = $Level
        message      = $Message
        project      = $ProjectId
        script       = $MyInvocation.MyCommand.Path
    }
    if ($Extra.Count -gt 0) { $entry.extra = $Extra }
    $json = $entry | ConvertTo-Json -Depth 5 -Compress
    Add-Content -LiteralPath $LogPath -Value $json -Encoding UTF8
    Write-Host "[$Level] $Message"
}

function Write-State {
    param([hashtable]$State)
    $State.timestampUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    $json = $State | ConvertTo-Json -Depth 5
    $tmp = "$StateFile.tmp"
    $bak = "$StateFile.bak"
    $stateDir = Split-Path -Parent $StateFile
    if ($stateDir -and !(Test-Path -LiteralPath $stateDir)) {
        New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
    }
    Set-Content -LiteralPath $tmp -Value $json -Encoding UTF8

    # Verify temp file is valid JSON before replacing
    try {
        $tmpContent = Get-Content -LiteralPath $tmp -Raw
        $null = $tmpContent | ConvertFrom-Json -ErrorAction Stop
    } catch {
        Write-Log "error" "Temp state file failed JSON validation, aborting replace" @{ error = $_.Exception.Message }
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
        throw "Temp state JSON invalid"
    }

    # Robust replace with retry/backoff
    $maxAttempts = 5
    $baseDelayMs = 100
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        try {
            # Use [System.IO.File]::Replace with a real backup path (null throws on this host)
            if ([System.IO.File]::Exists($StateFile)) {
                [System.IO.File]::Replace($tmp, $StateFile, $bak)
                if (Test-Path -LiteralPath $bak) { Remove-Item -LiteralPath $bak -Force -ErrorAction SilentlyContinue }
            } else {
                Move-Item -LiteralPath $tmp -Destination $StateFile -Force -ErrorAction Stop
            }
            return  # Success
        } catch {
            $isIOError = $_.Exception -is [System.IO.IOException]
            $isLastAttempt = ($attempt -eq $maxAttempts)
            if ($isIOError -and -not $isLastAttempt) {
                $delay = $baseDelayMs * [math]::Pow(2, $attempt - 1)  # exponential backoff: 100, 200, 400, 800, 1600 ms
                Write-Log "warning" "State file replace failed, retrying" @{ attempt = $attempt; maxAttempts = $maxAttempts; delayMs = $delay; error = $_.Exception.Message }
                Start-Sleep -Milliseconds $delay
            } else {
                if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
                throw
            }
        }
    }
}

function Write-Reliability {
    <#
        Appends one recovered-failure record to the durable reliability log.
        The daily report reads this log and renders the entries as
        "recovered failures" (incident / cause / recovery action / verification).
    #>
    param(
        [string]$Incident,
        [string]$Cause,
        [string]$RecoveryAction,
        [string]$Verification,
        [hashtable]$Extra = @{}
    )

    if ($script:hasReliabilityLib) {
        Write-ReliabilityEntry -LogPath $ReliabilityLogPath -Project $ProjectId -Source $MyInvocation.ScriptName `
            -Incident $Incident -Cause $Cause -RecoveryAction $RecoveryAction -Verification $Verification -Extra $Extra
        return
    }

    # Fallback for a runtime copy without the shared helper: same line format.
    $entry = [ordered]@{
        timestampUtc   = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        project        = $ProjectId
        source         = $MyInvocation.ScriptName
        incident       = $Incident
        cause          = $Cause
        recoveryAction = $RecoveryAction
        verification   = $Verification
        severity       = 'recovered'
    }
    if ($Extra.Count -gt 0) { $entry.extra = $Extra }
    try {
        $dir = Split-Path -Parent $ReliabilityLogPath
        if ($dir -and !(Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        Add-Content -LiteralPath $ReliabilityLogPath -Value ($entry | ConvertTo-Json -Depth 5 -Compress) -Encoding UTF8
    } catch {
        Write-Host "[warning] Could not write the reliability log: $($_.Exception.Message)"
    }
}

function Get-OwnerSessionState {
    <#
        Returns the state of the AO session that owns the lock:
        'absent' | 'terminated' | <session status> | 'unknown'.
        'unknown' means the state could not be read and must not be trusted.
    #>
    param([string]$SessionId)

    if (-not $SessionId) { return 'absent' }
    $exe = $script:aoExePath
    if (-not $exe) { return 'unknown' }
    $previousPreference = $ErrorActionPreference
    try {
        # ao.exe writes "Unknown session" on stderr; with Stop that would be a
        # terminating error, so the call is made with Continue and the exit code
        # decides whether the session exists.
        $ErrorActionPreference = 'Continue'
        $raw = (& $exe session get $SessionId --json 2>$null | Out-String)
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousPreference
    }
    try {
        if ($exitCode -ne 0) { return 'absent' }
        $parsed = $raw | ConvertFrom-Json
        $sess = $parsed.session
        if (-not $sess) { return 'absent' }
        if ($sess.isTerminated) { return 'terminated' }
        $status = "$($sess.status)"
        if (-not $status) { return 'unknown' }
        return $status
    } catch {
        return 'unknown'
    }
}

function Test-Lock {
    <#
        Returns $true when another run legitimately holds the lock.

        Two takeover paths exist:
        1. Dead-owner fast path: the lock names a process that is no longer
           alive and the owning AO session is gone (absent/terminated/terminal).
           The lock is then taken over immediately, whatever its age. A lock
           younger than 2 minutes is never taken over this way, so a recycled
           pid cannot be mistaken for the real owner.
        2. Stale window: no heartbeat for $StaleLockMinutes minutes.
    #>
    if (!(Test-Path -LiteralPath $LockPath)) { return $false }

    $lock = $null
    try { $lock = Get-Content -LiteralPath $LockPath -Raw | ConvertFrom-Json -ErrorAction Stop } catch { $lock = $null }
    if (!$lock -or !$lock.startedUtc) {
        if ($lock) { Write-Log "warning" "Lock file has no startedUtc, treating it as no lock" @{ lockPath = $LockPath } }
        return $false
    }

    $started = [DateTime]::Parse($lock.startedUtc).ToUniversalTime()
    $age = (Get-Date).ToUniversalTime() - $started
    $acquired = $started
    if ($lock.acquiredUtc) {
        try { $acquired = [DateTime]::Parse($lock.acquiredUtc).ToUniversalTime() } catch { $acquired = $started }
    }
    $acquiredAge = (Get-Date).ToUniversalTime() - $acquired

    # ---- fast path: the owner process is gone ------------------------------
    if ($lock.pid) {
        $ownerProc = Get-Process -Id ([int]$lock.pid) -ErrorAction SilentlyContinue
        if (-not $ownerProc) {
            $ownerState = Get-OwnerSessionState -SessionId $lock.sessionId
            $ownerGone = ($ownerState -eq 'absent' -or $ownerState -eq 'terminated' -or $terminalStatuses -contains $ownerState)
            if ($ownerGone -and $age.TotalSeconds -ge 120) {
                Write-Log "warning" "Stale lock found (owner process dead), taking over" @{
                    lockPid           = $lock.pid
                    lockAgeMinutes    = [math]::Round($age.TotalMinutes, 1)
                    acquiredAgeMinutes = [math]::Round($acquiredAge.TotalMinutes, 1)
                    ownerSessionId    = $lock.sessionId
                    ownerSessionState = $ownerState
                    lockPath          = $LockPath
                }
                Write-Reliability -Incident 'supervisor-tick-lock-orphaned' `
                    -Cause "The tick driver process (pid $($lock.pid)) that owned state\supervisor-tick.lock is gone and its AO session '$($lock.sessionId)' is $ownerState, so the lock was never released." `
                    -RecoveryAction "Took the lock over immediately through the dead-owner fast path instead of waiting for the $StaleLockMinutes-minute stale window, and continued the scheduled cycle." `
                    -Verification "Owner pid $($lock.pid) is not alive, owner session state is $ownerState, lock age $([math]::Round($age.TotalMinutes, 1)) min (older than the 2-minute dead-pid guard)." `
                    -Extra @{ lockPath = $LockPath; staleThresholdMinutes = $StaleLockMinutes }
                return $false
            }
            if (-not $ownerGone) {
                Write-Log "info" "Lock owner process is dead but the owning AO session is still live, not taking over yet" @{
                    lockPid = $lock.pid; ownerSessionId = $lock.sessionId; ownerSessionState = $ownerState
                    lockAgeMinutes = [math]::Round($age.TotalMinutes, 1)
                }
            } else {
                Write-Log "info" "Lock owner process is dead but the lock is too young to trust the dead-pid signal yet" @{
                    lockPid = $lock.pid; lockAgeSeconds = [math]::Round($age.TotalSeconds, 0)
                }
            }
        }
    }

    # ---- heartbeat-aware freshness ----------------------------------------
    $freshRef = $started
    if ($lock.lastHeartbeatUtc) {
        try { $freshRef = [DateTime]::Parse($lock.lastHeartbeatUtc).ToUniversalTime() } catch { $freshRef = $started }
    }
    $freshAge = (Get-Date).ToUniversalTime() - $freshRef
    if ($freshAge.TotalMinutes -lt $StaleLockMinutes) {
        return $true  # lock held and fresh
    }
    Write-Log "warning" "Stale lock found, taking over" @{
        lockAgeMinutes = [math]::Round($acquiredAge.TotalMinutes, 1)
        sinceHeartbeatMinutes = [math]::Round($freshAge.TotalMinutes, 1)
        staleThreshold = $StaleLockMinutes
        lockPid = $lock.pid
    }
    return $false
}

function Acquire-Lock {
    $now = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    $lockObj = [ordered]@{
        startedUtc      = $now
        acquiredUtc     = $now
        lastHeartbeatUtc = $now
        pid             = $PID
        sessionId       = $null  # will be set if AI spawned
    }
    $json = $lockObj | ConvertTo-Json -Depth 5
    Set-Content -LiteralPath $LockPath -Value $json -Encoding UTF8
}

function Update-LockSessionId {
    param([string]$SessionId)
    if (Test-Path -LiteralPath $LockPath) {
        $lockObj = Get-Content -LiteralPath $LockPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
        if ($lockObj) {
            $lockObj.sessionId = $SessionId
            Set-Content -LiteralPath $LockPath -Value ($lockObj | ConvertTo-Json -Depth 5) -Encoding UTF8
        }
    }
}

function Update-LockHeartbeat {
    <#
        Refreshes the lock timestamps while a long cycle runs, so another run
        never mistakes a healthy long-running tick for a stale lock.
        The lock is only touched while this process still owns it.
    #>
    if (!(Test-Path -LiteralPath $LockPath)) { return }
    $lockObj = Get-Content -LiteralPath $LockPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    if (-not $lockObj) { return }
    if ($lockObj.pid -and ([int]$lockObj.pid -ne $PID)) {
        Write-Log "warning" "Lock ownership changed, stopping heartbeat" @{ lockPid = $lockObj.pid; currentPid = $PID }
        return
    }
    $now = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    $lockObj.startedUtc = $now
    $lockObj.lastHeartbeatUtc = $now
    Set-Content -LiteralPath $LockPath -Value ($lockObj | ConvertTo-Json -Depth 5) -Encoding UTF8
}

function Release-LockIfOwnedBy {
    <#
        Removes the lock when it still names the given tick session. Used right
        before the driver kills its own tick session: that kill tears down this
        driver's process tree, so the finally block may never run and the lock
        would otherwise stay behind.
    #>
    param([string]$SessionId)

    if (-not $SessionId) { return $false }
    if (!(Test-Path -LiteralPath $LockPath)) { return $false }
    $lockObj = Get-Content -LiteralPath $LockPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    if (-not $lockObj) { return $false }
    if ($lockObj.sessionId -ne $SessionId) { return $false }
    Remove-Item -LiteralPath $LockPath -Force -ErrorAction SilentlyContinue
    Write-Log "info" "Released the tick lock before terminating the tick session" @{ sessionId = $SessionId; lockPath = $LockPath }
    return $true
}

function Release-Lock {
    if (Test-Path -LiteralPath $LockPath) {
        Remove-Item -LiteralPath $LockPath -Force -ErrorAction SilentlyContinue
    }
}

function Get-AoExePath {
    $aoExe = (Get-Command ao.exe -ErrorAction SilentlyContinue)
    if ($aoExe) { return $aoExe.Source }
    $candidates = @(
        "C:\Users\super\AppData\Local\Programs\agent-orchestrator\resources\daemon\ao.exe",
        "C:\Program Files\agent-orchestrator\resources\daemon\ao.exe",
        "C:\Program Files (x86)\agent-orchestrator\resources\daemon\ao.exe"
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) { return $c }
    }
    return $null
}

# Ensure log directory
$logDir = Split-Path -Parent $LogPath
if (!(Test-Path -LiteralPath $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

$runId = "sup-$(Get-Date -Format 'yyyyMMddTHHmmssZ')"
Write-Log "info" "Supervisor tick started" @{ runId = $runId; forceAiTick = $ForceAiTick }

$aoExe = Get-AoExePath
$script:aoExePath = $aoExe
if (-not $aoExe) {
    Write-Log "error" "ao.exe not found"
    Write-State @{
        lastRunUtc     = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        runId          = $runId
        sessionId      = $null
        durationSec    = 0
        outcome        = "ao-missing"
        dispatchEnabled = $false
        healthOverall  = "unknown"
        aiSpawned      = $false
    }
    exit 1
}

# Check for existing live supervisor-tick session
$liveTick = $null
try {
    $sessionsJson = & $aoExe session ls --all --project $ProjectId --json 2>&1 | ConvertFrom-Json
    $sessions = $sessionsJson.data
    $liveTick = $sessions | Where-Object { $_.branch -like 'codex/supervisor-tick-*' -and $_.status -eq 'working' }
} catch {
    Write-Log "warning" "Failed to list sessions" @{ error = $_.Exception.Message }
}

if ($liveTick) {
    Write-Log "info" "Another supervisor-tick session already working, skipping" @{ sessionId = $liveTick.id; branch = $liveTick.branch }
    Write-State @{
        lastRunUtc      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        runId           = $runId
        sessionId       = $liveTick.id
        durationSec     = 0
        outcome         = "skipped-busy"
        dispatchEnabled = $false
        healthOverall   = "unknown"
        aiSpawned       = $false
    }
    exit 0
}

# Single-instance lock
if (Test-Lock) {
    Write-Log "info" "Lock held by another run, skipping" @{ lockPath = $LockPath }
    Write-State @{
        lastRunUtc      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        runId           = $runId
        sessionId       = $null
        durationSec     = 0
        outcome         = "skipped-locked"
        dispatchEnabled = $false
        healthOverall   = "unknown"
        aiSpawned       = $false
    }
    exit 0
}

Acquire-Lock

try {
    # Run health check directly (deterministic, no AI session)
    $healthScript = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "health-check.ps1"
    Write-Log "info" "Running health check" @{ script = $healthScript }
    $healthOutput = powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $healthScript -StateDir $StateDir -RepoRoot "C:\Users\super\Desktop\enginedurability" 2>&1
    $healthExit = $LASTEXITCODE

    $healthPath = Join-Path $StateDir "state\health.json"
    $health = @{ overall = "unknown" }
    if (Test-Path -LiteralPath $healthPath) {
        $health = Get-Content -LiteralPath $healthPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    }
    $healthOverall = if ($health.overall) { $health.overall } else { "unknown" }

    # The health check can take a while; keep the lock alive meanwhile.
    Update-LockHeartbeat

    # Read supervisor gate
    $supervisorPath = Join-Path $StateDir "state\supervisor.json"
    $dispatchEnabled = $false
    if (Test-Path -LiteralPath $supervisorPath) {
        $sup = Get-Content -LiteralPath $supervisorPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
        $dispatchEnabled = [bool]$sup.dispatchEnabled
    }

    Write-Log "info" "Gate check" @{ healthOverall = $healthOverall; dispatchEnabled = $dispatchEnabled; forceAiTick = $ForceAiTick }

    # Decide whether to spawn AI
    $shouldSpawnAi = $ForceAiTick -or ($healthOverall -ne "ok") -or $dispatchEnabled

    if (-not $shouldSpawnAi) {
        # Idle path: no AI, just checkpoint
        Write-Log "info" "Idle path: healthy + dispatchEnabled=false, no AI tick"
        Write-State @{
            lastRunUtc      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
            runId           = $runId
            sessionId       = $null
            durationSec     = 0
            outcome         = "idle-noop"
            dispatchEnabled = $dispatchEnabled
            healthOverall   = $healthOverall
            aiSpawned       = $false
        }
        exit 0
    }

    # Force AI tick path
    Write-Log "info" "Spawning AI supervisor tick" @{ reason = if ($ForceAiTick) { "ForceAiTick" } elseif ($healthOverall -ne "ok") { "Health degraded: $healthOverall" } else { "dispatchEnabled=true" } }

    $branchName = "codex/supervisor-tick-$(Get-Date -Format 'yyyyMMddTHHmmss')"
    $prompt = @"
This is a monitoring/reconciliation tick for project $ProjectId.
Runbook: $RunbookPath
Dispatch gate is read from $StateDir\state\supervisor.json (dispatchEnabled=$dispatchEnabled).
Per runbook sections 1.9 and 5b: pushing feature branches and opening PRs IS allowed; merging is allowed ONLY under the 5b merge gate (green hosted CI for that head, W5 green independent gate for the same SHA, approved backlog scope, no dependency/deployment/secret changes); never force-push, never edit main directly.
Collect facts, update state, write checkpoint.
"@

    $spawnArgs = @("spawn", "--project", $ProjectId, "--kind", "worker", "--harness", "opencode-v2", "--model", "opencode/minimax-m3.1-flash-free", "--name", "Autonomy Supervisor Tick", "--branch", $branchName, "--prompt", $prompt)
    Write-Log "info" "Spawning tick session" @{ args = $spawnArgs }
    $spawnOutput = & $aoExe @spawnArgs 2>&1
    $spawnExit = $LASTEXITCODE

    $sessionId = $null
    # Output format: "spawned session enginedurability-25 \"Test Spawn\" (idle) [prompt 11 B, system 18015 B]"
    if ($spawnOutput -match 'spawned session\s+([a-zA-Z0-9-]+)') {
        $sessionId = $matches[1]
    } elseif ($spawnOutput -match 'sessionId["\s:]+([a-zA-Z0-9-]+)') {
        $sessionId = $matches[1]
    } elseif ($spawnOutput -match 'Created session\s+([a-zA-Z0-9-]+)') {
        $sessionId = $matches[1]
    }

    if (-not $sessionId) {
        Write-Log "error" "Failed to extract session ID from spawn output" @{ output = $spawnOutput; exitCode = $spawnExit }
        Write-State @{
            lastRunUtc      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
            runId           = $runId
            sessionId       = $null
            durationSec     = 0
            outcome         = "spawn-failed"
            dispatchEnabled = $dispatchEnabled
            healthOverall   = $healthOverall
            aiSpawned       = $false
        }
        exit 1
    }

    Write-Log "info" "AI tick session spawned" @{ sessionId = $sessionId; branch = $branchName }
    Update-LockSessionId $sessionId

    # Poll for completion with grace period and proper terminal status handling
    $startTime = Get-Date
    $completed = $false
    $gracePeriodSec = 120  # startup grace period
    $lastKnownStatus = "working"  # assume working after spawn

    while (((Get-Date) - $startTime).TotalSeconds -lt $MaxWaitSeconds) {
        Start-Sleep -Seconds 15
        Update-LockHeartbeat
        $sessionInfo = $null
        try {
            $sessionJson = & $aoExe session get $sessionId --json 2>&1 | ConvertFrom-Json
            $sessionInfo = $sessionJson
        } catch { }

        # ao session get returns { session: { status: "working|idle|...", ... } }
        # Status is at .session.status, not root .status
        $status = $null
        if ($sessionInfo -and $sessionInfo.session) {
            $status = $sessionInfo.session.status
        }
        $status = if ($status) { $status } else { "unknown" }
        $elapsedSec = [math]::Round(((Get-Date) - $startTime).TotalSeconds)

        # During grace period: treat unknown/empty as "still starting up", keep polling
        $inGracePeriod = $elapsedSec -lt $gracePeriodSec

        if ($status -eq 'working') {
            $lastKnownStatus = 'working'
            Write-Log "info" "Polling tick session" @{ sessionId = $sessionId; status = $status; elapsedSec = $elapsedSec; inGracePeriod = $inGracePeriod }
        }
        elseif ($terminalStatuses -contains $status) {
            $lastKnownStatus = $status
            Write-Log "info" "Tick session reached terminal status" @{ sessionId = $sessionId; status = $status; elapsedSec = $elapsedSec }
            $completed = $true
            break
        }
        elseif ($status -eq 'unknown' -or $status -eq '') {
            # Unknown status: if we're in grace period OR last known was working, keep polling
            if ($inGracePeriod -or $lastKnownStatus -eq 'working') {
                Write-Log "info" "Polling tick session (status unknown, continuing)" @{ sessionId = $sessionId; elapsedSec = $elapsedSec; inGracePeriod = $inGracePeriod; lastKnownStatus = $lastKnownStatus }
            }
            else {
                # Past grace period and no working status seen - do NOT terminate
                # Safety rule: never terminate a tick session whose status could not be read.
                # Log and leave the session running; it will be reclaimed later by EngineLab-SessionCleanup.
                Write-Log "warning" "Tick session status unknown past grace period, leaving session running (unknown-after-grace)" @{ sessionId = $sessionId; elapsedSec = $elapsedSec; lastKnownStatus = $lastKnownStatus }
                $completed = $true
                break
            }
        }
        else {
            # Any other status - log and continue
            Write-Log "info" "Polling tick session (other status)" @{ sessionId = $sessionId; status = $status; elapsedSec = $elapsedSec }
        }
    }

    if (-not $completed) {
        Write-Log "warning" "Tick session timed out after full wait, forcing termination" @{ sessionId = $sessionId; maxWaitSec = $MaxWaitSeconds; lastKnownStatus = $lastKnownStatus }
    }

    # Terminate the tick session. The lock is released first: the kill tears
    # down this driver's process tree, so the finally block may never run.
    Release-LockIfOwnedBy -SessionId $sessionId
    Write-Log "info" "Terminating tick session" @{ sessionId = $sessionId }
    & $aoExe session kill $sessionId 2>&1 | Out-Null

    # Reclaim workspace
    Write-Log "info" "Reclaiming tick session workspace" @{ sessionId = $sessionId }
    & $aoExe session cleanup -p $ProjectId -y 2>&1 | Out-Null

    $durationSec = [math]::Round(((Get-Date) - $startTime).TotalSeconds)
    Write-Log "info" "AI tick completed" @{ sessionId = $sessionId; durationSec = $durationSec; outcome = "ai-tick-done" }

    Write-State @{
        lastRunUtc      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        runId           = $runId
        sessionId       = $sessionId
        durationSec     = $durationSec
        outcome         = "ai-tick-done"
        dispatchEnabled = $dispatchEnabled
        healthOverall   = $healthOverall
        aiSpawned       = $true
    }
    exit 0
}
catch {
    Write-Log "error" "Exception in supervisor tick" @{ error = $_.Exception.Message; stackTrace = $_.ScriptStackTrace }
    Write-State @{
        lastRunUtc      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        runId           = $runId
        sessionId       = $null
        durationSec     = 0
        outcome         = "error"
        dispatchEnabled = $false
        healthOverall   = "unknown"
        aiSpawned       = $false
    }
    exit 1
}
finally {
    Release-Lock
}