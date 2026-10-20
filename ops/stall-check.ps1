<#
.SYNOPSIS
    Deterministic stall check for the ENGINE FAILURE LAB autonomous loop.

.DESCRIPTION
    The policy requires a stall to be detected objectively: an ACTIVE task that
    shows no substantial progress for more than -StallHours (default 4 h).
    Commits, messages, test counts and hours worked are NOT progress.

    For every ACTIVE task in <StateDir>\state\supervisor.json the script
    reports, from durable evidence only:
      * task id, owner, branch, age since the task became ACTIVE
      * hours since the last substantive artefact. A substantive artefact is
          - a new commit on the owner's branch,
          - a new or updated worker report artifact,
          - a changed acceptance-relevant file in the owner's worktree.
      * a STALLED flag when that age exceeds -StallHours
      * a compact "what changed" list (commit SHAs + artifact names) so the
        supervisor can judge whether the work is long-running and useful or stuck.

    The script is read-only against the repository (git is called with
    --no-optional-locks and only for logs/status). It writes exactly two
    files: <StateDir>\state\stall-check.json and <StateDir>\logs\stall-check.jsonl.
    No AI model is called.

.PARAMETER StallHours
    Hours without a substantive artefact after which a task counts as STALLED.

.PARAMETER RepoRoot
    Git repository used to read branch commit timestamps. Defaults to
    $env:ENGINE_LAB_REPO, then C:\Users\super\Desktop\enginedurability, then
    the parent of this ops directory.

.NOTES
    Exit code is always 0: this is an observation tool, not a gate. The daily
    report renders the result as its "detected stalls" section.
#>
[CmdletBinding()]
param(
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [string]$RepoRoot,
    [string]$ProjectId = 'enginedurability',
    [string]$ArtifactsRoot = 'C:\Users\super\.ao\data\artifacts',
    [string]$WorktreesRoot = 'C:\Users\super\.ao\data\worktrees\enginedurability',
    [int]$StallHours = 4,
    [int]$MaxCommits = 5,
    [string[]]$AcceptancePaths = @('src', 'tests', 'scripts', 'docs', 'ops', 'public'),
    [string]$SupervisorStateFile,
    [string]$OutputPath,
    [string]$LogPath,
    [switch]$Json
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$VerbosePreference = 'SilentlyContinue'
$DebugPreference = 'SilentlyContinue'

$startedUtc = (Get-Date).ToUniversalTime()
$script:scriptPath = $PSCommandPath

$stateRoot = Join-Path $StateDir 'state'
$logsRoot = Join-Path $StateDir 'logs'
if (!$SupervisorStateFile) { $SupervisorStateFile = Join-Path $stateRoot 'supervisor.json' }
if (!$OutputPath) { $OutputPath = Join-Path $stateRoot 'stall-check.json' }
if (!$LogPath) { $LogPath = Join-Path $logsRoot 'stall-check.jsonl' }

function Resolve-RepoRoot {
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
    $candidate = Split-Path -Parent (Split-Path -Parent $script:scriptPath)
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'package.json'))) { return (Resolve-Path -LiteralPath $candidate).Path }
    return $null
}

function Invoke-GitRead {
    <#
        Runs a read-only git command. --no-optional-locks keeps git from
        refreshing the index, so the repository is never modified.
    #>
    param([string]$Repo, [string[]]$GitArgs)

    if (!$Repo -or !(Test-Path -LiteralPath $Repo)) { return $null }
    try {
        $output = & git -C $Repo --no-optional-locks @GitArgs 2>$null
        if ($LASTEXITCODE -ne 0) { return $null }
        return $output
    } catch {
        return $null
    }
}

function Get-UtcOrNull {
    param($Value)
    if (!$Value) { return $null }
    try { return ([DateTime]::Parse("$Value").ToUniversalTime()) } catch { return $null }
}

function Get-BranchToken {
    param($Branch)
    if (!$Branch) { return $null }
    $branchName = ("$Branch" -split '\s+')[0].Trim()
    if (!$branchName) { return $null }
    return $branchName
}

function Get-AoExePath {
    $aoExe = (Get-Command ao.exe -ErrorAction SilentlyContinue)
    if ($aoExe) { return $aoExe.Source }
    foreach ($candidate in @(
            (Join-Path $env:LOCALAPPDATA 'Programs\agent-orchestrator\resources\daemon\ao.exe'),
            (Join-Path $env:USERPROFILE '.ao\bin\ao.exe'))) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    return $null
}

function Get-SessionActivity {
    param([string]$SessionId)

    if (!$SessionId) { return $null }
    $exe = Get-AoExePath
    if (-not $exe) { return $null }
    try {
        $raw = (& $exe session get $SessionId --json 2>$null | Out-String)
        if ($LASTEXITCODE -ne 0) { return $null }
        $parsed = $raw | ConvertFrom-Json
        if (-not $parsed.session) { return $null }
        $sess = $parsed.session
        return [ordered]@{
            status             = $sess.status
            isTerminated       = [bool]$sess.isTerminated
            branch             = $sess.branch
            lastActivityAtUtc  = $sess.activity.lastActivityAt
            updatedAtUtc       = $sess.updatedAt
        }
    } catch {
        return $null
    }
}

function Test-AcceptancePath {
    param([string]$Path)
    if (!$Path) { return $false }
    $normalized = ($Path -replace '\\', '/')
    foreach ($root in $AcceptancePaths) {
        if ($normalized -like "$root/*") { return $true }
    }
    return $false
}

# --------------------------------------------------------------- supervisor state
$supervisor = $null
if (Test-Path -LiteralPath $SupervisorStateFile) {
    try { $supervisor = Get-Content -LiteralPath $SupervisorStateFile -Raw | ConvertFrom-Json } catch { $supervisor = $null }
}
if (-not $supervisor) {
    Write-Host "stall-check: supervisor state unavailable at $SupervisorStateFile"
    exit 0
}

$repoRoot = Resolve-RepoRoot -Explicit $RepoRoot
$now = (Get-Date).ToUniversalTime()

$previous = $null
if (Test-Path -LiteralPath $OutputPath) {
    try { $previous = Get-Content -LiteralPath $OutputPath -Raw | ConvertFrom-Json } catch { $previous = $null }
}
$previousById = @{}
if ($previous -and $previous.tasks) {
    foreach ($t in @($previous.tasks)) {
        if ($t.id) { $previousById["$($t.id)"] = $t }
    }
}

$activeTasks = @($supervisor.tasks | Where-Object { $_ -and "$($_.status)" -eq 'ACTIVE' })

$results = @()
foreach ($task in $activeTasks) {
    $taskId = "$($task.id)"
    $owner = "$($task.owner)"
    $ownerSession = if ($task.PSObject.Properties.Name -contains 'ownerSession') { $task.ownerSession } else { $null }
    $branch = Get-BranchToken -Branch $task.branch

    $sessionInfo = Get-SessionActivity -SessionId $ownerSession
    if (-not $branch -and $sessionInfo -and $sessionInfo.branch) { $branch = $sessionInfo.branch }

    $activeSince = Get-UtcOrNull $task.dispatchedAtUtc
    if (-not $activeSince) { $activeSince = Get-UtcOrNull $task.activeSinceUtc }
    if (-not $activeSince) { $activeSince = $now }
    $activeAgeHours = [math]::Round((($now - $activeSince).TotalHours), 2)

    # --- signal 1: commits on the owner's branch -----------------------------
    $commits = @()
    $branchHeadUtc = $null
    if ($branch) {
        $raw = Invoke-GitRead -Repo $repoRoot -GitArgs @('log', "-$MaxCommits", '--format=%h|%cI|%s', $branch)
        if ($raw) {
            foreach ($line in @($raw)) {
                if (!$line) { continue }
                $parts = "$line" -split '\|', 3
                if ($parts.Count -lt 2) { continue }
                $commitUtc = Get-UtcOrNull $parts[1]
                if (-not $commitUtc) { continue }
                $commits += [ordered]@{ sha = $parts[0]; atUtc = $parts[1]; subject = if ($parts.Count -ge 3) { $parts[2] } else { '' } }
                if (-not $branchHeadUtc -or $commitUtc -gt $branchHeadUtc) { $branchHeadUtc = $commitUtc }
            }
        }
    }

    # --- signal 2: worker report artifacts ------------------------------------
    $artifactPaths = @()
    if ($task.PSObject.Properties.Name -contains 'reportArtifact' -and $task.reportArtifact) { $artifactPaths += "$($task.reportArtifact)" }
    if ($ownerSession) {
        $sessionArtifactDir = Join-Path $ArtifactsRoot $ownerSession
        if (Test-Path -LiteralPath $sessionArtifactDir) {
            foreach ($file in (Get-ChildItem -LiteralPath $sessionArtifactDir -Filter '*.md' -File -ErrorAction SilentlyContinue)) {
                $artifactPaths += $file.FullName
            }
        }
    }
    $artifacts = @()
    $artifactUtc = $null
    foreach ($path in ($artifactPaths | Select-Object -Unique)) {
        if (!(Test-Path -LiteralPath $path)) { continue }
        $item = Get-Item -LiteralPath $path
        $artifacts += [ordered]@{ name = $item.Name; path = $item.FullName; atUtc = $item.LastWriteTimeUtc.ToString('o') }
        if (-not $artifactUtc -or $item.LastWriteTimeUtc -gt $artifactUtc) { $artifactUtc = $item.LastWriteTimeUtc }
    }
    # newest first, so artifacts[0] is the artefact the "what changed" list names
    $artifacts = @($artifacts | Sort-Object { [DateTime]::Parse($_.atUtc) } -Descending)

    # --- signal 3: changed acceptance-relevant files in the owner's worktree ---
    $changedFiles = @()
    $changedUtc = $null
    if ($ownerSession) {
        $worktree = Join-Path $WorktreesRoot $ownerSession
        if (Test-Path -LiteralPath $worktree) {
            $raw = Invoke-GitRead -Repo $worktree -GitArgs @('status', '--porcelain')
            foreach ($line in @($raw)) {
                if (!$line) { continue }
                $filePath = "$line".Substring(3).Trim()
                if ($filePath -match ' -> ') { $filePath = ($filePath -split ' -> ')[-1].Trim() }
                $filePath = $filePath.Trim('"')
                if (-not (Test-AcceptancePath -Path $filePath)) { continue }
                $full = Join-Path $worktree $filePath
                $stamp = $null
                if (Test-Path -LiteralPath $full) { $stamp = (Get-Item -LiteralPath $full).LastWriteTimeUtc }
                $changedFiles += [ordered]@{ path = $filePath; atUtc = if ($stamp) { $stamp.ToString('o') } else { $null } }
                if ($stamp -and (-not $changedUtc -or $stamp -gt $changedUtc)) { $changedUtc = $stamp }
            }
            $changedFiles = @($changedFiles | Sort-Object { if ($_.atUtc) { [DateTime]::Parse($_.atUtc) } else { [datetime]::MinValue } } -Descending)
        }
    }

    # --- the last substantive artefact -----------------------------------------
    $signals = @()
    if ($branchHeadUtc) { $signals += [ordered]@{ kind = 'commit'; atUtc = $branchHeadUtc.ToString('o'); detail = if ($commits.Count -gt 0) { $commits[0].sha } else { '' } } }
    if ($artifactUtc) { $signals += [ordered]@{ kind = 'report-artifact'; atUtc = $artifactUtc.ToString('o'); detail = if ($artifacts.Count -gt 0) { $artifacts[0].name } else { '' } } }
    if ($changedUtc) { $signals += [ordered]@{ kind = 'changed-file'; atUtc = $changedUtc.ToString('o'); detail = if ($changedFiles.Count -gt 0) { $changedFiles[0].path } else { '' } } }

    $lastSubstantive = $null
    $lastKind = $null
    $lastDetail = $null
    foreach ($signal in $signals) {
        $stamp = Get-UtcOrNull $signal.atUtc
        if (-not $stamp) { continue }
        if (-not $lastSubstantive -or $stamp -gt $lastSubstantive) {
            $lastSubstantive = $stamp
            $lastKind = $signal.kind
            $lastDetail = $signal.detail
        }
    }

    $hoursSince = if ($lastSubstantive) { [math]::Round((($now - $lastSubstantive).TotalHours), 2) } else { $activeAgeHours }
    $stalled = ($hoursSince -gt $StallHours)

    # --- cause / resolution ----------------------------------------------------
    if (-not $signals.Count) {
        $cause = "No commit, no report artifact and no changed acceptance-relevant file since the task became ACTIVE."
    } else {
        $cause = "Last substantive artefact: $lastKind '$lastDetail' $([math]::Round($hoursSince, 2)) h ago."
    }

    $resolution = 'open - the task is still ACTIVE'
    $wasStalled = $false
    if ($previousById.ContainsKey($taskId)) {
        $wasStalled = [bool]$previousById[$taskId].stalled
    }
    if ($wasStalled -and -not $stalled) {
        $resolution = "recovered - a new substantive artefact appeared after the stall was detected"
    }
    elseif ($stalled) {
        $next = if ($task.PSObject.Properties.Name -contains 'nextStep') { $task.nextStep } else { $null }
        if ($next) { $resolution = "open - next step recorded: $next" }
    }

    $results += [ordered]@{
        id                    = $taskId
        owner                 = $owner
        ownerSession          = $ownerSession
        branch                = $branch
        status                = "$($task.status)"
        priority              = if ($task.PSObject.Properties.Name -contains 'priority') { $task.priority } else { $null }
        summary               = if ($task.PSObject.Properties.Name -contains 'summary') { $task.summary } else { $null }
        activeSinceUtc        = $activeSince.ToString('o')
        activeAgeHours        = $activeAgeHours
        lastSubstantiveUtc    = if ($lastSubstantive) { $lastSubstantive.ToString('o') } else { $null }
        lastSubstantiveKind   = $lastKind
        hoursSinceSubstantive = $hoursSince
        stalled               = $stalled
        cause                 = $cause
        resolution            = $resolution
        evidence              = [ordered]@{
            commits     = @($commits)
            artifacts   = @($artifacts)
            changedFiles = @($changedFiles)
        }
        sessionActivity       = $sessionInfo
    }
}

# --- stalls that were detected earlier and are now resolved -------------------
$resolved = @()
$currentIds = @($results | ForEach-Object { $_.id })
if ($previous -and $previous.tasks) {
    foreach ($t in @($previous.tasks)) {
        if (-not $t.id) { continue }
        if (-not [bool]$t.stalled) { continue }
        if ($currentIds -contains "$($t.id)") {
            $now2 = $results | Where-Object { $_.id -eq "$($t.id)" }
            if ($now2 -and -not [bool]$now2.stalled) { continue }   # handled above
        }
        $task = $supervisor.tasks | Where-Object { "$($_.id)" -eq "$($t.id)" } | Select-Object -First 1
        $resolved += [ordered]@{
            id            = "$($t.id)"
            owner         = "$($t.owner)"
            detectedAtUtc = if ($t.lastSubstantiveUtc) { $t.lastSubstantiveUtc } else { $null }
            hoursStalled  = if ($null -ne $t.hoursSinceSubstantive) { $t.hoursSinceSubstantive } else { $null }
            cause         = "$($t.cause)"
            resolution    = if ($task) { "task left ACTIVE with status '$($task.status)'" } else { 'task is no longer in the supervisor task list' }
        }
    }
}

$stalledCount = @($results | Where-Object { $_.stalled }).Count

$report = [ordered]@{
    schema         = 1
    source         = 'ops/stall-check.ps1'
    generatedAtUtc = $now.ToString('o')
    stallHours     = $StallHours
    repoRoot       = $repoRoot
    activeCount    = $results.Count
    stalledCount   = $stalledCount
    tasks          = @($results)
    resolvedStalls = @($resolved)
}

$outDir = Split-Path -Parent $OutputPath
if ($outDir -and !(Test-Path -LiteralPath $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
$logDir = Split-Path -Parent $LogPath
if ($logDir -and !(Test-Path -LiteralPath $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }

$reportJson = $report | ConvertTo-Json -Depth 12
$tmp = "$OutputPath.tmp"
Set-Content -LiteralPath $tmp -Value $reportJson -Encoding UTF8
Move-Item -LiteralPath $tmp -Destination $OutputPath -Force

$logEntry = [ordered]@{
    timestampUtc = $now.ToString('o')
    level        = 'info'
    message      = 'Stall check'
    project      = $ProjectId
    script       = $script:scriptPath
    extra        = [ordered]@{
        stallHours   = $StallHours
        activeCount  = $results.Count
        stalledCount = $stalledCount
        stalled      = @($results | Where-Object { $_.stalled } | ForEach-Object { $_.id })
        resolved     = @($resolved | ForEach-Object { $_.id })
    }
}
Add-Content -LiteralPath $LogPath -Value ($logEntry | ConvertTo-Json -Depth 8 -Compress) -Encoding UTF8

if ($Json) { Write-Output $reportJson } else {
    Write-Host "Stall check - $($now.ToString('yyyy-MM-ddTHH:mm:ssZ')) (threshold $StallHours h, repo $repoRoot)"
    Write-Host "ACTIVE tasks: $($results.Count)   STALLED: $stalledCount"
    Write-Host ''
    foreach ($r in $results) {
        $flag = if ($r.stalled) { 'STALLED' } else { 'ok' }
        Write-Host ("  {0}  owner={1}  branch={2}  active={3} h  last-substantive={4} h ago  [{5}]" -f $r.id, $r.owner, $r.branch, $r.activeAgeHours, $r.hoursSinceSubstantive, $flag)
        Write-Host ("        cause: {0}" -f $r.cause)
        if ($r.evidence.commits.Count -gt 0) {
            foreach ($c in $r.evidence.commits) { Write-Host ("        commit {0}  {1}  {2}" -f $c.sha, $c.atUtc, $c.subject) }
        }
        if ($r.evidence.artifacts.Count -gt 0) {
            foreach ($a in $r.evidence.artifacts) { Write-Host ("        artifact {0}  {1}" -f $a.name, $a.atUtc) }
        }
        if ($r.evidence.changedFiles.Count -gt 0) {
            foreach ($f in $r.evidence.changedFiles) { Write-Host ("        changed {0}  {1}" -f $f.path, $f.atUtc) }
        }
        Write-Host ("        resolution: {0}" -f $r.resolution)
    }
    if ($resolved.Count -gt 0) {
        Write-Host ''
        Write-Host '  previously stalled, now resolved:'
        foreach ($r in $resolved) { Write-Host ("    {0}  {1}" -f $r.id, $r.resolution) }
    }
    Write-Host ''
    Write-Host "state: $OutputPath"
    Write-Host "log:   $LogPath"
}

exit 0
