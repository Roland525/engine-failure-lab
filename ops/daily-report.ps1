<#
.SYNOPSIS
    Deterministic daily infrastructure report for ENGINE FAILURE LAB.

.DESCRIPTION
    Reads the state written by the hosting pipeline (health, watchdog, deploy)
    and writes one concise report per day, as Markdown and JSON, under
    `<StateDir>\reports\`. Also refreshes health first by calling
    ops/health-check.ps1, so the report is never stale.

    Contents: AO daemon state, AO sessions summary (when the `ao` CLI is
    reachable), local/public site status, currently deployed commit and release,
    recovery count in the last 24 hours, disk and memory, and a blockers list.

    No AI model or AI API is called. Read-only apart from its own report files
    (and the health snapshot it refreshes).

.PARAMETER StateDir
    Runtime state directory (default %USERPROFILE%\.engine-failure-lab).

.PARAMETER NoRefresh
    Use the existing state\health.json instead of running a fresh health check.

.PARAMETER NoSessions
    Skip the `ao session ls` summary.
#>
[CmdletBinding()]
param(
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [string]$RepoRoot,
    [string]$OpsDir,
    [string]$PublicUrl = 'https://engine.webproject.id.lv/',
    [int]$LocalPort = 4173,
    [int]$BudgetHours = 24,
    [int]$CodexTotalLimit = 4,
    [int]$CodexStrategyLimit = 3,
    [int]$CodexEmergencyLimit = 1,
    [switch]$NoRefresh,
    [switch]$NoSessions
)

$ErrorActionPreference = 'Stop'
if (!$OpsDir) { $OpsDir = $PSScriptRoot }

$stateRoot = Join-Path $StateDir 'state'
$logsRoot = Join-Path $StateDir 'logs'
$reportsRoot = Join-Path $StateDir 'reports'
$healthPath = Join-Path $stateRoot 'health.json'
$watchdogPath = Join-Path $stateRoot 'watchdog.json'
$deployPath = Join-Path $stateRoot 'deploy.json'
$reportDay = (Get-Date).ToString('yyyy-MM-dd')
$generatedUtc = (Get-Date).ToUniversalTime()

function Resolve-AoCli {
    $cmd = Get-Command ao -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    if ($env:AO_EXE -and (Test-Path -LiteralPath $env:AO_EXE)) { return $env:AO_EXE }
    foreach ($candidate in @(
            (Join-Path $env:LOCALAPPDATA 'Programs\agent-orchestrator\resources\daemon\ao.exe'),
            (Join-Path $env:USERPROFILE '.ao\bin\ao.exe'))) {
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

function Read-JsonFile {
    param([string]$Path)

    if (!(Test-Path -LiteralPath $Path)) { return $null }
    try { return (Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json) } catch { return $null }
}

function Format-Bytes {
    param([double]$Megabytes)
    if ($Megabytes -ge 1024) { return ('{0:N1} GB' -f ($Megabytes / 1024)) }
    return ('{0:N0} MB' -f $Megabytes)
}

# ------------------------------------------------------- refresh health state
$healthRefresh = 'not-run'
if (!$NoRefresh) {
    $healthScript = Join-Path $OpsDir 'health-check.ps1'
    if (Test-Path -LiteralPath $healthScript) {
        $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $healthScript, '-StateDir', $StateDir)
        if ($RepoRoot) { $arguments += @('-RepoRoot', $RepoRoot) }
        & powershell.exe @arguments | Out-Null
        $healthRefresh = "exit=$LASTEXITCODE"
    } else {
        $healthRefresh = 'health-check.ps1 missing'
    }
}

$health = Read-JsonFile -Path $healthPath
$watchdog = Read-JsonFile -Path $watchdogPath
$deploy = Read-JsonFile -Path $deployPath

# -------------------------------------------------------------- sessions
$sessions = [ordered]@{ available = $false; total = 0; working = 0; idle = 0; terminated = 0; active = @(); error = $null }
if (!$NoSessions) {
    $aoCli = Resolve-AoCli
    if ($aoCli) {
        try {
            $raw = (& $aoCli session ls --json 2>&1 | Out-String)
            if ($LASTEXITCODE -eq 0) {
                $parsed = $raw | ConvertFrom-Json
                $items = @($parsed.data)
                $sessions.available = $true
                $sessions.total = $items.Count
                $sessions.terminated = @($items | Where-Object { $_.isTerminated }).Count
                $sessions.working = @($items | Where-Object { $_.status -eq 'working' -or $_.activity -eq 'active' }).Count
                $sessions.idle = @($items | Where-Object { !$_.isTerminated -and $_.status -eq 'idle' }).Count
                $sessions.active = @($items | Where-Object { !$_.isTerminated } | Select-Object -First 12 | ForEach-Object {
                        [ordered]@{ id = $_.id; role = $_.role; status = $_.status; branch = $_.branch }
                    })
            } else {
                $sessions.error = "ao session ls exited with $LASTEXITCODE"
            }
        } catch {
            $sessions.error = $_.Exception.Message
        }
    } else {
        $sessions.error = 'ao CLI not found'
    }
}

# -------------------------------------------------------------- recovery
$recovery = [ordered]@{ total = 0; last24h = 0; lastRecoveryUtc = $null; lastOutcome = $null; quarantinedUntilUtc = $null; consecutiveFailures = 0; lastHealthyUtc = $null }
if ($watchdog) {
    $history = @($watchdog.recoveryHistory)
    $recovery.total = $history.Count
    $recovery.last24h = @($history | Where-Object {
            $_.attemptedUtc -and ([datetime]::Parse($_.attemptedUtc).ToUniversalTime() -gt $generatedUtc.AddHours(-24))
        }).Count
    $recovery.lastRecoveryUtc = $watchdog.lastRecoveryUtc
    $recovery.lastOutcome = $watchdog.lastRecoveryOutcome
    $recovery.quarantinedUntilUtc = $watchdog.quarantineUntilUtc
    $recovery.consecutiveFailures = $watchdog.consecutiveFailures
    $recovery.lastHealthyUtc = $watchdog.lastHealthyUtc
}

# -------------------------------------------------------------- deploy
$deployment = [ordered]@{ status = 'unknown'; deployedCommit = $null; deployedAtUtc = $null; releasePath = $null; liveBackupPath = $null; previousCommit = $null; previousReleasePath = $null; lastOutcome = $null; lastAttemptUtc = $null; lastError = $null }
if ($deploy) {
    $deployment.status = $deploy.status
    $deployment.deployedCommit = $deploy.deployedCommit
    $deployment.deployedAtUtc = $deploy.deployedAtUtc
    $deployment.releasePath = $deploy.releasePath
    $deployment.liveBackupPath = if ($deploy.PSObject.Properties.Name -contains 'liveBackupPath') { $deploy.liveBackupPath } else { $null }
    $deployment.previousCommit = $deploy.previousCommit
    $deployment.previousReleasePath = $deploy.previousReleasePath
    if ($deploy.PSObject.Properties.Name -contains 'lastAttempt' -and $deploy.lastAttempt) {
        $deployment.lastOutcome = "$($deploy.lastAttempt.outcome)"
        $deployment.lastAttemptUtc = "$($deploy.lastAttempt.atUtc)"
    }
    $deployment.lastError = if ($deploy.PSObject.Properties.Name -contains 'lastError') { $deploy.lastError } else { $null }
}

# -------------------------------------------------------------- supervisor state
$supervisorPath = Join-Path $stateRoot 'supervisor.json'
$supervisor = Read-JsonFile -Path $supervisorPath

function Get-InvocationMode {
    param($Invocation)
    if ($null -eq $Invocation) { return 'strategy' }
    if ($Invocation.PSObject.Properties.Name -contains 'mode' -and $Invocation.mode) {
        $mode = "$($Invocation.mode)".ToLowerInvariant().Trim()
        if ($mode -eq 'emergency') { return 'emergency' }
        if ($mode -eq 'strategy') { return 'strategy' }
    }
    return 'strategy'
}

function Get-CodexBudgetUsage {
    <#
        The same deterministic counter as ops\codex-escalate.ps1: the usage is
        recomputed from the preserved invocation history, never from a counter
        that could drift.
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
        total = $inWindow.Count
        strategy = $strategy.Count
        emergency = $emergency.Count
        inWindow = $inWindow
        windowStartUtc = $windowStart.ToString('o')
    }
}

function Get-ImpactText {
    <#
        What changed in the game for a finished task. Prefers the explicit
        outcome, then a dedicated field, then the first sentences of the note.
        Counters ("3 tests, 2 files") are not progress and are not rendered.
    #>
    param($Task)

    foreach ($field in @('gameImpact', 'whatChanged', 'outcome')) {
        if ($Task.PSObject.Properties.Name -contains $field -and $Task.$field) {
            $text = ("$($Task.$field)" -replace '\s+', ' ').Trim()
            if ($text) { return $text }
        }
    }
    if ($Task.PSObject.Properties.Name -contains 'note' -and $Task.note) {
        $text = ("$($Task.note)" -replace '\s+', ' ').Trim()
        if ($text.Length -gt 320) { $text = $text.Substring(0, 320).TrimEnd() + '...' }
        return $text
    }
    if ($Task.PSObject.Properties.Name -contains 'summary' -and $Task.summary) { return "$($Task.summary)" }
    return 'no impact recorded'
}

# ------------------------------------------- real game progress (finished tasks)
$finishedStatuses = @('DONE', 'DONE_MERGED', 'DONE_PUBLISHED', 'PUBLISHED', 'MERGED', 'COMPLETED')
$gameProgress = @()
if ($supervisor -and $supervisor.tasks) {
    foreach ($task in @($supervisor.tasks)) {
        if (-not $task) { continue }
        if ($finishedStatuses -notcontains "$($task.status)") { continue }
        $gameProgress += [ordered]@{
            id            = "$($task.id)"
            status        = "$($task.status)"
            summary       = if ($task.PSObject.Properties.Name -contains 'summary') { "$($task.summary)" } else { $null }
            impact        = (Get-ImpactText -Task $task)
            branch        = if ($task.PSObject.Properties.Name -contains 'branch') { "$($task.branch)" } else { $null }
            pullRequest   = if ($task.PSObject.Properties.Name -contains 'publishedPullRequest') { $task.publishedPullRequest } else { $null }
            publishedHead = if ($task.PSObject.Properties.Name -contains 'publishedHead') { $task.publishedHead } else { $null }
        }
    }
}

# ------------------------------------------- CTO decisions (Codex invocations)
$ctoDecisions = @()
$codexBudget = [ordered]@{
    windowHours = $BudgetHours
    totalLimit = $CodexTotalLimit
    strategyLimit = $CodexStrategyLimit
    emergencyLimit = $CodexEmergencyLimit
    totalUsed = 0
    strategyUsed = 0
    emergencyUsed = 0
    totalRemaining = $CodexTotalLimit
    strategyRemaining = $CodexStrategyLimit
    emergencyRemaining = $CodexEmergencyLimit
    windowStartUtc = $null
    storedUsedInCurrent24h = $null
    escalationEnabled = $null
    available = $false
}
if ($supervisor -and $supervisor.codex) {
    $codexSection = $supervisor.codex
    $usage = Get-CodexBudgetUsage -Invocations $codexSection.lastInvocations -WindowHours $BudgetHours
    $codexBudget.totalUsed = $usage.total
    $codexBudget.strategyUsed = $usage.strategy
    $codexBudget.emergencyUsed = $usage.emergency
    $codexBudget.totalRemaining = $CodexTotalLimit - $usage.total
    $codexBudget.strategyRemaining = $CodexStrategyLimit - $usage.strategy
    $codexBudget.emergencyRemaining = $CodexEmergencyLimit - $usage.emergency
    $codexBudget.windowStartUtc = $usage.windowStartUtc
    $codexBudget.storedUsedInCurrent24h = if ($codexSection.PSObject.Properties.Name -contains 'usedInCurrent24h') { $codexSection.usedInCurrent24h } else { $null }
    $codexBudget.escalationEnabled = if ($codexSection.PSObject.Properties.Name -contains 'escalationEnabled') { $codexSection.escalationEnabled } else { $null }
    $codexBudget.available = $true
    foreach ($inv in @($codexSection.lastInvocations)) {
        if (-not $inv) { continue }
        $question = if ($inv.PSObject.Properties.Name -contains 'reason') { "$($inv.reason)" } elseif ($inv.PSObject.Properties.Name -contains 'purpose') { "$($inv.purpose)" } else { '(not recorded)' }
        $taskRef = if ($inv.PSObject.Properties.Name -contains 'taskId') { "$($inv.taskId)" } else { '(configuration era)' }
        $outcome = if ($inv.PSObject.Properties.Name -contains 'outcome') { "$($inv.outcome)" } else { 'unknown' }
        $artifact = if ($inv.PSObject.Properties.Name -contains 'artifactPath' -and $inv.artifactPath) { "$($inv.artifactPath)" } else { $null }
        $ctoDecisions += [ordered]@{
            atUtc    = if ($inv.PSObject.Properties.Name -contains 'atUtc') { "$($inv.atUtc)" } else { $null }
            taskId   = $taskRef
            mode     = (Get-InvocationMode $inv)
            question = $question
            decision = $outcome
            artifact = $artifact
        }
    }
}

# ------------------------------------------- detected stalls
$stallCheckPath = Join-Path $stateRoot 'stall-check.json'
$stallCheck = Read-JsonFile -Path $stallCheckPath
$stalls = [ordered]@{ available = $false; generatedAtUtc = $null; stallHours = $null; activeCount = $null; stalledCount = $null; detected = @(); resolved = @() }
if ($stallCheck) {
    $stalls.available = $true
    $stalls.generatedAtUtc = $stallCheck.generatedAtUtc
    $stalls.stallHours = $stallCheck.stallHours
    $stalls.activeCount = $stallCheck.activeCount
    $stalls.stalledCount = $stallCheck.stalledCount
    foreach ($t in @($stallCheck.tasks)) {
        if (-not $t) { continue }
        $stalls.detected += [ordered]@{
            id         = "$($t.id)"
            owner      = "$($t.owner)"
            branch     = "$($t.branch)"
            hours      = $t.hoursSinceSubstantive
            stalled    = [bool]$t.stalled
            cause      = "$($t.cause)"
            resolution = "$($t.resolution)"
        }
    }
    foreach ($t in @($stallCheck.resolvedStalls)) {
        if (-not $t) { continue }
        $stalls.resolved += [ordered]@{
            id         = "$($t.id)"
            owner      = "$($t.owner)"
            hours      = $t.hoursStalled
            cause      = "$($t.cause)"
            resolution = "$($t.resolution)"
        }
    }
}

# ------------------------------------------- recovered failures
$reliabilityLogPath = Join-Path $logsRoot 'reliability.jsonl'
$recoveredFailures = @()
if (Test-Path -LiteralPath $reliabilityLogPath) {
    foreach ($line in (Get-Content -LiteralPath $reliabilityLogPath -ErrorAction SilentlyContinue)) {
        if (-not $line) { continue }
        $entry = $null
        try { $entry = $line | ConvertFrom-Json } catch { $entry = $null }
        if (-not $entry) { continue }
        $recoveredFailures += [ordered]@{
            atUtc          = if ($entry.PSObject.Properties.Name -contains 'timestampUtc') { "$($entry.timestampUtc)" } else { $null }
            source         = if ($entry.PSObject.Properties.Name -contains 'source') { "$($entry.source)" } else { 'ops/reliability.log' }
            incident       = if ($entry.PSObject.Properties.Name -contains 'incident') { "$($entry.incident)" } else { '(not recorded)' }
            cause          = if ($entry.PSObject.Properties.Name -contains 'cause') { "$($entry.cause)" } else { '(not recorded)' }
            recoveryAction = if ($entry.PSObject.Properties.Name -contains 'recoveryAction') { "$($entry.recoveryAction)" } else { '(not recorded)' }
            verification   = if ($entry.PSObject.Properties.Name -contains 'verification') { "$($entry.verification)" } else { '(not recorded)' }
            severity       = if ($entry.PSObject.Properties.Name -contains 'severity') { "$($entry.severity)" } else { 'recovered' }
        }
    }
}
if ($supervisor -and $supervisor.incidents) {
    foreach ($incident in @($supervisor.incidents)) {
        if (-not $incident) { continue }
        $recoveredFailures += [ordered]@{
            atUtc          = if ($incident.PSObject.Properties.Name -contains 'at') { "$($incident.at)" } else { $null }
            source         = 'state/supervisor.json#incidents'
            incident       = if ($incident.PSObject.Properties.Name -contains 'what') { "$($incident.what)" } else { '(not recorded)' }
            cause          = if ($incident.PSObject.Properties.Name -contains 'cause') { "$($incident.cause)" } else { '(not recorded)' }
            recoveryAction = if ($incident.PSObject.Properties.Name -contains 'fix') { "$($incident.fix)" } else { '(not recorded)' }
            verification   = if ($incident.PSObject.Properties.Name -contains 'status') { "$($incident.status)" } else { '(not recorded)' }
        }
    }
}
if ($watchdog -and $watchdog.recoveryHistory) {
    foreach ($entry in @($watchdog.recoveryHistory)) {
        if (-not $entry) { continue }
        $recoveredFailures += [ordered]@{
            atUtc          = if ($entry.PSObject.Properties.Name -contains 'attemptedUtc') { "$($entry.attemptedUtc)" } else { $null }
            source         = 'state/watchdog.json#recoveryHistory'
            incident       = "hosting: $($entry.reason)"
            cause          = "the watchdog found $($entry.reason)"
            recoveryAction = "ran the recovery procedure (exit code $($entry.exitCode))"
            verification   = "outcome=$($entry.outcome), verifiedHealthy=$($entry.verifiedHealthy)"
        }
    }
}

# -------------------------------------------------------------- blockers
$blockers = @()
if ($health) {
    foreach ($failing in @($health.failing)) {
        $detail = $health.checks.$failing.error
        $blockers += if ($detail) { "${failing}: $detail" } else { "$failing failed" }
    }
    if ($health.checks.publicSite -and !$health.checks.publicSite.ok) {
        $blockers += "public site not verified: HTTP $($health.checks.publicSite.http.statusCode) $($health.checks.publicSite.error)"
    }
} else {
    $blockers += "health state missing at $healthPath"
}
if ($recovery.quarantinedUntilUtc) {
    $until = [datetime]::Parse($recovery.quarantinedUntilUtc).ToUniversalTime()
    if ($until -gt $generatedUtc) { $blockers += "watchdog quarantined until $($recovery.quarantinedUntilUtc) after $($recovery.consecutiveFailures) consecutive failure(s)" }
}
if ($deploy -and $deploy.status -in @('failed', 'broken', 'rollback-failed-restored', 'deploy_failed', 'deployed_pending_origin')) {
    $blockers += "last deploy status is '$($deploy.status)'"
}
# The status describes the ACTIVE release; a failed attempt is recorded
# separately in lastAttempt/lastError.
if ($deploy -and $deploy.PSObject.Properties.Name -contains 'lastAttempt' -and $deploy.lastAttempt) {
    $outcome = "$($deploy.lastAttempt.outcome)"
    if ($outcome -in @('failed', 'refused-invalid-release', 'refused-origin-down', 'restored-after-failure', 'broken', 'refused-verification-target')) {
        $blockers += "the last deploy attempt ($outcome) failed at $($deploy.lastAttempt.atUtc): $($deploy.lastError)"
    }
}
if ($health -and $health.checks.tunnel -and [int]$health.checks.tunnel.duplicateEngineCount -gt 0) {
    $blockers += "duplicate engine tunnel processes: $($health.checks.tunnel.duplicateEngineCount)"
}
$blockers = @($blockers | Where-Object { $_ } | Select-Object -Unique)

# -------------------------------------------------------------- report model
$localOk = if ($health) { [bool]$health.checks.localOrigin.ok } else { $false }
$publicOk = if ($health) { [bool]$health.checks.publicSite.ok } else { $false }
$aoOk = if ($health) { [bool]$health.checks.aoDaemon.ok } else { $false }
$overall = if ($health) { $health.overall } else { 'unknown' }

$report = [ordered]@{
    schema        = 1
    source        = 'ops/daily-report.ps1'
    generatedAtUtc = $generatedUtc.ToString('o')
    reportDay     = $reportDay
    host          = $env:COMPUTERNAME
    overall       = $overall
    healthRefresh = $healthRefresh
    local         = [ordered]@{ ok = $localOk; port = $LocalPort; statusCode = if ($health) { $health.checks.localOrigin.http.statusCode } else { $null } }
    public        = [ordered]@{ ok = $publicOk; url = $PublicUrl; statusCode = if ($health) { $health.checks.publicSite.http.statusCode } else { $null } }
    aoDaemon      = [ordered]@{ ok = $aoOk; state = if ($health) { $health.checks.aoDaemon.state } else { $null }; pid = if ($health) { $health.checks.aoDaemon.pid } else { $null } }
    sessions      = $sessions
    deployment    = $deployment
    recovery      = $recovery
    resources     = [ordered]@{
        diskFreeGB   = if ($health -and $health.checks.disk.system) { $health.checks.disk.system.freeGB } else { $null }
        diskTotalGB  = if ($health -and $health.checks.disk.system) { $health.checks.disk.system.totalGB } else { $null }
        diskState    = if ($health -and $health.checks.disk.system) { $health.checks.disk.system.state } else { $null }
        memoryFreeMB = if ($health -and $health.checks.memory) { $health.checks.memory.freeMB } else { $null }
        memoryTotalMB = if ($health -and $health.checks.memory) { $health.checks.memory.totalMB } else { $null }
        memoryUsedPercent = if ($health -and $health.checks.memory) { $health.checks.memory.usedPercent } else { $null }
    }
    tunnel        = [ordered]@{
        engineProcesses = if ($health -and $health.checks.tunnel) { @($health.checks.tunnel.engineProcesses).Count } else { $null }
        other           = if ($health -and $health.checks.tunnel) { @($health.checks.tunnel.otherCloudflared).Count } else { $null }
    }
    blockers      = $blockers
    gameProgress  = @($gameProgress)
    ctoDecisions  = @($ctoDecisions)
    codexBudget   = $codexBudget
    stalls        = $stalls
    recoveredFailures = @($recoveredFailures)
    stateFiles    = [ordered]@{ health = $healthPath; watchdog = $watchdogPath; deploy = $deployPath; supervisor = $supervisorPath; stallCheck = $stallCheckPath; reliabilityLog = $reliabilityLogPath }
}

# -------------------------------------------------------------- markdown
$lines = @()
$lines += "# ENGINE FAILURE LAB — infrastructure report ($reportDay)"
$lines += ''
$lines += "Generated: $($generatedUtc.ToString('yyyy-MM-dd HH:mm:ss')) UTC on $($env:COMPUTERNAME) · health refresh: $healthRefresh"
$lines += ''
$lines += '## Status'
$lines += ''
$lines += '| Item | Value |'
$lines += '| --- | --- |'
$lines += "| Overall | **$overall** |"
$lines += "| Local origin ($LocalPort) | $(if ($localOk) { 'OK' } else { 'DOWN' }) $(if ($report.local.statusCode) { "(HTTP $($report.local.statusCode))" } else { '' }) |"
$lines += "| Public site | $(if ($publicOk) { 'OK' } else { 'DOWN' }) $(if ($report.public.statusCode) { "(HTTP $($report.public.statusCode))" } else { '' }) $PublicUrl |"
$lines += "| AO daemon | $(if ($aoOk) { "ready (pid $($report.aoDaemon.pid))" } else { 'not ready' }) |"
$lines += "| Deployed commit | $($deployment.deployedCommit) |"
$lines += "| Deploy status | $($deployment.status) at $($deployment.deployedAtUtc) |"
$lines += "| Last deploy attempt | $($deployment.lastOutcome) at $($deployment.lastAttemptUtc) |"
$lines += "| Last deploy error | $(if ($deployment.lastError) { $deployment.lastError } else { 'none' }) |"
$lines += "| Release path | $($deployment.releasePath) |"
$lines += "| Parked live backup | $($deployment.liveBackupPath) |"
$lines += "| Previous release | $($deployment.previousCommit) — $($deployment.previousReleasePath) |"
$lines += "| Disk free | $($report.resources.diskFreeGB) GB of $($report.resources.diskTotalGB) GB ($($report.resources.diskState)) |"
$lines += "| Memory free | $(Format-Bytes -Megabytes ([double]$report.resources.memoryFreeMB)) of $(Format-Bytes -Megabytes ([double]$report.resources.memoryTotalMB)) ($($report.resources.memoryUsedPercent)% used) |"
$lines += "| Engine tunnel processes | $($report.tunnel.engineProcesses) (other cloudflared: $($report.tunnel.other)) |"
$lines += "| Codex CTO budget used | $($codexBudget.totalUsed)/$($codexBudget.totalLimit) (strategy $($codexBudget.strategyUsed)/$($codexBudget.strategyLimit), emergency $($codexBudget.emergencyUsed)/$($codexBudget.emergencyLimit)) |"
$lines += "| Detected stalls | $(if ($stalls.available) { "$($stalls.stalledCount) of $($stalls.activeCount) active tasks" } else { 'stall check not run yet' }) |"
$lines += "| Recovered failures | $($recoveredFailures.Count) |"
$lines += ''
$lines += '## Watchdog'
$lines += ''
$lines += "- Recoveries total: $($recovery.total) (last 24h: $($recovery.last24h))"
$lines += "- Last recovery: $($recovery.lastRecoveryUtc) -> $($recovery.lastOutcome)"
$lines += "- Last healthy: $($recovery.lastHealthyUtc); consecutive failures: $($recovery.consecutiveFailures)"
$lines += "- Quarantine: $(if ($recovery.quarantinedUntilUtc) { $recovery.quarantinedUntilUtc } else { 'none' })"
$lines += ''
$lines += '## AO sessions'
$lines += ''
if ($sessions.available) {
    $lines += "- Total: $($sessions.total) · working: $($sessions.working) · idle: $($sessions.idle) · terminated: $($sessions.terminated)"
    foreach ($session in $sessions.active) {
        $lines += "- ``$($session.id)`` $($session.role) — $($session.status) ($($session.branch))"
    }
} else {
    $lines += "- unavailable: $($sessions.error)"
}
$lines += ''
$lines += '## Real game progress'
$lines += ''
if ($gameProgress.Count -eq 0) {
    $lines += '- no finished task recorded'
} else {
    foreach ($item in $gameProgress) {
        $pr = if ($item.pullRequest) { " PR #$($item.pullRequest)" } else { '' }
        $lines += "- **$($item.id)** ($($item.status)$pr) - $($item.summary)"
        $lines += "  - what changed in the game: $($item.impact)"
    }
}
$lines += ''
$lines += '## CTO decisions'
$lines += ''
if ($ctoDecisions.Count -eq 0) {
    $lines += '- no Codex/CTO invocation recorded'
} else {
    foreach ($item in $ctoDecisions) {
        $lines += "- $($item.atUtc) - task $($item.taskId) - mode **$($item.mode)**"
        $lines += "  - question: $($item.question)"
        $lines += "  - decision: $($item.decision)"
        if ($item.artifact) { $lines += "  - artifact: $($item.artifact)" }
    }
}
$lines += ''
$lines += '## Codex invocations used'
$lines += ''
$lines += "- total: $($codexBudget.totalUsed) used of $($codexBudget.totalLimit) - remaining $($codexBudget.totalRemaining)"
$lines += "- strategy: $($codexBudget.strategyUsed) used of $($codexBudget.strategyLimit) - remaining $($codexBudget.strategyRemaining)"
$lines += "- emergency: $($codexBudget.emergencyUsed) used of $($codexBudget.emergencyLimit) - remaining $($codexBudget.emergencyRemaining)"
$lines += "- window: rolling $($codexBudget.windowHours) h, started $($codexBudget.windowStartUtc)"
$lines += "- stored counter codex.usedInCurrent24h: $($codexBudget.storedUsedInCurrent24h); escalation enabled: $($codexBudget.escalationEnabled)"
$lines += ''
$lines += '## Detected stalls'
$lines += ''
if (-not $stalls.available) {
    $lines += "- stall check has not run yet (expected at ``$stallCheckPath``)"
} elseif ($stalls.detected.Count -eq 0) {
    $lines += "- no ACTIVE task (last run $($stalls.generatedAtUtc), threshold $($stalls.stallHours) h)"
} else {
    foreach ($item in $stalls.detected) {
        $flag = if ($item.stalled) { 'STALLED' } else { 'ok' }
        $lines += "- **$($item.id)** ($($item.owner), $($item.branch)) - $($item.hours) h since the last substantive artefact [$flag]"
        $lines += "  - cause: $($item.cause)"
        $lines += "  - resolution: $($item.resolution)"
    }
}
if ($stalls.resolved.Count -gt 0) {
    foreach ($item in $stalls.resolved) {
        $lines += "- **$($item.id)** - previously stalled, now resolved: $($item.resolution)"
    }
}
$lines += ''
$lines += '## Recovered failures'
$lines += ''
if ($recoveredFailures.Count -eq 0) {
    $lines += '- none recorded'
} else {
    foreach ($item in $recoveredFailures) {
        $lines += "- $($item.atUtc) - $($item.incident) [$($item.severity)]"
        $lines += "  - cause: $($item.cause)"
        $lines += "  - recovery action: $($item.recoveryAction)"
        $lines += "  - verification: $($item.verification)"
        $lines += "  - source: $($item.source)"
    }
}
$lines += ''
$lines += '## Blockers'
$lines += ''
if ($blockers.Count -eq 0) {
    $lines += '- none'
} else {
    foreach ($blocker in $blockers) { $lines += "- $blocker" }
}
$lines += ''
$lines += '## Evidence'
$lines += ''
$lines += "- Health snapshot: ``$healthPath``"
$lines += "- Watchdog state: ``$watchdogPath``"
$lines += "- Deploy state: ``$deployPath``"
$lines += "- Supervisor state: ``$supervisorPath``"
$lines += "- Stall check: ``$stallCheckPath``"
$lines += "- Reliability log: ``$reliabilityLogPath``"
$lines += "- Logs: ``$logsRoot``"
$lines += '- Generated by `ops/daily-report.ps1` (deterministic, no AI calls).'

New-Item -ItemType Directory -Path $reportsRoot -Force | Out-Null
$markdown = ($lines -join "`n") + "`n"
$json = $report | ConvertTo-Json -Depth 8
$dayMd = Join-Path $reportsRoot "daily-$reportDay.md"
$dayJson = Join-Path $reportsRoot "daily-$reportDay.json"
Set-Content -LiteralPath $dayMd -Value $markdown -Encoding UTF8
Set-Content -LiteralPath $dayJson -Value $json -Encoding UTF8
Copy-Item -LiteralPath $dayMd -Destination (Join-Path $reportsRoot 'latest.md') -Force
Copy-Item -LiteralPath $dayJson -Destination (Join-Path $reportsRoot 'latest.json') -Force

Write-Output "report: $dayMd"
Write-Output "json:   $dayJson"
Write-Output "overall=$overall local=$localOk public=$publicOk blockers=$($blockers.Count)"

if ($blockers.Count -gt 0) { exit 1 }
exit 0
