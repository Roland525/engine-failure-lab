<#
.SYNOPSIS
    Registers the ENGINE FAILURE LAB watchdog and health check as current-user
    Windows Scheduled Tasks (no administrator elevation).

.DESCRIPTION
    Registers five tasks in the user's own task folder:

      <TaskPrefix>-Watchdog        every N minutes, at logon and at startup
      <TaskPrefix>-HealthCheck     every N minutes (optional, -SkipHealthCheck to omit)
      <TaskPrefix>-DailyReport     once a day at -DailyReportTime (optional, -SkipDailyReport to omit)
      <TaskPrefix>-SessionCleanup  daily at -SessionCleanupTime and every N minutes (optional, -SkipSessionCleanup to omit)
      <TaskPrefix>-SupervisorTick  every N minutes, at logon (optional, -SkipSupervisorTick to omit)
      <TaskPrefix>-StallCheck      every N minutes, at logon (optional, -SkipStallCheck to omit)

    Both actions run Windows PowerShell 5.1 (powershell.exe) with
    -NoProfile -ExecutionPolicy Bypass and call the versioned scripts in ops/.
    They run as the current user with RunLevel Limited, so no elevation prompt
    and no machine-wide changes are involved.

    Safety:
      * Registers nothing machine-wide and never requests elevation.
      * Does not create a tunnel, hostname or DNS record.
      * Prints no credentials; runtime state stays in <StateDir> outside Git.

.PARAMETER OpsDir
    Directory holding health-check.ps1 and watchdog.ps1. Defaults to the folder
    containing this script.

.PARAMETER RepoRoot
    Production checkout that hosts dist/ and scripts/start-public.ps1.
    Resolution: explicit value, $env:ENGINE_LAB_REPO,
    C:\Users\super\Desktop\enginedurability, then the parent of OpsDir.

.PARAMETER DryRun
    Print the tasks that would be registered, change nothing.

.PARAMETER Uninstall
    Remove the tasks instead of registering them.
#>
[CmdletBinding()]
param(
    [string]$TaskPrefix = 'EngineLab',
    [string]$OpsDir,
    [string]$RepoRoot,
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [int]$WatchdogIntervalMinutes = 5,
    [int]$HealthCheckIntervalMinutes = 15,
    [string]$DailyReportTime = '08:00',
    [string]$SessionCleanupTime = '03:30',
    [int]$SessionCleanupIntervalMinutes = 60,
    [int]$SupervisorTickIntervalMinutes = 15,
    [int]$StallCheckIntervalMinutes = 60,
    [switch]$SkipHealthCheck,
    [switch]$SkipDailyReport,
    [switch]$SkipSessionCleanup,
    [switch]$SkipSupervisorTick,
    [switch]$SkipStallCheck,
    [switch]$Uninstall,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
if (!$OpsDir) { $OpsDir = $PSScriptRoot }
if (!$OpsDir) { throw 'OpsDir could not be resolved; pass -OpsDir explicitly' }
$OpsDir = (Resolve-Path -LiteralPath $OpsDir).Path

function Resolve-EngineRepoRoot {
    param([string]$Explicit, [string]$FallbackOpsDir)

    if ($Explicit) {
        if (Test-Path -LiteralPath (Join-Path $Explicit 'package.json')) { return (Resolve-Path -LiteralPath $Explicit).Path }
        throw "RepoRoot '$Explicit' does not contain package.json"
    }
    if ($env:ENGINE_LAB_REPO -and (Test-Path -LiteralPath (Join-Path $env:ENGINE_LAB_REPO 'package.json'))) {
        return (Resolve-Path -LiteralPath $env:ENGINE_LAB_REPO).Path
    }
    $primary = 'C:\Users\super\Desktop\enginedurability'
    if (Test-Path -LiteralPath (Join-Path $primary 'package.json')) { return (Resolve-Path -LiteralPath $primary).Path }
    $candidate = Split-Path -Parent $FallbackOpsDir
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'package.json'))) { return (Resolve-Path -LiteralPath $candidate).Path }
    return $null
}

$RepoRoot = Resolve-EngineRepoRoot -Explicit $RepoRoot -FallbackOpsDir $OpsDir
$watchdogPath = Join-Path $OpsDir 'watchdog.ps1'
$healthPath = Join-Path $OpsDir 'health-check.ps1'
$dailyReportPath = Join-Path $OpsDir 'daily-report.ps1'
$cleanupPath = Join-Path $OpsDir 'cleanup-sessions.ps1'
$supervisorTickPath = Join-Path $OpsDir 'supervisor-tick.ps1'
$stallCheckPath = Join-Path $OpsDir 'stall-check.ps1'
foreach ($required in @($watchdogPath, $healthPath)) {
    if (!(Test-Path -LiteralPath $required)) { throw "Required script is missing: $required" }
}
if (!$SkipDailyReport -and !(Test-Path -LiteralPath $dailyReportPath)) {
    throw "Daily report script is missing: $dailyReportPath"
}
if (!$SkipSessionCleanup -and !(Test-Path -LiteralPath $cleanupPath)) {
    throw "Cleanup script is missing: $cleanupPath"
}
if (!$SkipSupervisorTick -and !(Test-Path -LiteralPath $supervisorTickPath)) {
    throw "Supervisor tick script is missing: $supervisorTickPath"
}
if (!$SkipStallCheck -and !(Test-Path -LiteralPath $stallCheckPath)) {
    throw "Stall check script is missing: $stallCheckPath"
}

$userId = "$env:USERDOMAIN\$env:USERNAME"
$watchdogTask = "$TaskPrefix-Watchdog"
$healthTask = "$TaskPrefix-HealthCheck"
$dailyReportTask = "$TaskPrefix-DailyReport"
$cleanupTask = "$TaskPrefix-SessionCleanup"
$supervisorTickTask = "$TaskPrefix-SupervisorTick"
$stallCheckTask = "$TaskPrefix-StallCheck"

if ($Uninstall) {
    foreach ($name in @($watchdogTask, $healthTask, $dailyReportTask, $cleanupTask, $supervisorTickTask, $stallCheckTask)) {
        $existing = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
        if ($existing) {
            if ($DryRun) { Write-Output "dry run: would unregister $name" }
            else { Unregister-ScheduledTask -TaskName $name -Confirm:$false; Write-Output "unregistered $name" }
        } else {
            Write-Output "not present: $name"
        }
    }
    exit 0
}

$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
$workingDirectory = if ($RepoRoot) { $RepoRoot } else { $OpsDir }

function New-OpsTaskAction {
    param([string]$ScriptPath, [string]$ExtraArguments)

    $arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$ScriptPath`" -StateDir `"$StateDir`""
    if ($ExtraArguments) { $arguments += " $ExtraArguments" }
    if ($RepoRoot) { $arguments += " -RepoRoot `"$RepoRoot`"" }
    return (New-ScheduledTaskAction -Execute $powershell -Argument $arguments -WorkingDirectory $workingDirectory)
}

function New-OpsTaskSettings {
    return (New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable `
            -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
            -ExecutionTimeLimit (New-TimeSpan -Minutes 10))
}

function New-IntervalTrigger {
    param([int]$Minutes)

    return (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
            -RepetitionInterval (New-TimeSpan -Minutes $Minutes) `
            -RepetitionDuration (New-TimeSpan -Days 3650))
}

function New-DailyTrigger {
    param([string]$TimeOfDay)

    $target = (Get-Date).Date.Add([timespan]::Parse($TimeOfDay))
    if ($target -le (Get-Date)) { $target = $target.AddDays(1) }
    return (New-ScheduledTaskTrigger -Daily -At $target)
}

function Register-OpsTask {
    <#
        Registers one task, degrading gracefully instead of failing:
        * S4U principal first (no stored password); some machines need
          elevation for S4U, so an interactive token is the fallback.
        * an AtStartup trigger needs elevation on a standard user account, so
          the trigger combination is retried without it.
        Returns a summary of what was actually registered.
    #>
    param(
        [string]$Name,
        $Action,
        $BaseTriggers,
        [string]$Description,
        [switch]$IncludeStartup
    )

    $combinations = @()
    if ($IncludeStartup) {
        try {
            $startup = New-ScheduledTaskTrigger -AtStartup
            $combinations += , [ordered]@{ triggers = (@($BaseTriggers) + @($startup)); startup = $true }
        } catch { }
    }
    $combinations += , [ordered]@{ triggers = @($BaseTriggers); startup = $false }

    $attempts = @()
    foreach ($logonType in @('S4U', 'Interactive')) {
        $principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType $logonType -RunLevel Limited
        $settings = New-OpsTaskSettings
        foreach ($combination in $combinations) {
            try {
                Register-ScheduledTask -TaskName $Name -Action $Action -Trigger $combination.triggers `
                    -Settings $settings -Principal $principal -Description $Description -Force -ErrorAction Stop | Out-Null
                return [ordered]@{
                    name            = $Name
                    logonType       = $logonType
                    startupIncluded = $combination.startup
                    startupDenied   = ($IncludeStartup -and !$combination.startup)
                }
            } catch {
                $attempts += "$logonType/startup=$($combination.startup) :: $($_.Exception.Message)"
            }
        }
    }
    throw "Could not register '$Name'. Attempts: $($attempts -join ' | ')"
}

$plan = @(
    [ordered]@{
        Name        = $watchdogTask
        Action      = (New-OpsTaskAction -ScriptPath $watchdogPath -ExtraArguments "-OpsDir `"$OpsDir`"")
        BaseTriggers = @((New-IntervalTrigger -Minutes $WatchdogIntervalMinutes), (New-ScheduledTaskTrigger -AtLogOn -User $userId))
        Description = "Deterministic ENGINE FAILURE LAB hosting watchdog (ops/watchdog.ps1). Recovers the local origin and existing tunnel only; never creates a tunnel and never changes DNS."
        IncludeStartup = $true
    }
)
if (!$SkipHealthCheck) {
    $plan += [ordered]@{
        Name        = $healthTask
        Action      = (New-OpsTaskAction -ScriptPath $healthPath)
        BaseTriggers = @((New-IntervalTrigger -Minutes $HealthCheckIntervalMinutes))
        Description = "Deterministic ENGINE FAILURE LAB hosting health check (ops/health-check.ps1). Writes state to $StateDir; never calls an AI model."
        IncludeStartup = $false
    }
}
if (!$SkipDailyReport) {
    $plan += [ordered]@{
        Name        = $dailyReportTask
        Action      = (New-OpsTaskAction -ScriptPath $dailyReportPath)
        BaseTriggers = @((New-DailyTrigger -TimeOfDay $DailyReportTime))
        Description = "Daily ENGINE FAILURE LAB infrastructure report (ops/daily-report.ps1) at $DailyReportTime. Markdown + JSON under $StateDir\reports; never calls an AI model."
        IncludeStartup = $false
    }
}
if (!$SkipSessionCleanup) {
    $plan += [ordered]@{
        Name        = $cleanupTask
        Action      = (New-OpsTaskAction -ScriptPath $cleanupPath)
        BaseTriggers = @((New-DailyTrigger -TimeOfDay $SessionCleanupTime), (New-IntervalTrigger -Minutes $SessionCleanupIntervalMinutes))
        Description = "Periodic ENGINE FAILURE LAB AO session cleanup (ops/cleanup-sessions.ps1). Reclaims terminated sessions' worktrees; skips active sessions and dirty worktrees; preserves branches. Logs to $StateDir\logs\cleanup.jsonl."
        IncludeStartup = $false
    }
}
if (!$SkipSupervisorTick) {
    $plan += [ordered]@{
        Name        = $supervisorTickTask
        Action      = (New-OpsTaskAction -ScriptPath $supervisorTickPath)
        BaseTriggers = @((New-IntervalTrigger -Minutes $SupervisorTickIntervalMinutes), (New-ScheduledTaskTrigger -AtLogOn -User $userId))
        Description = "Periodic ENGINE FAILURE LAB supervisor tick (ops/supervisor-tick.ps1). Runs health check, spawns AI reconciliation tick only when needed (dispatchEnabled=true, degraded health, or -ForceAiTick). Terminates and reclaims its own tick session. No model call when idle. Logs to $StateDir\logs\supervisor-tick.jsonl."
        IncludeStartup = $true
    }
}

if (!$SkipStallCheck) {
    $plan += [ordered]@{
        Name        = $stallCheckTask
        Action      = (New-OpsTaskAction -ScriptPath $stallCheckPath)
        BaseTriggers = @((New-IntervalTrigger -Minutes $StallCheckIntervalMinutes), (New-ScheduledTaskTrigger -AtLogOn -User $userId))
        Description = "Periodic ENGINE FAILURE LAB stall check (ops/stall-check.ps1). Detects ACTIVE tasks without a substantive artefact for more than -StallHours (default 4 h). Read-only against the repository; writes $StateDir\state\stall-check.json and $StateDir\logs\stall-check.jsonl. No model call."
        IncludeStartup = $false
    }
}

$results = @()
foreach ($item in $plan) {
    if ($DryRun) {
        Write-Output "dry run: would register $($item.Name)"
        Write-Output "  action  : $($item.Action.Execute) $($item.Action.Arguments)"
        Write-Output "  triggers: $(@($item.BaseTriggers).Count) base trigger(s); startup trigger: $($item.IncludeStartup)"
        continue
    }
    $result = Register-OpsTask -Name $item.Name -Action $item.Action -BaseTriggers $item.BaseTriggers `
        -Description $item.Description -IncludeStartup:([bool]$item.IncludeStartup)
    $results += $result
    Write-Output "registered $($result.name) (logonType=$($result.logonType), startupTrigger=$($result.startupIncluded))"
    if ($result.startupDenied) {
        Write-Output "  note: the AtStartup trigger was skipped; Windows requires elevation for it. Coverage is the 5-minute interval plus the AtLogOn trigger."
    }
}

if (!$DryRun) {
    Write-Output ''
    Write-Output 'Verification:'
    foreach ($item in $plan) {
        $task = Get-ScheduledTask -TaskName $item.Name -ErrorAction SilentlyContinue
        if (!$task) { Write-Output "  $($item.Name): MISSING"; continue }
        $info = Get-ScheduledTaskInfo -TaskName $item.Name -ErrorAction SilentlyContinue
        Write-Output "  $($item.Name): state=$($task.State) author=$($task.Author)"
        foreach ($action in $task.Actions) { Write-Output "    exec: $($action.Execute) $($action.Arguments)" }
        Write-Output "    triggers: $(($task.Triggers | ForEach-Object { $_.CimClass.CimClassName }) -join ', ')"
        Write-Output "    principal: $($task.Principal.UserId) logon=$($task.Principal.LogonType) runLevel=$($task.Principal.RunLevel)"
        if ($info) { Write-Output "    lastRunUtc=$($info.LastRunTime) lastResult=$($info.LastTaskResult) nextRunUtc=$($info.NextRunTime)" }
    }
    Write-Output ''
    Write-Output "Runtime state: $StateDir (outside Git). Disable with: Get-ScheduledTask -TaskName '$watchdogTask','$healthTask','$dailyReportTask','$cleanupTask','$supervisorTickTask','$stallCheckTask' | Unregister-ScheduledTask -Confirm:`$false"
}
