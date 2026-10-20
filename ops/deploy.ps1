<#
.SYNOPSIS
    Controlled production deploy for ENGINE FAILURE LAB.

.DESCRIPTION
    Builds a release into a staging directory, validates it, then swaps it into
    the live `dist/` directory served by the existing http-server origin on
    127.0.0.1:4173. The existing Cloudflare tunnel is never restarted for an
    ordinary asset deployment and is never created or recreated.

    Flow (all safety logic lives in ops/lib-deploy.ps1):
      1. Verify the repository and that the tracked tree is clean. No reset, no
         force, no history rewrite; `main` is never checked out or modified.
      2. Build into `<repo>\dist.next`, never into the live `dist`, so the public
         site keeps serving during the build.
      3. Validate title, referenced assets and non-empty release.
      4. Archive the incoming release and the currently live release under
         `<StateDir>\releases\`.
      5. Switch by renaming sibling directories on the same volume.
      6. Watch the origin for a settle window: it must still be LISTENING on the
         port and still serve the new index.html. If the server died with the
         switch, it is restarted through the existing scripts\start-public.ps1
         path and verified again.
      7. Verify local + public HTTP 200 with the expected title; on failure put
         the previous release back automatically.
      8. Record state in `<StateDir>\state\deploy.json` and
         `<StateDir>\logs\deploy.jsonl`.

    The status becomes `deployed` only when the local origin and the public URL
    both answer 200 with the expected title. A deploy never reports success
    while the local origin is down.

.PARAMETER RepoRoot
    Primary checkout (default C:\Users\super\Desktop\enginedurability).

.PARAMETER Ref
    Optional commit/ref to deploy. When it differs from the checkout HEAD the
    release is built in a temporary detached Git worktree that is removed again,
    so the primary checkout working tree is never switched, reset or modified.

.PARAMETER SettleSeconds
    Stability window after the release switch. The origin is probed every
    `-OriginProbeIntervalSec` seconds for that long; a single failed probe
    means the origin died with the switch and triggers the restart.

.PARAMETER DryRun
    Resolve and print the plan; build nothing and switch nothing.

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File ops\deploy.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File ops\deploy.ps1 -Ref 8485d8b
#>
[CmdletBinding()]
param(
    [string]$RepoRoot = 'C:\Users\super\Desktop\enginedurability',
    [string]$Ref,
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [string]$PublicUrl = 'https://engine.webproject.id.lv/',
    [int]$LocalPort = 4173,
    [int]$HttpTimeoutSec = 15,
    [int]$PublicVerifyAttempts = 5,
    [int]$SettleSeconds = 12,
    [int]$OriginProbeIntervalSec = 3,
    [int]$OriginRestartAttempts = 15,
    [int]$OriginRestartTimeoutSec = 120,
    [string]$ReliabilityLogPath = (Join-Path $env:USERPROFILE '.engine-failure-lab\logs\reliability.jsonl'),
    [string]$DeployLockPath = (Join-Path $env:USERPROFILE '.engine-failure-lab\state\deploy.lock'),
    [string]$LiveBackupRoot,
    [string]$NpmCacheDir,
    [string]$NpmCliPath,
    [string]$LivePath,
    [string]$StagePath,
    [string]$OriginStartScript,
    [switch]$SkipPublicCheck,
    [switch]$Verification,
    [switch]$SkipInstall,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$expectedTitle = '<title>ENGINE FAILURE LAB</title>'
# The port of the live origin (scripts\start-public.ps1 and health-check.ps1
# both use it). A verification run must never target it.
$LiveOriginPort = 4173

$libPath = Join-Path $PSScriptRoot 'lib-deploy.ps1'
if (!(Test-Path -LiteralPath $libPath)) { throw "shared helpers are missing: $libPath" }
. $libPath

$reliabilityLibPath = Join-Path $PSScriptRoot 'lib-reliability.ps1'
if (!(Test-Path -LiteralPath $reliabilityLibPath)) { throw "shared reliability helper is missing: $reliabilityLibPath" }
. $reliabilityLibPath

$repoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
$stateRoot = Join-Path $StateDir 'state'
$logsRoot = Join-Path $StateDir 'logs'
$releasesRoot = Join-Path $StateDir 'releases'
$buildRoot = Join-Path $StateDir 'build'
$deployStatePath = Join-Path $stateRoot 'deploy.json'
$deployLogPath = Join-Path $logsRoot 'deploy.jsonl'
# The parked live backup lives OUTSIDE the repository: a deploy must never
# leave an untracked directory behind in the checkout.
if (!$LiveBackupRoot) { $LiveBackupRoot = Join-Path $stateRoot 'live-backups' }
# An isolated npm cache: the shared cache is the one thing every worker in
# every worktree writes to at the same time.
if (!$NpmCacheDir) { $NpmCacheDir = Join-Path $stateRoot 'npm-cache' }
$script:installCacheDir = $NpmCacheDir
$script:npmCliPath = $NpmCliPath
if (!$LivePath) { $LivePath = Join-Path $repoRoot 'dist' }
if (!$StagePath) { $StagePath = Join-Path $repoRoot 'dist.next' }
if (!$OriginStartScript) { $OriginStartScript = Join-Path $repoRoot 'scripts\start-public.ps1' }
$livePath = $LivePath
$stagePath = $StagePath
$startScript = $OriginStartScript
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$script:tempWorktree = $null
$script:liveBackup = $null
$script:targetSha = $null
$script:releasePath = $null
# The dry run must not be able to stop the live origin: nothing that touches
# the origin or the staging directory runs on that path.
$script:originTouched = $false
$script:stageBuilt = $false
$script:result = [ordered]@{ status = 'unknown'; commit = $null; releasePath = $null; local = $null; public = $null; exitCode = 1 }

function Set-LastAttempt {
    <#
        Records what the last attempt did. The deployment state keeps two
        separate truths:
          * status        - what the ACTIVE release looks like right now
          * lastAttempt   - what the last attempt did, with its own outcome
        A failed attempt is therefore visible without making the active release
        look broken.
    #>
    param([string]$Outcome, [int]$ExitCode, [string]$Error, [string]$Action = 'deploy')

    $script:state.lastAttempt = [ordered]@{
        atUtc              = (Get-Date).ToUniversalTime().ToString('o')
        action             = $Action
        mode               = if ($Verification) { 'verification' } else { 'production' }
        status             = $Outcome
        outcome            = $Outcome
        exitCode           = $ExitCode
        error              = $Error
        commit             = $script:targetSha
        targetCommit       = $script:targetSha
        releasePath        = if ($script:releasePath) { $script:releasePath } else { $script:state.releasePath }
        activeCommit       = $script:state.deployedCommit
        activeReleasePath  = $script:state.releasePath
        liveBackupPath     = $script:state.liveBackupPath
    }
    $script:state.lastError = if ($Error) { $Error } else { $null }
}

function Get-NodeTooling {
    <#
        The node executable and the npm CLI script. npm is started through node
        (the way scripts\start-public.ps1 does it), so a build step can be run
        detached with its output captured in a file.
    #>
    $node = (Get-Command node.exe -ErrorAction SilentlyContinue)
    if (-not $node) { return $null }
    $npmCli = $script:npmCliPath
    if (-not $npmCli) {
        $npmCli = Join-Path (Split-Path -Parent $node.Source) 'node_modules\npm\bin\npm-cli.js'
    }
    if (!(Test-Path -LiteralPath $npmCli)) { return $null }
    return [ordered]@{ node = $node.Source; npmCli = $npmCli }
}

function Get-LogTail {
    <#
        The last lines of a captured output file - the part that explains a
        failure (the npm stderr tail).
    #>
    param([string]$Path, [int]$Lines = 20)

    if (-not $Path -or !(Test-Path -LiteralPath $Path)) { return '' }
    try {
        $content = @(Get-Content -LiteralPath $Path -ErrorAction SilentlyContinue | Where-Object { $_ -and "$_".Trim() })
        if ($content.Count -eq 0) { return '' }
        $tail = if ($content.Count -gt $Lines) { $content[($content.Count - $Lines)..($content.Count - 1)] } else { $content }
        return (($tail | ForEach-Object { "$_".Trim() }) -join ' | ')
    } catch {
        return ''
    }
}

function Quote-BuildArgument {
    <#
        Start-Process joins the argument list with spaces and does not quote
        it, so a path with spaces (the npm CLI, the outDir) has to be quoted
        here.
    #>
    param([string]$Value)

    if ($null -eq $Value) { return $Value }
    if ($Value.StartsWith('"') -and $Value.EndsWith('"')) { return $Value }
    if ($Value -match '\s') { return '"' + $Value + '"' }
    return $Value
}

function Invoke-BuildStep {
    <#
        Runs one build step with its output captured, so a failure carries the
        real reason (the npm stderr tail) instead of only an exit code.
        The step is started detached and waited for as a process: a pipeline
        would wait for the output pipe to reach EOF, and a build tool that
        outlives its command would hold that pipe open.
    #>
    param([string]$Repo, [string]$Label, [string[]]$Arguments, [int]$TimeoutSec = 1200)

    $tooling = Get-NodeTooling
    if (-not $tooling) { throw "node/npm are not available (needed for the build step '$Label')" }
    $base = Join-Path $logsRoot ("build-{0}-{1}" -f $Label, (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ'))
    $outLog = "$base.out.log"
    $errLog = "$base.err.log"
    $procArgs = @(Quote-BuildArgument $tooling.npmCli) + @($Arguments | ForEach-Object { Quote-BuildArgument $_ })
    $proc = Start-Process -FilePath $tooling.node `
        -ArgumentList $procArgs `
        -WorkingDirectory $Repo -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    # Touch the handle: a Start-Process -PassThru object only exposes ExitCode
    # when its handle was cached before the process ended.
    $null = $proc.Handle
    $exited = $proc.WaitForExit($TimeoutSec * 1000)
    if (-not $exited) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
        return [ordered]@{ ok = $false; exitCode = -1; tail = "the step '$Label' timed out after $TimeoutSec s"; outLog = $outLog; errLog = $errLog }
    }
    $proc.WaitForExit()
    $exit = $proc.ExitCode
    $tail = Get-LogTail -Path $errLog
    if (-not $tail) { $tail = Get-LogTail -Path $outLog }
    return [ordered]@{ ok = ($exit -eq 0); exitCode = $exit; tail = $tail; outLog = $outLog; errLog = $errLog }
}

function Invoke-Install {
    <#
        npm ci with its output captured and ONE retry after a short backoff.

        Several workers run npm ci in the same checkout at the same time (and
        against the same npm cache); a transient cache or registry error must
        not abort a release. The install runs against an isolated npm cache
        directory, so it cannot collide with the shared cache, and an install
        lock serializes the installs of this runtime.
    #>
    param([string]$Repo, [int]$Attempts = 2, [int]$BackoffSec = 20)

    $cacheDir = $script:installCacheDir
    $result = $null
    $failedAttempts = @()
    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        $arguments = @('ci', '--prefer-offline')
        if ($cacheDir) { $arguments += "--cache=$cacheDir" }
        $result = Invoke-BuildStep -Repo $Repo -Label "install$attempt" -Arguments $arguments
        if ($result.ok) {
            $result.attempts = $attempt
            $result.failedAttempts = $failedAttempts
            return $result
        }
        $failedAttempts += [ordered]@{
            attempt  = $attempt
            exitCode = $result.exitCode
            tail     = $result.tail
            outLog   = $result.outLog
            errLog   = $result.errLog
        }
        Write-Output "npm ci failed (exit $($result.exitCode)), attempt $attempt of $Attempts"
        if ($attempt -lt $Attempts) {
            Write-Output "retrying the install in $BackoffSec s (a concurrent npm ci in this checkout is the usual cause)"
            Start-Sleep -Seconds $BackoffSec
        }
    }
    $result.attempts = $Attempts
    $result.failedAttempts = $failedAttempts
    return $result
}

function Get-LiveTargetProblems {
    <#
        The live targets a run would touch: the live origin port, the live
        release path and the live state directory. A verification run and a dry
        run must not touch any of them - only a real, intended deployment may.
    #>
    param([string]$LivePath, [int]$LocalPort, [string]$StateDir)

    $problems = @()
    $liveStateDir = Join-Path $env:USERPROFILE '.engine-failure-lab'
    $liveReleasePaths = @((Join-Path $repoRoot 'dist'))
    $liveStatePath = Join-Path $liveStateDir 'state\deploy.json'
    if (Test-Path -LiteralPath $liveStatePath) {
        try {
            $liveState = Get-Content -LiteralPath $liveStatePath -Raw | ConvertFrom-Json
            if ($liveState.releasePath) { $liveReleasePaths += "$($liveState.releasePath)" }
            if ($liveState.liveBackupPath) { $liveReleasePaths += "$($liveState.liveBackupPath)" }
        } catch { }
    }
    if ([int]$LocalPort -eq $LiveOriginPort) { $problems += "the live origin port ($LocalPort)" }
    foreach ($liveReleasePath in $liveReleasePaths) {
        if ($LivePath -eq $liveReleasePath) { $problems += "the live release path ($LivePath)" }
    }
    try {
        if ((Resolve-Path -LiteralPath $StateDir).Path -eq (Resolve-Path -LiteralPath $liveStateDir).Path) {
            $problems += "the live state directory ($StateDir)"
        }
    } catch { }
    return $problems
}

function Restart-LocalOrigin {
    <#
        Restarts the origin through the existing scripts\start-public.ps1 path.
        That script reuses the existing tunnel and never creates one, so the
        public URL keeps working while the origin comes back.

        The script is started in its own console through a tiny wrapper:
        the server it starts lives for hours, and a standard handle inherited
        from the deploy would keep the caller's output pipe open forever (the
        caller's shell would never see the end of the output). The wrapper
        redirects the script's own output to a log file, so the evidence is
        kept without sharing a handle.
    #>
    param([string]$Reason)

    if (!(Test-Path -LiteralPath $startScript)) {
        Write-Output "cannot restart the origin: $startScript is missing"
        return $false
    }
    Write-Output "origin is not serving ($Reason); restarting it through scripts\start-public.ps1"
    $logFile = Join-Path $logsRoot "origin-restart-$stamp.log"
    $wrapper = Join-Path $logsRoot "origin-restart-$stamp.ps1"
    $wrapperBody = @"
`$ErrorActionPreference = 'Continue'
try {
    & '$startScript' 1> '$logFile' 2> '$logFile.err'
    exit 0
} catch {
    exit 1
}
"@
    Set-Content -LiteralPath $wrapper -Value $wrapperBody -Encoding UTF8
    # No output redirection here: Start-Process then starts the child in its own
    # console, so no standard handle of this process is inherited.
    Start-Process -FilePath 'powershell.exe' `
        -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', "`"$wrapper`"") `
        -WorkingDirectory $repoRoot -WindowStyle Hidden | Out-Null
    return $true
}

function Ensure-OriginRunning {
    <# The origin must serve before anything is switched; this is the pre-switch guard. #>
    $origin = Test-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker @()
    if ($origin.ok) { return $true }
    if (!(Restart-LocalOrigin -Reason $origin.error)) { return $false }
    $origin = Wait-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker @() -Attempts $OriginRestartAttempts
    return [bool]$origin.ok
}

# ------------------------------------------------------------------- guards
if (!(Test-Path -LiteralPath (Join-Path $repoRoot 'package.json'))) { throw "not a repository checkout: $repoRoot" }
New-Item -ItemType Directory -Path $stateRoot, $logsRoot, $releasesRoot, $buildRoot -Force | Out-Null

$dirty = @(Invoke-Git -RepoPath $repoRoot -GitArgs @('status', '--porcelain', '--untracked-files=no'))
if ($dirty.Count -gt 0) { throw "tracked working tree is not clean; refusing to deploy:`n$($dirty -join "`n")" }

$headSha = (Invoke-Git -RepoPath $repoRoot -GitArgs @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
$headBranch = (Invoke-Git -RepoPath $repoRoot -GitArgs @('rev-parse', '--abbrev-ref', 'HEAD') | Select-Object -First 1).Trim()

# ------------------------------------------------- single-instance deploy lock
# Two concurrent deploys would interleave the directory switch and can take the
# origin down. The lock is an exclusive file handle: the operating system
# releases it when the process dies, so a killed deploy cannot block the next one.
New-Item -ItemType Directory -Path (Split-Path -Parent $DeployLockPath) -Force | Out-Null
$deployLockStream = $null
try {
    $deployLockStream = [System.IO.File]::Open($DeployLockPath, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
} catch {
    Write-Output "another deploy holds the lock ($DeployLockPath); refusing to deploy concurrently"
    Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'deploy-refused'; reason = 'another deploy holds the lock'; lockPath = $DeployLockPath }
    exit 3
}

Write-DeployLog -LogPath $deployLogPath -Event @{
    event      = 'deploy-start'
    repoRoot   = $repoRoot
    headSha    = $headSha
    headBranch = $headBranch
    ref        = $Ref
    dryRun     = [bool]$DryRun
    verification = [bool]$Verification
    livePath   = $livePath
    stagePath  = $stagePath
    localPort  = $LocalPort
}

# ------------------------------------------------------ live target guard
# A verification run and a dry run must never touch the live runtime: not the
# live origin, not the live release path, not the live state. Only a real,
# intended deployment may.
if ($Verification -or $DryRun) {
    $problems = Get-LiveTargetProblems -LivePath $livePath -LocalPort $LocalPort -StateDir $StateDir
    if ($problems.Count -gt 0) {
        $what = if ($Verification) { 'a verification run' } else { 'a dry run' }
        Write-Output "$what must not touch the live runtime; refused: $($problems -join ', ')"
        Write-Output "run it against an isolated origin instead (its own port, release/staging directory and state directory)"
        Write-DeployLog -LogPath $deployLogPath -Event @{
            event = 'deploy-refused-live-target'; kind = $(if ($Verification) { 'verification' } else { 'dry-run' })
            reasons = $problems; port = $LocalPort; livePath = $livePath; stateDir = $StateDir
        }
        $script:result.status = 'refused-live-target'
        $script:result.exitCode = 3
        exit 3
    }
}

# --------------------------------------------- pre-existing live backups
# "dist.live-backup-*" directories in the repository root belong to earlier runs
# (or to an operator). They are reported and left untouched - a deploy may only
# ever remove the exact backup path it created in the current run.
$foreignBackups = @(Get-ForeignLiveBackups -Repo $repoRoot)
if ($foreignBackups.Count -gt 0) {
    Write-Output "pre-existing live backups in the repository root (left untouched): $($foreignBackups.Count)"
    foreach ($foreign in $foreignBackups) { Write-Output "  $($foreign.path) ($($foreign.files) files)" }
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'foreign-live-backups'; count = $foreignBackups.Count
        paths = @($foreignBackups | ForEach-Object { $_.path })
    }
}

# ------------------------------------------------------- resolve build source
$sourcePath = $repoRoot
$targetSha = $headSha
$script:targetSha = $targetSha
if ($Ref) {
    $resolved = (Invoke-Git -RepoPath $repoRoot -GitArgs @('rev-parse', '--verify', "$Ref^{commit}") | Select-Object -First 1).Trim()
    if (!$resolved) { throw "ref not found locally: $Ref" }
    $targetSha = $resolved
    if ($targetSha -ne $headSha) {
        $shortSha = $targetSha.Substring(0, 7)
        $sourcePath = Join-Path $buildRoot "release-$shortSha"
        if (Test-Path -LiteralPath $sourcePath) {
            Invoke-Git -RepoPath $repoRoot -GitArgs @('worktree', 'remove', '--force', $sourcePath) | Out-Null
            if (Test-Path -LiteralPath $sourcePath) { Remove-Item -LiteralPath $sourcePath -Recurse -Force }
        }
        Invoke-Git -RepoPath $repoRoot -GitArgs @('worktree', 'add', '--detach', $sourcePath, $targetSha) | Out-Null
        $script:tempWorktree = $sourcePath
        Write-Output "building $targetSha from a detached worktree: $sourcePath"
    }
}

try {
    # The deployment state is read up front: a refused deploy has to record
    # what is still live, and that is the state of the previous release.
    $state = Read-DeployState -StatePath $deployStatePath

    # Migrate the history entries that were written before the attempt and the
    # active release were separated: they wrote "deploy_failed" although the
    # active release stayed live, so a stale failure could be read as a broken
    # deployment.
    $migrated = Repair-DeployStateHistory -State $state -DeployLogPath $deployLogPath
    if ($migrated -gt 0) {
        Write-Output "migrated $migrated legacy history entr$(if ($migrated -eq 1) { 'y' } else { 'ies' }): the stale 'deploy_failed' entries now describe the attempt, not the active release"
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'state-migration'
        Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'state-migrated'; migrated = $migrated }
    }

    if ($DryRun) {
        Write-Output "dry run: repo=$repoRoot head=$headSha branch=$headBranch"
        Write-Output "dry run: would build $targetSha from $sourcePath into $stagePath"
        Write-Output "dry run: would validate, archive under $releasesRoot, switch $livePath and verify $PublicUrl"
        Set-LastAttempt -Outcome 'dry-run' -ExitCode 0 -Error $null -Action 'dry-run'
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'dry-run'
        $script:result.status = 'dry-run'
        $script:result.exitCode = 0
        exit 0
    }

    if (Test-Path -LiteralPath $stagePath) {
        Write-Output "removing stale staging directory $stagePath"
        Remove-Item -LiteralPath $stagePath -Recurse -Force
    }

    # --------------------------------------------------------------- build
    # The install is serialized by a lock (several workers install into the
    # same checkout) and it is retried once: a transient npm cache or registry
    # error must not abort a release.
    $installLockStream = $null
    $installLockPath = Join-Path $stateRoot 'install.lock'
    try {
        New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
        $installLockStream = [System.IO.File]::Open($installLockPath, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
    } catch {
        Write-Output "warning: the install lock ($installLockPath) is busy; continuing without it"
    }
    try {
        if (!$SkipInstall) {
            Write-Output "npm ci ($sourcePath) - cache $NpmCacheDir"
            $install = Invoke-Install -Repo $sourcePath
            # Every failed attempt is logged with the reason, also the ones a
            # retry recovered from.
            foreach ($failed in @($install.failedAttempts)) {
                Write-DeployLog -LogPath $deployLogPath -Event @{
                    event = 'build-install-attempt-failed'; commit = $targetSha
                    attempt = $failed.attempt; exitCode = $failed.exitCode
                    reason = "npm ci failed (exit $($failed.exitCode)) on attempt $($failed.attempt) of $($install.attempts)"
                    output = $failed.tail
                    outLog = $failed.outLog; errLog = $failed.errLog
                }
            }
            if (!$install.ok) {
                $reason = "npm ci failed (exit $($install.exitCode)) after $($install.attempts) attempt(s) in $sourcePath"
                if ($install.tail) { $reason = "$reason : $($install.tail)" }
                Write-DeployLog -LogPath $deployLogPath -Event @{
                    event = 'build-install-failed'; commit = $targetSha; exitCode = $install.exitCode
                    attempts = $install.attempts; reason = $reason
                    outLog = $install.outLog; errLog = $install.errLog
                }
                throw $reason
            }
            Write-Output "npm ci ok ($($install.attempts) attempt(s))"
        }
        Write-Output 'typecheck (tsc --noEmit)'
        $typecheck = Invoke-BuildStep -Repo $sourcePath -Label 'typecheck' -Arguments @('exec', '--', 'tsc', '--noEmit')
        if (!$typecheck.ok) {
            $reason = "typecheck failed (exit $($typecheck.exitCode))"
            if ($typecheck.tail) { $reason = "$reason : $($typecheck.tail)" }
            Write-DeployLog -LogPath $deployLogPath -Event @{
                event = 'build-typecheck-failed'; commit = $targetSha; exitCode = $typecheck.exitCode
                reason = $reason; outLog = $typecheck.outLog; errLog = $typecheck.errLog
            }
            throw $reason
        }
        Write-Output "vite build --outDir $stagePath --emptyOutDir"
        $build = Invoke-BuildStep -Repo $sourcePath -Label 'build' -Arguments @('exec', '--', 'vite', 'build', '--outDir', $stagePath, '--emptyOutDir')
        if (!$build.ok) {
            $reason = "vite build failed (exit $($build.exitCode))"
            if ($build.tail) { $reason = "$reason : $($build.tail)" }
            Write-DeployLog -LogPath $deployLogPath -Event @{
                event = 'build-failed'; commit = $targetSha; exitCode = $build.exitCode
                reason = $reason; outLog = $build.outLog; errLog = $build.errLog
            }
            throw $reason
        }
    } finally {
        if ($installLockStream) {
            $installLockStream.Dispose()
            $installLockStream = $null
        }
    }
    $script:stageBuilt = $true

    # ------------------------------------------------------------ validate
    $validation = Test-ReleaseDir -Path $stagePath -ExpectedTitle $expectedTitle
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'staged'; stagePath = $stagePath; commit = $targetSha; valid = $validation.ok
        errors = $validation.errors; fileCount = $validation.fileCount; referenced = $validation.referenced
    }
    if (!$validation.ok) {
        # The staged release is not usable. Nothing was switched, so the working
        # release stays live and keeps its status; the refused attempt is
        # recorded separately.
        $errorText = "staged release failed validation: $($validation.errors -join '; ')"
        Set-LastAttempt -Outcome 'refused-invalid-release' -ExitCode 3 -Error $errorText
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
        Write-DeployLog -LogPath $deployLogPath -Event @{
            event = 'deploy-refused-invalid-release'; commit = $targetSha
            errors = $validation.errors; liveCommit = $state.deployedCommit; liveReleasePath = $state.releasePath
        }
        Write-Output $errorText
        Write-Output "the deploy is refused; the working release stays live ($($state.deployedCommit))"
        $script:result.status = 'refused-invalid-release'
        $script:result.exitCode = 3
        exit 3
    }
    Write-Output "staged release validated ($($validation.fileCount) files, $($validation.referenced) asset references)"

    if (!(Ensure-OriginRunning)) {
        $errorText = "the local origin on port $LocalPort is not serving"
        Set-LastAttempt -Outcome 'refused-origin-down' -ExitCode 3 -Error $errorText
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
        Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'deploy-refused-origin-down'; commit = $targetSha; liveCommit = $state.deployedCommit }
        Write-Output "$errorText; the deploy is refused before switching and the working release stays live"
        $script:result.status = 'refused-origin-down'
        $script:result.exitCode = 3
        exit 3
    }

    # ------------------------------------------------------------ archive
    $releaseId = "$stamp-$($targetSha.Substring(0, 7))"
    $releasePath = Join-Path $releasesRoot $releaseId
    Copy-Release -Source $stagePath -Destination $releasePath
    $script:releasePath = $releasePath
    Write-Output "release archived: $releasePath"

    $previousReleasePath = $state.releasePath
    $previousCommit = $state.deployedCommit
    if (!$previousReleasePath -or !(Test-Path -LiteralPath $previousReleasePath)) {
        # First deploy (or lost state): preserve the currently live dist instead.
        if (Test-Path -LiteralPath $livePath) {
            $baseline = Join-Path $releasesRoot "$stamp-baseline-$($headSha.Substring(0, 7))"
            Copy-Release -Source $livePath -Destination (Join-Path $baseline 'dist')
            $previousReleasePath = Join-Path $baseline 'dist'
            $previousCommit = if ($state.deployedCommit) { $state.deployedCommit } else { 'unknown' }
            Write-Output "previous live release archived: $previousReleasePath"
        } else {
            $previousReleasePath = $null
            $previousCommit = $null
        }
    }

    # -------------------------------------------------------------- switch
    Write-Output "switching $stagePath -> $livePath"
    $script:originTouched = $true
    $script:liveBackup = Invoke-DistSwitch -Repo $repoRoot -Stage $stagePath -Live $livePath -Stamp $stamp -BackupRoot $LiveBackupRoot
    Write-Output "live release parked outside the checkout: $script:liveBackup"
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'switched'; commit = $targetSha; releasePath = $releasePath
        liveBackupPath = $script:liveBackup
        previousReleasePath = $previousReleasePath; previousCommit = $previousCommit
    }

    # The release is switched in, but it is NOT live yet: the origin may still
    # be serving the old release or may be gone. The state says so explicitly
    # until local and public have answered 200 with the expected title, so a
    # deploy that dies half-way cannot leave a false "deployed" behind.
    $state.status = 'deployed_pending_origin'
    $state.deployedCommit = $targetSha
    $state.deployedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
    $state.releasePath = $releasePath
    $state.liveBackupPath = $script:liveBackup
    $state.previousReleasePath = $previousReleasePath
    $state.previousCommit = $previousCommit
    $state.previousReleaseAtUtc = $state.deployedAtUtc
    Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy-pending-origin'

    # -------------------------------------------------------------- verify
    # The origin can die with the release switch: the served directory is
    # renamed out from under the server. The deploy therefore watches the
    # origin for a settle window instead of probing it once. Every probe must
    # see the origin LISTENING and serving the NEW release (the title alone
    # cannot tell the new release from the old one).
    $marker = Get-ReleaseMarker -Path $livePath
    $settleProbes = [math]::Max(1, [math]::Ceiling($SettleSeconds / [math]::Max(1, $OriginProbeIntervalSec)))
    $localCheck = $null
    $originFailure = $null
    for ($probe = 1; $probe -le $settleProbes; $probe++) {
        Start-Sleep -Seconds $OriginProbeIntervalSec
        $localCheck = Test-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker $marker -TimeoutSec 8
        if (!$localCheck.ok) {
            $originFailure = $localCheck
            Write-Output "origin check failed during the settle window: $($localCheck.error) (listening=$($localCheck.listening) status=$($localCheck.statusCode) marker=$($localCheck.markerMatch))"
            break
        }
    }

    $originRecovered = $false
    if ($originFailure) {
        # The origin did not survive the switch. Restart it now through the
        # existing start-public path and verify the new release is live again.
        Write-DeployLog -LogPath $deployLogPath -Event @{
            event = 'origin-down-after-switch'; commit = $targetSha
            listening = $originFailure.listening; statusCode = $originFailure.statusCode
            markerMatch = $originFailure.markerMatch; error = $originFailure.error
        }
        $null = Restart-LocalOrigin -Reason $originFailure.error
        $localCheck = Wait-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker $marker -Attempts $OriginRestartAttempts
        $originRecovered = [bool]$localCheck.ok
        Write-Output "origin after restart: listening=$($localCheck.listening) status=$($localCheck.statusCode) title=$($localCheck.titleMatch) marker=$($localCheck.markerMatch) ok=$($localCheck.ok)"
    }

    $publicCheck = if ($SkipPublicCheck) {
        # Isolated verification run: there is no public URL for this origin, so
        # the public probe is not applicable and must not touch the live site.
        [ordered]@{ ok = $true; url = $PublicUrl; statusCode = $null; titleMatch = $true; error = $null; skipped = $true }
    } elseif ($localCheck.ok) {
        Wait-ForPublicSite -Url $PublicUrl -ExpectedTitle $expectedTitle -Attempts $PublicVerifyAttempts -TimeoutSec $HttpTimeoutSec
    } else {
        $localCheck
    }

    # The status may only become "deployed" when the local origin AND the public
    # URL both answer 200 with the expected title.
    $ok = ($localCheck.ok -and $publicCheck.ok)
    $state.status = if ($ok) { 'deployed' } else { 'deployed_pending_origin' }
    $state.deployedCommit = $targetSha
    $state.deployedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
    $state.releasePath = $releasePath
    $state.previousReleasePath = $previousReleasePath
    $state.previousCommit = $previousCommit
    $state.previousReleaseAtUtc = $state.deployedAtUtc
    $script:result.commit = $targetSha
    $script:result.releasePath = $releasePath
    $script:result.local = $localCheck.statusCode
    $script:result.public = $publicCheck.statusCode

    if (!$ok) {
        $failureText = "verification failed (local=$($localCheck.ok) public=$($publicCheck.ok))"
        Write-Output "$failureText; restoring the previous release"
        if ($script:liveBackup -and (Test-Path -LiteralPath $script:liveBackup)) {
            Restore-DistBackup -Repo $repoRoot -Live $livePath -Backup $script:liveBackup -Stamp $stamp -BackupRoot $LiveBackupRoot
            $script:liveBackup = $null
            Start-Sleep -Seconds 1
            $restoredLocal = Test-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker @()
            if (!$restoredLocal.ok) {
                # The origin is down: bring it back before the public check, so a
                # rollback never leaves the site offline.
                Write-Output "origin is down after the rollback ($($restoredLocal.error)); restarting it through scripts\start-public.ps1"
                $null = Restart-LocalOrigin -Reason $restoredLocal.error
                $restoredLocal = Wait-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker @() -Attempts $OriginRestartAttempts
            }
            $restoredPublic = Wait-ForPublicSite -Url $PublicUrl -ExpectedTitle $expectedTitle -Attempts $PublicVerifyAttempts -TimeoutSec $HttpTimeoutSec
            Write-Output "after restore: local=$($restoredLocal.ok) public=$($restoredPublic.ok)"
            # The active release is the restored one. It keeps the status
            # "deployed" when it serves again; only a release that really does
            # not serve gets "deploy_failed".
            $state.releasePath = $previousReleasePath
            $state.deployedCommit = $previousCommit
            $state.liveBackupPath = $null
            $restoredOk = ($restoredLocal.ok -and $restoredPublic.ok)
            $state.status = if ($restoredOk) { 'deployed' } else { 'deploy_failed' }
            $state.previousReleasePath = $releasePath
            $state.previousCommit = $targetSha
            $script:result.local = $restoredLocal.statusCode
            $script:result.public = $restoredPublic.statusCode
            Set-LastAttempt -Outcome $(if ($restoredOk) { 'restored-after-failure' } else { 'broken' }) -ExitCode 4 -Error $failureText
            Write-ReliabilityEntry -LogPath $ReliabilityLogPath -Source 'ops/deploy.ps1' `
                -Incident 'deploy-origin-died' `
                -Severity $(if ($restoredOk) { 'recovered' } else { 'unrecovered' }) `
                -Cause "The release switch of $targetSha killed the local origin on port $LocalPort ($($originFailure.error)); the public URL answered 502 while the origin was gone." `
                -RecoveryAction "The deploy did not report success with a dead origin. It restarted the origin through scripts\start-public.ps1, and when the origin could not be verified it rolled the release back to $previousCommit." `
                -Verification "after the rollback: local HTTP $($restoredLocal.statusCode) title=$($restoredLocal.titleMatch), public HTTP $($restoredPublic.statusCode) title=$($restoredPublic.titleMatch); active release status '$($state.status)'." `
                -Extra @{ commit = $targetSha; previousCommit = $previousCommit; status = $state.status }
        } else {
            # Nothing could be restored: the active release really is broken.
            $state.status = 'deploy_failed'
            $script:result.status = 'deploy_failed'
            Set-LastAttempt -Outcome 'broken' -ExitCode 4 -Error "$failureText and no live backup was available"
            Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
            Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'deploy-broken'; commit = $targetSha; reason = 'verification failed and no live backup was available' }
            Write-ReliabilityEntry -LogPath $ReliabilityLogPath -Source 'ops/deploy.ps1' `
                -Incident 'deploy-origin-died' -Severity 'unrecovered' `
                -Cause "The release switch of $targetSha killed the local origin on port $LocalPort ($($originFailure.error)) and no live backup was available." `
                -RecoveryAction 'The deploy refused to report success and left the release state as deploy_failed.' `
                -Verification "deploy status 'deploy_failed'." `
                -Extra @{ commit = $targetSha }
            throw 'deploy failed and the live release could not be restored'
        }
        $script:result.status = $state.lastAttempt.outcome
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
        Write-DeployLog -LogPath $deployLogPath -Event @{
            event = 'deploy-failed'; commit = $targetSha; localOk = $localCheck.ok; publicOk = $publicCheck.ok
            localStatus = $localCheck.statusCode; publicStatus = $publicCheck.statusCode
            status = $state.status; outcome = $state.lastAttempt.outcome
        }
        $script:result.exitCode = 4
        exit 4
    }

    if ($originRecovered) {
        # The origin died with the switch and was brought back inside this run:
        # a recovered failure that belongs in the daily report.
        Write-ReliabilityEntry -LogPath $ReliabilityLogPath -Source 'ops/deploy.ps1' `
            -Incident 'deploy-origin-died' `
            -Cause "The release switch of $targetSha killed the local origin on port $LocalPort ($($originFailure.error)); the public URL would have answered 502 while the origin was gone." `
            -RecoveryAction "The deploy detected the dead origin during its $SettleSeconds s settle window, restarted it through scripts\start-public.ps1 and verified the new release before reporting success - no recovery cycle of the watchdog was needed." `
            -Verification "after the restart: local HTTP $($localCheck.statusCode), title=$($localCheck.titleMatch), new release marker=$($localCheck.markerMatch), public HTTP $($publicCheck.statusCode), title=$($publicCheck.titleMatch); deploy status 'deployed'." `
            -Extra @{ commit = $targetSha; releasePath = $releasePath; settleSeconds = $SettleSeconds }
    }

    $script:result.status = 'deployed'
    $script:result.exitCode = 0
    Set-LastAttempt -Outcome 'deployed' -ExitCode 0 -Error $null
    Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'deployed'; commit = $targetSha; releasePath = $releasePath
        previousReleasePath = $previousReleasePath; previousCommit = $previousCommit
        localStatus = $localCheck.statusCode; publicStatus = $publicCheck.statusCode
        originRestarted = [bool]$originRecovered
        markerMatch = [bool]$localCheck.markerMatch
        mode = if ($Verification) { 'verification' } else { 'production' }
    }
    Write-Output "deployed $targetSha -> $releasePath"
    Write-Output "local=$($localCheck.statusCode) title=$($localCheck.titleMatch) marker=$($localCheck.markerMatch); public=$($publicCheck.statusCode) title=$($publicCheck.titleMatch)"
    if ($originRecovered) { Write-Output 'the origin died with the release switch and was restarted by the deploy' }
    exit 0
} catch {
    # Any unhandled failure (build, git, a refused move) must still leave the
    # deployment state truthful: what is live, which commit, which release and
    # where the parked backup is. The status keeps describing the ACTIVE
    # release; the failed attempt is recorded separately.
    $message = $_.Exception.Message
    if ($script:liveBackup -and (Test-Path -LiteralPath $script:liveBackup)) {
        $state.liveBackupPath = $script:liveBackup
    }
    Set-LastAttempt -Outcome 'failed' -ExitCode 1 -Error $message
    try { Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy' } catch { }
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'deploy-error'; commit = $script:targetSha; error = $message
        liveBackupPath = $state.liveBackupPath; liveCommit = $state.deployedCommit
        status = $state.status; outcome = 'failed'
    }
    Write-Output "deploy failed: $message"
    Write-Output "the working release stays live ($($state.deployedCommit)); the parked backup is at $($state.liveBackupPath)"
    $script:result.status = 'failed'
    $script:result.exitCode = 1
    exit 1
} finally {
    if ($deployLockStream) {
        $deployLockStream.Dispose()
        $deployLockStream = $null
    }
    if ($script:liveBackup -and (Test-Path -LiteralPath $script:liveBackup)) {
        # The parked backup is KEPT: it is the ready-to-restore previous
        # release, and state\deploy.json points at it (liveBackupPath). It
        # lives under <StateDir>\state\live-backups\, outside the repository,
        # so nothing is ever left behind in the checkout.
        # The deploy never deletes a backup it did not create in this run: the
        # only path it may ever remove is the one it parked itself, and only
        # from the backup root. A backup in the checkout (for example the
        # protected dist.live-backup-* of an earlier run) is never touched.
        if ($state.liveBackupPath -ne $script:liveBackup) {
            $state.liveBackupPath = $script:liveBackup
            try { Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy' } catch { }
        }
    }
    # The origin is checked once more after the switch and its cleanup, and
    # restarted if it died with it, so a deploy can never leave the site
    # offline behind its back. A dry run never gets here: it must not be able
    # to stop or restart the live origin.
    if ($script:originTouched) {
        try {
            $finalOrigin = Test-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker @()
            if (!$finalOrigin.ok) {
                Write-Output "the origin is down after the release cleanup ($($finalOrigin.error)); restarting it through scripts\start-public.ps1"
                $null = Restart-LocalOrigin -Reason $finalOrigin.error
                $finalOrigin = Wait-ServedRelease -Url "http://127.0.0.1:$LocalPort/" -LocalPort $LocalPort -ExpectedTitle $expectedTitle -Marker @() -Attempts $OriginRestartAttempts
                Write-Output "origin after the cleanup restart: status=$($finalOrigin.statusCode) title=$($finalOrigin.titleMatch) ok=$($finalOrigin.ok)"
                Write-ReliabilityEntry -LogPath $ReliabilityLogPath -Source 'ops/deploy.ps1' `
                    -Incident 'deploy-origin-died' `
                    -Cause "The origin on port $LocalPort was gone after the release cleanup of the deploy of $targetSha ($($finalOrigin.error))." `
                    -RecoveryAction 'The deploy restarted the origin through scripts\start-public.ps1 in its cleanup step.' `
                    -Verification "local HTTP $($finalOrigin.statusCode), title=$($finalOrigin.titleMatch), ok=$($finalOrigin.ok)." `
                    -Extra @{ commit = $targetSha; phase = 'post-cleanup' }
            }
        } catch {
            Write-Output "warning: the final origin check failed: $($_.Exception.Message)"
        }
    }
    # The staging directory is only removed when this run created it.
    if ($script:stageBuilt -and (Test-Path -LiteralPath $stagePath)) {
        try { Remove-Item -LiteralPath $stagePath -Recurse -Force } catch { Write-Output "warning: could not remove ${stagePath}: $($_.Exception.Message)" }
    }
    # Legacy leftovers of the old switch mechanism (it parked the failed
    # release inside the checkout). The pattern is deliberately narrow: a
    # "dist.live-backup-*" directory in the checkout is never touched by the
    # deploy - the live backups live under <StateDir>\state\live-backups\ now.
    $failedPark = Join-Path $repoRoot "dist.failed-$stamp"
    if (Test-Path -LiteralPath $failedPark) {
        try { Remove-Item -LiteralPath $failedPark -Recurse -Force } catch { Write-Output "warning: could not remove ${failedPark}: $($_.Exception.Message)" }
    }
    if ($script:tempWorktree) {
        try { Invoke-Git -RepoPath $repoRoot -GitArgs @('worktree', 'remove', '--force', $script:tempWorktree) | Out-Null } catch { Write-Output "warning: could not remove temp worktree: $($_.Exception.Message)" }
    }
}
