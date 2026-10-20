<#
    Shared helpers for ops/deploy.ps1 and ops/rollback.ps1.

    Everything that touches the live `dist/` directory lives here once, so
    deploy and rollback cannot drift apart. The helpers are pure functions plus
    the directory-switch primitives; orchestration, exit codes and state
    transitions stay in the calling script.

    The live directory is the one served by the existing http-server origin on
    127.0.0.1:4173. Switching is done by renaming sibling directories on the
    same volume (the closest thing to an atomic switch on Windows). No helper
    starts, restarts or creates a Cloudflare tunnel.
#>

function New-DeployFailure {
    param([string]$Message)
    return [System.InvalidOperationException]::new($Message)
}

function Test-SiteTitle {
    <# Returns @{ok; statusCode; titleMatch; error} for one HTTP probe. #>
    param([string]$Url, [int]$TimeoutSec, [string]$ExpectedTitle)

    $result = [ordered]@{ ok = $false; url = $Url; statusCode = $null; titleMatch = $false; error = $null }
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSec
        $result.statusCode = [int]$response.StatusCode
        $result.titleMatch = ($response.Content -match [regex]::Escape($ExpectedTitle))
        $result.ok = ($result.statusCode -eq 200 -and $result.titleMatch)
    } catch {
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $result.statusCode = [int]$_.Exception.Response.StatusCode
        }
        $result.error = $_.Exception.Message
    }
    return $result
}

function Wait-ForPublicSite {
    param([string]$Url, [string]$ExpectedTitle, [int]$Attempts, [int]$TimeoutSec)

    $last = $null
    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        $last = Test-SiteTitle -Url $Url -TimeoutSec $TimeoutSec -ExpectedTitle $ExpectedTitle
        if ($last.ok) { return $last }
        Start-Sleep -Seconds 3
    }
    return $last
}

function Test-LocalOrigin {
    param([int]$LocalPort, [string]$ExpectedTitle)

    $listener = Get-NetTCPConnection -State Listen -LocalPort $LocalPort -ErrorAction SilentlyContinue
    if (!$listener) {
        return [ordered]@{ ok = $false; listener = $false; statusCode = $null; titleMatch = $false; error = "no listener on port $LocalPort" }
    }
    $check = Test-SiteTitle -Url "http://127.0.0.1:$LocalPort/" -TimeoutSec 8 -ExpectedTitle $ExpectedTitle
    $check.listener = $true
    return $check
}

function Get-ReleaseMarker {
    <#
        The marker of a release: the local assets its index.html references.
        Vite hashes the asset names, so the marker changes with every build and
        identifies the release that must be live.
    #>
    param([string]$Path)

    if (!$Path) { return @() }
    $indexPath = Join-Path $Path 'index.html'
    if (!(Test-Path -LiteralPath $indexPath)) { return @() }
    $html = Get-Content -LiteralPath $indexPath -Raw
    return @([regex]::Matches($html, '(?:src|href)="(\./[^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
}

function Test-ServedRelease {
    <#
        Probes the local origin and answers three questions at once:
          * is the origin still LISTENING on the port?
          * does it answer 200 with the expected title?
          * does it serve the release that must be live (marker match)?
        The marker check is what catches an origin that is still up but serves
        the previous release.

        The HTTP probe runs first: a served page proves the origin is
        listening. The (comparatively expensive) port lookup only runs when
        the probe failed, to tell "dead" from "listening but not answering".
    #>
    param([string]$Url, [int]$LocalPort, [string]$ExpectedTitle, [string[]]$Marker, [int]$TimeoutSec = 8)

    $result = [ordered]@{
        ok = $false; url = $Url; listening = $false; statusCode = $null
        titleMatch = $false; markerMatch = $false; error = $null
    }

    $check = Test-SiteTitle -Url $Url -TimeoutSec $TimeoutSec -ExpectedTitle $ExpectedTitle
    $result.statusCode = $check.statusCode
    $result.titleMatch = [bool]$check.titleMatch
    $result.error = $check.error

    if ($check.ok) {
        $result.listening = $true
        if ($Marker -and $Marker.Count -gt 0) {
            try {
                $page = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSec
                $served = @([regex]::Matches($page.Content, '(?:src|href)="(\./[^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
                $missing = @($Marker | Where-Object { $served -notcontains $_ })
                $result.markerMatch = ($missing.Count -eq 0)
                if (!$result.markerMatch) {
                    $result.error = "the origin does not serve the expected release (missing: $($missing -join ', '))"
                }
            } catch {
                $result.error = $_.Exception.Message
            }
        } else {
            $result.markerMatch = $true
        }
        $result.ok = ($result.statusCode -eq 200 -and $result.titleMatch -and $result.markerMatch)
        return $result
    }

    # The probe failed: find out whether anything is still bound to the port.
    $listener = Get-NetTCPConnection -State Listen -LocalPort $LocalPort -ErrorAction SilentlyContinue
    $result.listening = [bool]$listener
    if (!$result.listening) {
        $result.error = if ($result.error) { $result.error } else { "no listener on port $LocalPort" }
    }
    return $result
}

function Wait-ServedRelease {
    <#
        Probes the origin until it serves the expected release or the attempts
        are used up. Used after a restart, when the server needs a moment.
    #>
    param([string]$Url, [int]$LocalPort, [string]$ExpectedTitle, [string[]]$Marker, [int]$Attempts = 15, [int]$IntervalSec = 3, [int]$TimeoutSec = 8)

    $last = $null
    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        $last = Test-ServedRelease -Url $Url -LocalPort $LocalPort -ExpectedTitle $ExpectedTitle -Marker $Marker -TimeoutSec $TimeoutSec
        if ($last.ok) { return $last }
        Start-Sleep -Seconds $IntervalSec
    }
    return $last
}

function Test-ReleaseDir {
    <#
        Validates a release directory: index.html exists, carries the expected
        title, every relative asset referenced by the HTML exists, and the
        release holds more than a trivial number of files.
    #>
    param([string]$Path, [string]$ExpectedTitle)

    $result = [ordered]@{ ok = $false; path = $Path; fileCount = 0; referenced = 0; missing = @(); errors = @() }
    if (!$Path -or !(Test-Path -LiteralPath $Path)) { $result.errors += "release directory missing: $Path"; return $result }
    $indexPath = Join-Path $Path 'index.html'
    if (!(Test-Path -LiteralPath $indexPath)) { $result.errors += 'index.html missing'; return $result }
    $html = Get-Content -LiteralPath $indexPath -Raw
    if ($html -notmatch [regex]::Escape($ExpectedTitle)) { $result.errors += 'index.html title mismatch' }
    $result.fileCount = @(Get-ChildItem -LiteralPath $Path -Recurse -File -ErrorAction SilentlyContinue).Count
    if ($result.fileCount -lt 3) { $result.errors += "release has only $($result.fileCount) file(s)" }
    $refs = @([regex]::Matches($html, '(?:src|href)="(\./[^"]+)"') | ForEach-Object { $_.Groups[1].Value })
    $result.referenced = $refs.Count
    if ($refs.Count -lt 1) { $result.errors += 'index.html references no local assets' }
    foreach ($reference in $refs) {
        $relative = $reference.Substring(2) -replace '/', '\'
        if (!(Test-Path -LiteralPath (Join-Path $Path $relative))) { $result.missing += $reference }
    }
    if ($result.missing.Count -gt 0) { $result.errors += "missing referenced asset(s): $($result.missing -join ', ')" }
    $result.ok = ($result.errors.Count -eq 0)
    return $result
}

function Copy-Release {
    param([string]$Source, [string]$Destination)

    if (Test-Path -LiteralPath $Destination) { Remove-Item -LiteralPath $Destination -Recurse -Force }
    $parent = Split-Path -Parent $Destination
    if ($parent) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
    Copy-Item -LiteralPath $Source -Destination $Destination -Recurse -Force
}

function Invoke-DistSwitch {
    <#
        Live directory switch:
            <repo>\dist       ->  <BackupRoot>\dist-live-backup-<stamp>
            <repo>\dist.next  ->  <repo>\dist

        The parked live backup lives OUTSIDE the repository, under the runtime
        state directory, so a deploy never leaves anything behind in the
        checkout (an untracked directory in the checkout is a trap: it can be
        committed, and it is easy to delete by accident). Both directories are
        on the same volume, so the moves are renames, not copies.

        Returns the parked backup path so the caller can restore or record it.
        Throws with the exact OS message when a move is refused.
    #>
    param([string]$Repo, [string]$Stage, [string]$Live, [string]$Stamp, [string]$BackupRoot)

    if (!(Test-Path -LiteralPath $Stage)) { throw (New-DeployFailure "staged directory missing: $Stage") }
    if (!$BackupRoot) { throw (New-DeployFailure "the live backup root must be given") }
    if (!(Test-Path -LiteralPath $BackupRoot)) { New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null }
    $backup = Join-Path $BackupRoot "dist-live-backup-$Stamp"
    # A pre-existing directory of that name is NOT removed: the deploy may only
    # ever remove the exact backup path it created in the current run. The
    # name carries this run's timestamp, so a collision means something else
    # owns that path - and it is reported instead of deleted.
    if (Test-Path -LiteralPath $backup) {
        throw (New-DeployFailure "the live backup path already exists and is not this run's to remove: $backup")
    }
    $parked = $false
    if (Test-Path -LiteralPath $Live) {
        try {
            Move-Item -LiteralPath $Live -Destination $backup -ErrorAction Stop
            $parked = $true
        } catch {
            throw (New-DeployFailure "could not park the live dist directory: $($_.Exception.Message)")
        }
    }
    try {
        Rename-Item -LiteralPath $Stage -NewName (Split-Path -Leaf $Live) -ErrorAction Stop
    } catch {
        $errorText = $_.Exception.Message
        if ($parked) {
            try { Move-Item -LiteralPath $backup -Destination $Live -ErrorAction Stop } catch { }
        }
        throw (New-DeployFailure "could not promote the staged release: $errorText")
    }
    return $backup
}

function Restore-DistBackup {
    <#
        Puts the parked live directory back in place. The failed attempt is
        parked next to the backups (outside the repository) only for the
        duration of the move and then removed: its content is already archived
        under releases\, and the checkout must be left clean.
    #>
    param([string]$Repo, [string]$Live, [string]$Backup, [string]$Stamp, [string]$BackupRoot)

    if (!(Test-Path -LiteralPath $Backup)) { throw (New-DeployFailure "no backup to restore from: $Backup") }
    $failed = $null
    if (Test-Path -LiteralPath $Live) {
        if (!$BackupRoot) { $BackupRoot = Split-Path -Parent $Backup }
        $failed = Join-Path $BackupRoot "dist-failed-$Stamp"
        if (Test-Path -LiteralPath $failed) { Remove-Item -LiteralPath $failed -Recurse -Force }
        Move-Item -LiteralPath $Live -Destination $failed -ErrorAction Stop
    }
    Move-Item -LiteralPath $Backup -Destination $Live -ErrorAction Stop
    if ($failed -and (Test-Path -LiteralPath $failed)) {
        try { Remove-Item -LiteralPath $failed -Recurse -Force } catch { }
    }
    return $failed
}

function Write-DeployLog {
    param([string]$LogPath, [hashtable]$Event)

    $directory = Split-Path -Parent $LogPath
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $Event['timestampUtc'] = (Get-Date).ToUniversalTime().ToString('o')
    $Event['host'] = $env:COMPUTERNAME
    Add-Content -LiteralPath $LogPath -Value ($Event | ConvertTo-Json -Depth 6 -Compress) -Encoding UTF8
}

function Get-ForeignLiveBackups {
    <#
        Pre-existing "dist.live-backup-*" directories in the repository root.
        They belong to earlier runs (or to an operator) and are NEVER removed by
        a deploy: they are reported instead.
    #>
    param([string]$Repo)

    $found = @()
    if (!$Repo -or !(Test-Path -LiteralPath $Repo)) { return $found }
    foreach ($directory in (Get-ChildItem -LiteralPath $Repo -Directory -Filter 'dist.live-backup-*' -ErrorAction SilentlyContinue)) {
        $found += [ordered]@{ path = $directory.FullName; files = @(Get-ChildItem -LiteralPath $directory.FullName -Recurse -File -ErrorAction SilentlyContinue).Count }
    }
    return $found
}

function Repair-DeployStateHistory {
    <#
        Migrates the history entries that were written before the attempt and
        the active release were separated. Those entries wrote
        "deploy_failed" into the history although the active release stayed
        live and kept serving, so an operator would read a stale failure as a
        broken deployment.

        The migrated entries keep their place in the history, describe the
        attempt in lastOutcome / lastError and carry the status of the active
        release.
    #>
    param($State, [string]$DeployLogPath)

    if (-not $State -or -not $State.history) { return 0 }
    $logEvents = @()
    if ($DeployLogPath -and (Test-Path -LiteralPath $DeployLogPath)) {
        foreach ($line in (Get-Content -LiteralPath $DeployLogPath -ErrorAction SilentlyContinue)) {
            if (-not $line) { continue }
            try { $logEvents += ($line | ConvertFrom-Json) } catch { }
        }
    }

    $migrated = 0
    foreach ($entry in @($State.history)) {
        if (-not $entry) { continue }
        if (-not ($entry.PSObject.Properties.Name -contains 'status')) { continue }
        if ("$($entry.status)" -ne 'deploy_failed') { continue }
        $hasOutcome = ($entry.PSObject.Properties.Name -contains 'lastOutcome')
        $legacyText = 'a legacy entry: the attempt failed, the active release stayed live'
        if ($hasOutcome -and "$($entry.lastError)" -ne $legacyText) { continue }

        # the reason the attempt failed, as the deploy log recorded it
        $reason = $legacyText
        if ($entry.PSObject.Properties.Name -contains 'atUtc' -and $entry.atUtc) {
            foreach ($event in $logEvents) {
                if (-not ($event.PSObject.Properties.Name -contains 'timestampUtc')) { continue }
                if (-not ($event.PSObject.Properties.Name -contains 'event')) { continue }
                if ("$($event.event)" -notmatch 'deploy-(refused|error|failed)') { continue }
                $delta = [math]::Abs((([datetime]::Parse("$($event.timestampUtc)").ToUniversalTime()) - ([datetime]::Parse("$($entry.atUtc)").ToUniversalTime())).TotalSeconds)
                if ($delta -gt 2) { continue }
                if ($event.PSObject.Properties.Name -contains 'error' -and $event.error) { $reason = "$($event.error)" }
                elseif ($event.PSObject.Properties.Name -contains 'reason' -and $event.reason) { $reason = "$($event.reason)" }
                elseif ($event.PSObject.Properties.Name -contains 'errors' -and $event.errors) { $reason = (@($event.errors) -join '; ') }
                break
            }
        }

        $entry.status = $State.status
        $entry | Add-Member -NotePropertyName 'lastOutcome' -NotePropertyValue 'failed' -Force
        $entry | Add-Member -NotePropertyName 'lastError' -NotePropertyValue $reason -Force
        $migrated++
    }
    return $migrated
}

function New-DefaultDeployState {
    return [ordered]@{
        schema               = 1
        status               = 'unknown'
        deployedCommit       = $null
        deployedAtUtc        = $null
        releasePath          = $null
        liveBackupPath       = $null
        previousReleasePath  = $null
        previousCommit       = $null
        previousReleaseAtUtc = $null
        lastAction           = $null
        lastAttempt          = $null
        lastError            = $null
        history              = @()
    }
}

function Read-DeployState {
    param([string]$StatePath)

    if (!(Test-Path -LiteralPath $StatePath)) { return New-DefaultDeployState }
    try {
        $raw = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
        return [ordered]@{
            schema               = 1
            status               = $raw.status
            deployedCommit       = $raw.deployedCommit
            deployedAtUtc        = $raw.deployedAtUtc
            releasePath          = $raw.releasePath
            liveBackupPath       = if ($raw.PSObject.Properties.Name -contains 'liveBackupPath') { $raw.liveBackupPath } else { $null }
            previousReleasePath  = $raw.previousReleasePath
            previousCommit       = $raw.previousCommit
            previousReleaseAtUtc = $raw.previousReleaseAtUtc
            lastAction           = $raw.lastAction
            lastAttempt          = if ($raw.PSObject.Properties.Name -contains 'lastAttempt') { $raw.lastAttempt } else { $null }
            lastError            = if ($raw.PSObject.Properties.Name -contains 'lastError') { $raw.lastError } else { $null }
            history              = @($raw.history)
        }
    } catch {
        return New-DefaultDeployState
    }
}

function Save-DeployState {
    param($State, [string]$StatePath, [string]$Action)

    $directory = Split-Path -Parent $StatePath
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $State.lastAction = $Action
    $State.history = @(@($State.history) + @([ordered]@{
                action              = $Action
                atUtc               = (Get-Date).ToUniversalTime().ToString('o')
                commit              = $State.deployedCommit
                releasePath         = $State.releasePath
                liveBackupPath      = $State.liveBackupPath
                previousReleasePath = $State.previousReleasePath
                status              = $State.status
                lastOutcome         = if ($State.lastAttempt -and ($State.lastAttempt.PSObject.Properties.Name -contains 'outcome')) { $State.lastAttempt.outcome } else { $null }
                lastError           = $State.lastError
            }) | Select-Object -Last 50)
    $tmp = "$StatePath.tmp"
    Set-Content -LiteralPath $tmp -Value ($State | ConvertTo-Json -Depth 8) -Encoding UTF8
    Move-Item -LiteralPath $tmp -Destination $StatePath -Force
}

function Invoke-Git {
    param([string]$RepoPath, [string[]]$GitArgs)

    # Git writes progress ("Preparing worktree...") to stderr; keep the caller's
    # ErrorActionPreference out of it and judge success by the exit code only.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & git -C $RepoPath @GitArgs 2>&1
    } finally {
        $ErrorActionPreference = $previous
    }
    if ($LASTEXITCODE -ne 0) { throw (New-DeployFailure "git $($GitArgs -join ' ') failed ($LASTEXITCODE): $output") }
    return $output
}
