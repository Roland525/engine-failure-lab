<#
.SYNOPSIS
    Bounded AO session/workspace cleanup for ENGINE FAILURE LAB project.

.DESCRIPTION
    Uses the AO CLI to reclaim terminated sessions' worktrees. Only reclaims
    sessions that are terminated (not active), skips worktrees with uncommitted
    changes, and preserves all branch refs. Runs as a scheduled task from the
    stable ops path.

    Safety:
      - Only calls `ao session cleanup` which targets terminated sessions
      - AO daemon skips dirty worktrees automatically
      - Branch refs are never deleted by AO cleanup
      - Supports -DryRun for preview
      - Logs every action to JSONL log

.PARAMETER DryRun
    Preview only, no actual cleanup performed.

.PARAMETER MaxRuns
    Maximum number of cleanup cycles to run in one invocation (default 1).
    Each cycle calls AO cleanup once.

.PARAMETER KeepNewest
    Optional: preserve the N newest terminated sessions (not implemented in AO CLI,
    logged as a note if provided).

.NOTES
    Requires AO CLI on PATH. Logs to C:\Users\super\.engine-failure-lab\logs\cleanup.jsonl
#>
[CmdletBinding()]
param(
    [switch]$DryRun,
    [int]$MaxRuns = 1,
    [int]$KeepNewest,
    [string]$LogPath = "C:\Users\super\.engine-failure-lab\logs\cleanup.jsonl",
    [string]$ProjectId = "enginedurability",
    [string]$StateDir,
    [string]$RepoRoot
)

# Suppress all non-essential output streams for clean scheduled-task exit code
$ProgressPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'
$DebugPreference = 'SilentlyContinue'
$ErrorActionPreference = 'Stop'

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
    # Use Write-Host to stdout (not Write-Output which goes to pipeline)
    Write-Host "[$Level] $Message"
}

# Ensure log directory exists
$logDir = Split-Path -Parent $LogPath
if (!(Test-Path -LiteralPath $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

Write-Log "info" "Cleanup started" @{ dryRun = $DryRun; maxRuns = $MaxRuns; keepNewest = $KeepNewest }

if ($KeepNewest) {
    Write-Log "warning" "KeepNewest parameter noted but AO CLI does not support it; relying on AO's default safety (only reclaims terminated, skips dirty)" @{ keepNewest = $KeepNewest }
}

# Resolve ao.exe path (works in scheduled task context where PATH may differ)
[string]$aoExePath = $null
$aoExe = (Get-Command ao.exe -ErrorAction SilentlyContinue)
if ($aoExe) {
    $aoExePath = $aoExe.Source
} else {
    Write-Log "warning" "ao.exe not on PATH, trying known locations"
    $candidates = @(
        "C:\Users\super\AppData\Local\Programs\agent-orchestrator\resources\daemon\ao.exe",
        "C:\Program Files\agent-orchestrator\resources\daemon\ao.exe",
        "C:\Program Files (x86)\agent-orchestrator\resources\daemon\ao.exe"
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) {
            Write-Log "info" "Found ao.exe at candidate path" @{ path = $c }
            $aoExePath = $c
            break
        }
    }
}
if (-not $aoExePath) {
    Write-Log "error" "ao.exe not found on PATH or in known locations"
    exit 1
}
Write-Log "info" "AO CLI found" @{ path = $aoExePath }

for ($i = 1; $i -le $MaxRuns; $i++) {
    Write-Log "info" "Starting cleanup run" @{ run = $i; maxRuns = $MaxRuns }

    $args = @("session", "cleanup", "-p", $ProjectId)
    if ($DryRun) { $args += "--dry-run" } else { $args += "-y" }

    Write-Log "info" "Invoking AO cleanup" @{ arguments = $args }

    try {
        # Use Start-Process for full stream control, suppress progress from subprocess
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $aoExePath
        $psi.Arguments = ($args -join ' ')
        $psi.RedirectStandardOutput = $true
        $psi.RedirectStandardError = $true
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        $proc = [System.Diagnostics.Process]::Start($psi)
        $stdout = $proc.StandardOutput.ReadToEnd()
        $stderr = $proc.StandardError.ReadToEnd()
        $proc.WaitForExit()
        $exitCode = $proc.ExitCode
        $output = $stdout + "`n" + $stderr

        $cleanedSessions = @()
        $skippedSessions = @()

        # Parse output for cleaned/skipped sessions
        foreach ($line in $output -split "`r?`n") {
            $line = $line.Trim()
            if ($line -match '^\s*(Would clean|Cleaned)\s+(\S+)') {
                $action = $matches[1]
                $session = $matches[2]
                if ($action -eq 'Would clean') {
                    $cleanedSessions += $session
                } else {
                    $cleanedSessions += $session
                }
            } elseif ($line -match 'skipped|dirty|uncommitted') {
                $skippedSessions += $line
            }
        }

        $result = @{
            run          = $i
            exitCode     = $exitCode
            dryRun       = $DryRun
            outputLines  = $output.Trim().Split("`r`n").Count
            cleanedCount = $cleanedSessions.Count
            cleanedList  = $cleanedSessions
            skippedCount = $skippedSessions.Count
            skippedList  = $skippedSessions
        }

        Write-Log "info" "Cleanup run completed" $result

        if ($exitCode -ne 0) {
            Write-Log "warning" "AO cleanup returned non-zero exit code" @{ exitCode = $exitCode; output = $output }
        }

        # Small delay between runs if multiple
        if ($i -lt $MaxRuns) {
            Start-Sleep -Seconds 2
        }
    }
    catch {
        Write-Log "error" "Exception during cleanup run" @{ run = $i; error = $_.Exception.Message }
        if (!$DryRun) { exit 1 }
    }
}

Write-Log "info" "Cleanup finished" @{ dryRun = $DryRun; totalRuns = $MaxRuns }
exit 0