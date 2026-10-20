<#
    Shared helper for the durable reliability log (logs\reliability.jsonl).

    One line per recovered failure:

        incident       what happened
        cause          why it happened
        recoveryAction what was done to recover
        verification   how the recovery was proven

    The daily report (ops\daily-report.ps1) renders these lines as its
    "Recovered failures" section, so every writer must use the same field
    names and the same line format: one JSON object per line, append-only.

    No AI model is called and nothing outside the log file is touched.
#>

function Write-ReliabilityEntry {
    param(
        [Parameter(Mandatory = $true)][string]$LogPath,
        [Parameter(Mandatory = $true)][string]$Incident,
        [string]$Cause = '',
        [string]$RecoveryAction = '',
        [string]$Verification = '',
        [string]$Severity = 'recovered',
        [string]$Source = '',
        [string]$Project = 'enginedurability',
        [hashtable]$Extra = @{}
    )

    $entry = [ordered]@{
        timestampUtc   = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
        project        = $Project
        source         = $Source
        incident       = $Incident
        cause          = $Cause
        recoveryAction = $RecoveryAction
        verification   = $Verification
        severity       = $Severity
    }
    if ($Extra -and $Extra.Count -gt 0) { $entry.extra = $Extra }

    try {
        $directory = Split-Path -Parent $LogPath
        if ($directory -and !(Test-Path -LiteralPath $directory)) {
            New-Item -ItemType Directory -Path $directory -Force | Out-Null
        }
        Add-Content -LiteralPath $LogPath -Value ($entry | ConvertTo-Json -Depth 6 -Compress) -Encoding UTF8
    } catch {
        Write-Host "[warning] Could not write the reliability log: $($_.Exception.Message)"
    }
}
