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
      6. Verify local + public HTTP 200 with the expected title; on failure put
         the previous release back automatically.
      7. Record state in `<StateDir>\state\deploy.json` and
         `<StateDir>\logs\deploy.jsonl`.

.PARAMETER RepoRoot
    Primary checkout (default C:\Users\super\Desktop\enginedurability).

.PARAMETER Ref
    Optional commit/ref to deploy. When it differs from the checkout HEAD the
    release is built in a temporary detached Git worktree that is removed again,
    so the primary checkout working tree is never switched, reset or modified.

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
    [switch]$SkipInstall,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$expectedTitle = '<title>ENGINE FAILURE LAB</title>'

$libPath = Join-Path $PSScriptRoot 'lib-deploy.ps1'
if (!(Test-Path -LiteralPath $libPath)) { throw "shared helpers are missing: $libPath" }
. $libPath

$repoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
$stateRoot = Join-Path $StateDir 'state'
$logsRoot = Join-Path $StateDir 'logs'
$releasesRoot = Join-Path $StateDir 'releases'
$buildRoot = Join-Path $StateDir 'build'
$deployStatePath = Join-Path $stateRoot 'deploy.json'
$deployLogPath = Join-Path $logsRoot 'deploy.jsonl'
$livePath = Join-Path $repoRoot 'dist'
$stagePath = Join-Path $repoRoot 'dist.next'
$startScript = Join-Path $repoRoot 'scripts\start-public.ps1'
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$script:tempWorktree = $null
$script:liveBackup = $null
$script:result = [ordered]@{ status = 'unknown'; commit = $null; releasePath = $null; local = $null; public = $null; exitCode = 1 }

function Ensure-OriginRunning {
    $origin = Test-LocalOrigin -LocalPort $LocalPort -ExpectedTitle $expectedTitle
    if ($origin.ok) { return $true }
    if (!(Test-Path -LiteralPath $startScript)) { return $false }
    Write-Output 'origin is not serving; starting it with scripts\start-public.ps1'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $startScript | Out-Null
    Start-Sleep -Seconds 2
    return (Test-LocalOrigin -LocalPort $LocalPort -ExpectedTitle $expectedTitle).ok
}

# ------------------------------------------------------------------- guards
if (!(Test-Path -LiteralPath (Join-Path $repoRoot 'package.json'))) { throw "not a repository checkout: $repoRoot" }
New-Item -ItemType Directory -Path $stateRoot, $logsRoot, $releasesRoot, $buildRoot -Force | Out-Null

$dirty = @(Invoke-Git -RepoPath $repoRoot -GitArgs @('status', '--porcelain', '--untracked-files=no'))
if ($dirty.Count -gt 0) { throw "tracked working tree is not clean; refusing to deploy:`n$($dirty -join "`n")" }

$headSha = (Invoke-Git -RepoPath $repoRoot -GitArgs @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
$headBranch = (Invoke-Git -RepoPath $repoRoot -GitArgs @('rev-parse', '--abbrev-ref', 'HEAD') | Select-Object -First 1).Trim()

Write-DeployLog -LogPath $deployLogPath -Event @{
    event      = 'deploy-start'
    repoRoot   = $repoRoot
    headSha    = $headSha
    headBranch = $headBranch
    ref        = $Ref
    dryRun     = [bool]$DryRun
}

# ------------------------------------------------------- resolve build source
$sourcePath = $repoRoot
$targetSha = $headSha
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
    if ($DryRun) {
        Write-Output "dry run: repo=$repoRoot head=$headSha branch=$headBranch"
        Write-Output "dry run: would build $targetSha from $sourcePath into $stagePath"
        Write-Output "dry run: would validate, archive under $releasesRoot, switch $livePath and verify $PublicUrl"
        Save-DeployState -State (Read-DeployState -StatePath $deployStatePath) -StatePath $deployStatePath -Action 'dry-run'
        $script:result.status = 'dry-run'
        $script:result.exitCode = 0
        exit 0
    }

    if (Test-Path -LiteralPath $stagePath) {
        Write-Output "removing stale staging directory $stagePath"
        Remove-Item -LiteralPath $stagePath -Recurse -Force
    }

    # --------------------------------------------------------------- build
    Push-Location -LiteralPath $sourcePath
    try {
        if (!$SkipInstall) {
            Write-Output "npm ci ($sourcePath)"
            & npm ci | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "npm ci failed ($LASTEXITCODE) in $sourcePath" }
        }
        Write-Output 'typecheck (tsc --noEmit)'
        & npm exec -- tsc --noEmit | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "typecheck failed ($LASTEXITCODE)" }
        Write-Output "vite build --outDir $stagePath --emptyOutDir"
        & npm exec -- vite build --outDir $stagePath --emptyOutDir | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "vite build failed ($LASTEXITCODE)" }
    } finally { Pop-Location }

    # ------------------------------------------------------------ validate
    $validation = Test-ReleaseDir -Path $stagePath -ExpectedTitle $expectedTitle
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'staged'; stagePath = $stagePath; commit = $targetSha; valid = $validation.ok
        errors = $validation.errors; fileCount = $validation.fileCount; referenced = $validation.referenced
    }
    if (!$validation.ok) { throw "staged release failed validation: $($validation.errors -join '; ')" }
    Write-Output "staged release validated ($($validation.fileCount) files, $($validation.referenced) asset references)"

    if (!(Ensure-OriginRunning)) { throw "local origin on port $LocalPort is not serving; deploy aborted before switching" }

    # ------------------------------------------------------------ archive
    $releaseId = "$stamp-$($targetSha.Substring(0, 7))"
    $releasePath = Join-Path $releasesRoot $releaseId
    Copy-Release -Source $stagePath -Destination $releasePath
    Write-Output "release archived: $releasePath"

    $state = Read-DeployState -StatePath $deployStatePath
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
    $script:liveBackup = Invoke-DistSwitch -Repo $repoRoot -Stage $stagePath -Live $livePath -Stamp $stamp

    # -------------------------------------------------------------- verify
    Start-Sleep -Seconds 1
    $localCheck = Test-SiteTitle -Url "http://127.0.0.1:$LocalPort/" -TimeoutSec 8 -ExpectedTitle $expectedTitle
    Write-Output "local after switch: status=$($localCheck.statusCode) title=$($localCheck.titleMatch)"
    $publicCheck = if ($localCheck.ok) { Wait-ForPublicSite -Url $PublicUrl -ExpectedTitle $expectedTitle -Attempts $PublicVerifyAttempts -TimeoutSec $HttpTimeoutSec } else { $localCheck }

    $ok = ($localCheck.ok -and $publicCheck.ok)
    $state.status = if ($ok) { 'deployed' } else { 'failed' }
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
        Write-Output "verification failed (local=$($localCheck.ok) public=$($publicCheck.ok)); restoring the previous release"
        if ($script:liveBackup -and (Test-Path -LiteralPath $script:liveBackup)) {
            Restore-DistBackup -Repo $repoRoot -Live $livePath -Backup $script:liveBackup -Stamp $stamp
            $script:liveBackup = $null
            Start-Sleep -Seconds 1
            $restoredLocal = Test-SiteTitle -Url "http://127.0.0.1:$LocalPort/" -TimeoutSec 8 -ExpectedTitle $expectedTitle
            $restoredPublic = Wait-ForPublicSite -Url $PublicUrl -ExpectedTitle $expectedTitle -Attempts $PublicVerifyAttempts -TimeoutSec $HttpTimeoutSec
            Write-Output "after restore: local=$($restoredLocal.ok) public=$($restoredPublic.ok)"
            $state.releasePath = $previousReleasePath
            $state.deployedCommit = $previousCommit
            $state.status = if ($restoredLocal.ok -and $restoredPublic.ok) { 'restored-after-failure' } else { 'broken' }
            $state.previousReleasePath = $releasePath
            $state.previousCommit = $targetSha
            $script:result.local = $restoredLocal.statusCode
            $script:result.public = $restoredPublic.statusCode
        } else {
            $state.status = 'broken'
            $script:result.status = 'broken'
            Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
            Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'deploy-broken'; commit = $targetSha; reason = 'verification failed and no live backup was available' }
            throw 'deploy failed and the live release could not be restored'
        }
        $script:result.status = $state.status
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
        Write-DeployLog -LogPath $deployLogPath -Event @{
            event = 'deploy-failed'; commit = $targetSha; localOk = $localCheck.ok; publicOk = $publicCheck.ok
            localStatus = $localCheck.statusCode; publicStatus = $publicCheck.statusCode; status = $state.status
        }
        $script:result.exitCode = 4
        exit 4
    }

    $script:result.status = 'deployed'
    $script:result.exitCode = 0
    Save-DeployState -State $state -StatePath $deployStatePath -Action 'deploy'
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'deployed'; commit = $targetSha; releasePath = $releasePath
        previousReleasePath = $previousReleasePath; previousCommit = $previousCommit
        localStatus = $localCheck.statusCode; publicStatus = $publicCheck.statusCode
    }
    Write-Output "deployed $targetSha -> $releasePath"
    Write-Output "local=$($localCheck.statusCode) title=$($localCheck.titleMatch); public=$($publicCheck.statusCode) title=$($publicCheck.titleMatch)"
    exit 0
} finally {
    if ($script:liveBackup -and (Test-Path -LiteralPath $script:liveBackup)) {
        try { Remove-Item -LiteralPath $script:liveBackup -Recurse -Force } catch { Write-Output "warning: could not remove $($script:liveBackup): $($_.Exception.Message)" }
    }
    if (Test-Path -LiteralPath $stagePath) {
        try { Remove-Item -LiteralPath $stagePath -Recurse -Force } catch { Write-Output "warning: could not remove ${stagePath}: $($_.Exception.Message)" }
    }
    $failedPark = Join-Path $repoRoot "dist.failed-$stamp"
    if (Test-Path -LiteralPath $failedPark) {
        try { Remove-Item -LiteralPath $failedPark -Recurse -Force } catch { Write-Output "warning: could not remove ${failedPark}: $($_.Exception.Message)" }
    }
    if ($script:tempWorktree) {
        try { Invoke-Git -RepoPath $repoRoot -GitArgs @('worktree', 'remove', '--force', $script:tempWorktree) | Out-Null } catch { Write-Output "warning: could not remove temp worktree: $($_.Exception.Message)" }
    }
}
