<#
.SYNOPSIS
    Deterministic Codex CTO escalation gate for ENGINE FAILURE LAB.
    Enforces the CTO budget (4 per rolling 24h = 3 strategy + 1 emergency) and
    concurrency (max 1). Only allowed path to spawn a Codex session.

.DESCRIPTION
    Implements the escalation gate per supervisor runbook:
    1. Exclusive lock (stale takeover after 25 min)
    2. Budget gate: count invocations in the rolling window from the preserved
       history in state\supervisor.json -> codex.lastInvocations[]
       - total  <= 4
       - strategy <= 3
       - emergency <= 1
    3. Concurrency gate: check for active Codex sessions via AO CLI
    4. Spawn Codex session (only when gates pass and not -DryRun)
    5. Wait for completion (max 20 min), collect artifact, terminate session, reclaim workspace
    6. Record the invocation in state\supervisor.json atomically (the history is
       appended to, never rewritten), append to logs\codex-escalations.jsonl

    The Codex session is the CTO / Strategic Technical Architect: an on-demand
    expert, not a permanent worker.

.NOTES
    Requires AO CLI on PATH. Never enables API billing. Uses existing Codex CLI config.
    The invocation history is durable: it survives restarts and script upgrades.
#>
[CmdletBinding()]
param(
    [string]$TaskId,
    [string]$Reason,
    [string]$Context,
    [ValidateSet('strategy', 'emergency')]
    [string]$Mode = 'strategy',
    [int]$BudgetHours = 24,
    [string]$StateDir = "C:\Users\super\.engine-failure-lab",
    [string]$RepoRoot = "C:\Users\super\Desktop\enginedurability",
    [switch]$DryRun,
    [switch]$StatusOnly,
    [int]$MaxInvocations = 4,
    [int]$MaxStrategyInvocations = 3,
    [int]$MaxEmergencyInvocations = 1,
    [int]$MaxConcurrent = 1,
    [string]$LockPath = "C:\Users\super\.engine-failure-lab\state\codex-escalate.lock",
    [string]$SupervisorStateFile = "C:\Users\super\.engine-failure-lab\state\supervisor.json",
    [string]$LogPath = "C:\Users\super\.engine-failure-lab\logs\codex-escalations.jsonl",
    [string]$ResultFile = "C:\Users\super\.engine-failure-lab\state\codex-last-result.md",
    [string]$StateFile = "C:\Users\super\.engine-failure-lab\state\codex-escalate.json",
    [int]$MaxWaitSeconds = 1200,  # 20 minutes
    [int]$StaleLockMinutes = 25
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'
$DebugPreference = 'SilentlyContinue'

function Write-Log {
    param([string]$Level, [string]$Message, [hashtable]$Extra = @{})
    $entry = [ordered]@{
        timestampUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        level        = $Level
        message      = $Message
        project      = "enginedurability"
        script       = $MyInvocation.MyCommand.Path
    }
    if ($Extra.Count -gt 0) { $entry.extra = $Extra }
    $json = $entry | ConvertTo-Json -Depth 5 -Compress
    Add-Content -LiteralPath $LogPath -Value $json -Encoding UTF8
    Write-Host "[$Level] $Message"
}

function Write-JsonFile {
    <#
        Atomic replace of a JSON file: temp file, validation, then
        [IO.File]::Replace with a real backup path. Never truncates the target
        before the new content is known to be valid.
    #>
    param([object]$State, [string]$Path)

    $json = $State | ConvertTo-Json -Depth 10
    $tmp = "$Path.tmp"
    $bak = "$Path.bak"
    Set-Content -LiteralPath $tmp -Value $json -Encoding UTF8
    try {
        $null = (Get-Content -LiteralPath $tmp -Raw) | ConvertFrom-Json -ErrorAction Stop
    } catch {
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
        throw "Refusing to write invalid JSON to $Path"
    }
    if ([System.IO.File]::Exists($Path)) {
        # The previous copy is kept as $Path.bak on purpose: the supervisor
        # state is the durable Codex invocation history.
        [System.IO.File]::Replace($tmp, $Path, $bak)
    } else {
        Move-Item -LiteralPath $tmp -Destination $Path -Force
    }
}

function Write-RunState {
    <#
        Writes the outcome of this run to state\codex-escalate.json.
        The escalation log (logs\codex-escalations.jsonl) stays append-only.
    #>
    param([hashtable]$State)

    $State.lastRunUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    try { Write-JsonFile -State $State -Path $StateFile } catch { Write-Host "[warning] Could not write the run state: $($_.Exception.Message)" }
}

function Test-Lock {
    if (Test-Path -LiteralPath $LockPath) {
        $lock = Get-Content -LiteralPath $LockPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
        if ($lock -and $lock.startedUtc) {
            $started = [DateTime]::Parse($lock.startedUtc).ToUniversalTime()
            $age = (Get-Date).ToUniversalTime() - $started
            if ($age.TotalMinutes -lt $StaleLockMinutes) {
                return $true  # lock held and fresh
            }
            Write-Log "warning" "Stale lock found, taking over" @{ lockAgeMinutes = [math]::Round($age.TotalMinutes, 1); staleThreshold = $StaleLockMinutes }
        }
    }
    return $false
}

function Acquire-Lock {
    $lockObj = [ordered]@{
        startedUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        pid        = $PID
        taskId     = $TaskId
    }
    $json = $lockObj | ConvertTo-Json -Depth 5
    Set-Content -LiteralPath $LockPath -Value $json -Encoding UTF8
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

# ------------------------------------------------------- budget accounting
function Get-InvocationMode {
    <#
        The mode of a recorded invocation. Entries written before the mode
        split existed carry no mode and count as strategy.
    #>
    param($Invocation)

    if ($null -eq $Invocation) { return 'strategy' }
    if ($Invocation.PSObject.Properties.Name -contains 'mode' -and $Invocation.mode) {
        $mode = "$($Invocation.mode)".ToLowerInvariant().Trim()
        if ($mode -eq 'emergency') { return 'emergency' }
        if ($mode -eq 'strategy') { return 'strategy' }
    }
    return 'strategy'
}

function Get-BudgetUsage {
    <#
        Deterministic rolling-window usage computed from the preserved history.
        The history is never rewritten: every stored entry is counted as it is.
    #>
    param($Invocations, [int]$WindowHours)

    $windowStart = (Get-Date).ToUniversalTime().AddHours(-$WindowHours)
    $inWindow = @()
    foreach ($inv in @($Invocations)) {
        if ($null -eq $inv) { continue }
        if (-not ($inv.PSObject.Properties.Name -contains 'atUtc') -or !$inv.atUtc) { continue }
        try { $invTime = [DateTime]::Parse($inv.atUtc).ToUniversalTime() } catch { continue }
        if ($invTime -ge $windowStart) { $inWindow += $inv }
    }
    $strategy = @($inWindow | Where-Object { (Get-InvocationMode $_) -eq 'strategy' })
    $emergency = @($inWindow | Where-Object { (Get-InvocationMode $_) -eq 'emergency' })
    return [ordered]@{
        total        = $inWindow.Count
        strategy     = $strategy.Count
        emergency    = $emergency.Count
        inWindow     = $inWindow
        windowStartUtc = $windowStart.ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        windowHours  = $WindowHours
    }
}

function Get-InvocationLabel {
    param($Invocation)

    $task = if ($Invocation.PSObject.Properties.Name -contains 'taskId') { $Invocation.taskId } else { $null }
    if (-not $task) { $task = if ($Invocation.PSObject.Properties.Name -contains 'purpose') { $Invocation.purpose } else { '(no task id)' } }
    return "$task"
}

function Write-UsageReport {
    <#
        Read-only usage report. Never spends budget, never writes state.
    #>
    param($Usage, [int]$TotalLimit, [int]$StrategyLimit, [int]$EmergencyLimit)

    Write-Host "Codex CTO budget - rolling $($Usage.windowHours) h (from $($Usage.windowStartUtc))"
    Write-Host ("  total     : {0} / {1}  (remaining {2})" -f $Usage.total, $TotalLimit, ($TotalLimit - $Usage.total))
    Write-Host ("  strategy  : {0} / {1}  (remaining {2})" -f $Usage.strategy, $StrategyLimit, ($StrategyLimit - $Usage.strategy))
    Write-Host ("  emergency : {0} / {1}  (remaining {2})" -f $Usage.emergency, $EmergencyLimit, ($EmergencyLimit - $Usage.emergency))
    $ordered = @($Usage.inWindow | Sort-Object { [DateTime]::Parse($_.atUtc).ToUniversalTime() })
    if ($ordered.Count -eq 0) {
        Write-Host "  invocations in window: none"
    } else {
        Write-Host "  invocations in window (oldest first):"
        foreach ($inv in $ordered) {
            $outcome = if ($inv.PSObject.Properties.Name -contains 'outcome') { $inv.outcome } else { 'unknown' }
            Write-Host ("    - {0}  mode={1}  task={2}  outcome={3}" -f $inv.atUtc, (Get-InvocationMode $inv), (Get-InvocationLabel $inv), $outcome)
        }
        Write-Host ("  oldest invocation: {0}" -f $ordered[0].atUtc)
    }
}

# Ensure log directory
$logDir = Split-Path -Parent $LogPath
if (!(Test-Path -LiteralPath $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

# ------------------------------------------------------- status only (read-only)
if ($StatusOnly) {
    $supStatus = $null
    if (Test-Path -LiteralPath $SupervisorStateFile) {
        $supStatus = Get-Content -LiteralPath $SupervisorStateFile -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    }
    if (-not $supStatus -or -not $supStatus.codex) {
        Write-Host "Codex CTO budget - supervisor state unavailable at $SupervisorStateFile"
        exit 1
    }
    $usageStatus = Get-BudgetUsage -Invocations $supStatus.codex.lastInvocations -WindowHours $BudgetHours
    Write-UsageReport -Usage $usageStatus -TotalLimit $MaxInvocations -StrategyLimit $MaxStrategyInvocations -EmergencyLimit $MaxEmergencyInvocations
    Write-Host "  stored codex.usedInCurrent24h : $($supStatus.codex.usedInCurrent24h)"
    Write-Host "  escalationEnabled             : $($supStatus.codex.escalationEnabled)"
    exit 0
}

$runId = "cex-$(Get-Date -Format 'yyyyMMddTHHmmssZ')"
Write-Log "info" "Codex escalation started" @{
    runId = $runId; taskId = $TaskId; mode = $Mode; dryRun = $DryRun
    maxInvocations = $MaxInvocations; maxStrategyInvocations = $MaxStrategyInvocations
    maxEmergencyInvocations = $MaxEmergencyInvocations; maxConcurrent = $MaxConcurrent
}

# Validate required parameters
if (-not $TaskId -or -not $Reason -or -not $Context) {
    Write-Log "error" "Missing required parameters" @{ taskId = $TaskId; reason = $Reason; context = $Context }
    exit 1
}

$aoExe = Get-AoExePath
if (-not $aoExe) {
    Write-Log "error" "ao.exe not found"
    exit 1
}

# Single-instance lock
if (Test-Lock) {
    Write-Log "info" "Lock held by another run, refusing" @{ lockPath = $LockPath }
    exit 5
}

Acquire-Lock

try {
    # Read supervisor state
    $sup = $null
    if (Test-Path -LiteralPath $SupervisorStateFile) {
        $sup = Get-Content -LiteralPath $SupervisorStateFile -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    }
    if (-not $sup) {
        Write-Log "error" "Supervisor state file missing or invalid"
        exit 1
    }

    $codex = $sup.codex
    if (-not $codex) {
        Write-Log "error" "Supervisor state missing codex section"
        exit 1
    }

    $escalationEnabled = [bool]$codex.escalationEnabled
    $lastInvocations = @($codex.lastInvocations)
    $usedInCurrent24h = [int]$codex.usedInCurrent24h
    $maxInvocations = [int]$MaxInvocations
    $maxStrategy = [int]$MaxStrategyInvocations
    $maxEmergency = [int]$MaxEmergencyInvocations
    $maxConcurrent = [int]$MaxConcurrent

    # Budget gate: deterministic counters computed from the preserved history.
    $usage = Get-BudgetUsage -Invocations $lastInvocations -WindowHours $BudgetHours
    $countInWindow = $usage.total

    Write-Log "info" "Budget gate check" @{
        usedInCurrent24h = $usedInCurrent24h
        countInWindow = $countInWindow
        strategyInWindow = $usage.strategy
        emergencyInWindow = $usage.emergency
        requestedMode = $Mode
        maxInvocations = $maxInvocations
        maxStrategyInvocations = $maxStrategy
        maxEmergencyInvocations = $maxEmergency
        windowStartUtc = $usage.windowStartUtc
        budgetHours = $BudgetHours
    }

    # The total limit is checked first, so an exhausted window always reports
    # the total; the mode limit then names the bucket that is spent.
    $refusal = $null
    if ($countInWindow -ge $maxInvocations) {
        $refusal = 'refused-budget-total'
    } elseif ($Mode -eq 'strategy' -and $usage.strategy -ge $maxStrategy) {
        $refusal = 'refused-budget-strategy'
    } elseif ($Mode -eq 'emergency' -and $usage.emergency -ge $maxEmergency) {
        $refusal = 'refused-budget-emergency'
    }

    if ($refusal) {
        Write-Log "info" "Budget gate REFUSED" @{
            outcome = $refusal; countInWindow = $countInWindow
            strategyInWindow = $usage.strategy; emergencyInWindow = $usage.emergency
            requestedMode = $Mode; maxInvocations = $maxInvocations
            maxStrategyInvocations = $maxStrategy; maxEmergencyInvocations = $maxEmergency
            exitCode = 2
        }
        Write-RunState @{
            runId      = $runId
            taskId     = $TaskId
            mode       = $Mode
            outcome    = $refusal
            countInWindow = $countInWindow
            strategyInWindow = $usage.strategy
            emergencyInWindow = $usage.emergency
            maxInvocations = $maxInvocations
            maxStrategyInvocations = $maxStrategy
            maxEmergencyInvocations = $maxEmergency
            dryRun     = $DryRun
        }
        exit 2
    }

    # Concurrency gate: check for active Codex sessions
    $activeCodex = $null
    try {
        $sessionsJson = & $aoExe session ls --all --project enginedurability --json 2>&1 | ConvertFrom-Json
        $sessions = $sessionsJson.data
        $activeCodex = $sessions | Where-Object { 
            $_.harness -eq 'codex' -and $_.status -eq 'working' 
        }
    } catch {
        Write-Log "warning" "Failed to list sessions for concurrency check" @{ error = $_.Exception.Message }
    }

    $activeCount = if ($activeCodex) { $activeCodex.Count } else { 0 }

    Write-Log "info" "Concurrency gate check" @{ activeCount = $activeCount; maxConcurrent = $maxConcurrent; escalationEnabled = $escalationEnabled }

    if ($activeCount -ge $maxConcurrent) {
        Write-Log "info" "Concurrency gate REFUSED" @{ outcome = 'refused-concurrent'; activeCount = $activeCount; maxConcurrent = $maxConcurrent; requestedMode = $Mode; exitCode = 3 }
        Write-RunState @{
            runId      = $runId
            taskId     = $TaskId
            mode       = $Mode
            outcome    = 'refused-concurrent'
            activeCount = $activeCount
            maxConcurrent = $maxConcurrent
            dryRun     = $DryRun
        }
        exit 3
    }

    # Escalation enabled check
    if (-not $escalationEnabled) {
        Write-Log "info" "Escalation disabled in supervisor state" @{ outcome = 'refused-disabled'; requestedMode = $Mode; exitCode = 4 }
        Write-RunState @{
            runId      = $runId
            taskId     = $TaskId
            mode       = $Mode
            outcome    = 'refused-disabled'
            dryRun     = $DryRun
        }
        exit 4
    }

    # Dry-run: print decision and exit
    if ($DryRun) {
        $remaining = $maxInvocations - $countInWindow
        Write-Log "info" "Dry-run: would proceed" @{
            remainingBudget = $remaining
            activeCodex = $activeCount
            requestedMode = $Mode
            taskId = $TaskId
            reason = $Reason
            model = 'gpt-6.1-sol'
            effort = 'high'
            outcome = 'skipped-dryrun'
        }
        Write-RunState @{
            runId      = $runId
            taskId     = $TaskId
            mode       = $Mode
            outcome    = 'skipped-dryrun'
            remainingBudget = $remaining
            strategyInWindow = $usage.strategy
            emergencyInWindow = $usage.emergency
            activeCodex = $activeCount
            dryRun     = $true
        }
        Write-Host "DRY-RUN: Budget OK (total $countInWindow/$maxInvocations used, strategy $($usage.strategy)/$maxStrategy, emergency $($usage.emergency)/$maxEmergency, $remaining remaining), Concurrency OK ($activeCount/$maxConcurrent active), Escalation enabled. Would spawn a Codex CTO session in mode '$Mode' for TaskId=$TaskId"
        exit 0
    }

    # Spawn Codex session
    $branchName = "codex/codex-$($TaskId.ToLower())-$(Get-Date -Format 'yyyyMMddTHHmmss')"
    $prompt = @"
TaskId: $TaskId
Mode: $Mode
Reason: $Reason
Context: $Context

You are the CTO / Strategic Technical Architect: an on-demand expert, not a permanent worker.
Acceptance criteria: Provide a focused analysis/plan/implementation as appropriate. Do not push, merge, or open PR. Write findings to artifact directory.
Constraints: No secrets, no API billing, no global config changes. Codex CLI already pins gpt-6.1-sol with high reasoning effort (ChatGPT account auth).
"@

    $spawnArgs = @("spawn", "--project", "enginedurability", "--kind", "worker", "--harness", "codex", "--effort", "high", "--name", "Codex Expert $TaskId", "--branch", $branchName, "--prompt", $prompt)
    Write-Log "info" "Spawning Codex session" @{ args = $spawnArgs; mode = $Mode; taskId = $TaskId; reason = $Reason; model = 'gpt-6.1-sol'; effort = 'high' }
    $spawnOutput = & $aoExe @spawnArgs 2>&1
    $spawnExit = $LASTEXITCODE

    $sessionId = $null
    if ($spawnOutput -match 'spawned session\s+([a-zA-Z0-9-]+)') {
        $sessionId = $matches[1]
    } elseif ($spawnOutput -match 'sessionId["\s:]+([a-zA-Z0-9-]+)') {
        $sessionId = $matches[1]
    }

    if (-not $sessionId) {
        Write-Log "error" "Failed to extract session ID from spawn output" @{ output = $spawnOutput; exitCode = $spawnExit }
        exit 1
    }

    Write-Log "info" "Codex session spawned" @{ sessionId = $sessionId; branch = $branchName; mode = $Mode; taskId = $TaskId; reason = $Reason; model = 'gpt-6.1-sol'; effort = 'high' }

    # Poll for completion
    $startTime = Get-Date
    $completed = $false
    while (((Get-Date) - $startTime).TotalSeconds -lt $MaxWaitSeconds) {
        Start-Sleep -Seconds 15
        $sessionInfo = $null
        try {
            $sessionJson = & $aoExe session get $sessionId --json 2>&1 | ConvertFrom-Json
            $sessionInfo = $sessionJson
        } catch { }

        $status = if ($sessionInfo.status) { $sessionInfo.status } else { "unknown" }
        Write-Log "info" "Polling Codex session" @{ sessionId = $sessionId; status = $status; elapsedSec = [math]::Round(((Get-Date) - $startTime).TotalSeconds) }

        if ($status -ne 'working') {
            $completed = $true
            break
        }
    }

    if (-not $completed) {
        Write-Log "warning" "Codex session timed out, forcing termination" @{ sessionId = $sessionId; maxWaitSec = $MaxWaitSeconds }
    }

    # Collect artifact if any
    $artifactPath = $null
    $artifactDir = "C:\Users\super\.ao\data\artifacts\$sessionId"
    if (Test-Path -LiteralPath $artifactDir) {
        $mdFiles = Get-ChildItem -LiteralPath $artifactDir -Filter "*.md" -File | Sort-Object LastWriteTime -Descending
        if ($mdFiles.Count -gt 0) {
            $artifactPath = $mdFiles[0].FullName
            Copy-Item -LiteralPath $artifactPath -Destination $ResultFile -Force
            Write-Log "info" "Collected Codex artifact" @{ artifact = $artifactPath; resultFile = $ResultFile }
        }
    }

    # Terminate the session
    Write-Log "info" "Terminating Codex session" @{ sessionId = $sessionId }
    & $aoExe session kill $sessionId 2>&1 | Out-Null

    # Reclaim workspace
    Write-Log "info" "Reclaiming Codex session workspace" @{ sessionId = $sessionId }
    & $aoExe session cleanup -p enginedurability -y 2>&1 | Out-Null

    # Record the invocation in supervisor.json atomically. The history is
    # appended to, never rewritten: every existing entry stays untouched and
    # the counter is recomputed from the preserved history.
    $newInvocation = [ordered]@{
        atUtc         = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        taskId        = $TaskId
        mode          = $Mode
        sessionId     = $sessionId
        reason        = $Reason
        model         = "gpt-6.1-sol"
        effort        = "high"
        outcome       = "completed"
        artifactPath  = if ($artifactPath) { $artifactPath } else { $null }
    }

    $codex.lastInvocations = @($codex.lastInvocations) + $newInvocation
    $usageAfter = Get-BudgetUsage -Invocations $codex.lastInvocations -WindowHours $BudgetHours
    $codex.usedInCurrent24h = $usageAfter.total
    $sup.codex = $codex

    Write-JsonFile -State $sup -Path $SupervisorStateFile

    $durationSec = [math]::Round(((Get-Date) - $startTime).TotalSeconds)
    Write-Log "info" "Codex escalation completed" @{
        sessionId = $sessionId
        durationSec = $durationSec
        outcome = "invoked"
        mode = $Mode
        taskId = $TaskId
        reason = $Reason
        model = "gpt-6.1-sol"
        effort = "high"
        usedInCurrent24h = $codex.usedInCurrent24h
        strategyInWindow = $usageAfter.strategy
        emergencyInWindow = $usageAfter.emergency
    }

    Write-RunState @{
        runId      = $runId
        taskId     = $TaskId
        mode       = $Mode
        sessionId  = $sessionId
        outcome    = "invoked"
        durationSec = $durationSec
        usedInCurrent24h = $codex.usedInCurrent24h
        strategyInWindow = $usageAfter.strategy
        emergencyInWindow = $usageAfter.emergency
        artifactPath = $artifactPath
        dryRun     = $false
    }

    exit 0
}
catch {
    Write-Log "error" "Exception in Codex escalation" @{ error = $_.Exception.Message; stackTrace = $_.ScriptStackTrace }
    exit 1
}
finally {
    Release-Lock
}