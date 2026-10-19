<#
.SYNOPSIS
    Roll ENGINE FAILURE LAB back to the last known-good release.

.DESCRIPTION
    Uses the state written by ops/deploy.ps1. The last known-good release
    (`previousReleasePath`) is validated first; if it is missing or invalid the
    rollback is refused instead of guessing.

    Steps:
      1. Refuse unless a validated previous release exists.
      2. Archive the currently live content so it can be redeployed later.
      3. Stage a copy of the previous release and validate it.
      4. Switch by renaming sibling directories on the same volume.
      5. Verify local + public HTTP 200 with the expected title; on failure put
         the pre-rollback content back.
      6. Record the rollback in state/deploy.json and logs/deploy.jsonl, and swap
         the state so `deploy.ps1` can move forward again.

    The existing Cloudflare tunnel is never restarted, created or modified.

.PARAMETER RepoRoot
    Primary checkout (default C:\Users\super\Desktop\enginedurability).

.PARAMETER DryRun
    Report what would be rolled back; change nothing.
#>
[CmdletBinding()]
param(
    [string]$RepoRoot = 'C:\Users\super\Desktop\enginedurability',
    [string]$StateDir = (Join-Path $env:USERPROFILE '.engine-failure-lab'),
    [string]$PublicUrl = 'https://engine.webproject.id.lv/',
    [int]$LocalPort = 4173,
    [int]$HttpTimeoutSec = 15,
    [int]$PublicVerifyAttempts = 5,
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
$deployStatePath = Join-Path $stateRoot 'deploy.json'
$deployLogPath = Join-Path $logsRoot 'deploy.jsonl'
$livePath = Join-Path $repoRoot 'dist'
$stagePath = Join-Path $repoRoot 'dist.next'
$startScript = Join-Path $repoRoot 'scripts\start-public.ps1'
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$script:liveBackup = $null

if (!(Test-Path -LiteralPath (Join-Path $repoRoot 'package.json'))) { throw "not a repository checkout: $repoRoot" }
New-Item -ItemType Directory -Path $stateRoot, $logsRoot, $releasesRoot -Force | Out-Null

$state = Read-DeployState -StatePath $deployStatePath
$targetRelease = $state.previousReleasePath

# --- refuse when there is nothing verified to go back to -------------------
if (!$targetRelease -or !(Test-Path -LiteralPath $targetRelease)) {
    Save-DeployState -State $state -StatePath $deployStatePath -Action 'rollback-refused'
    Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'rollback-refused'; reason = 'no previous release path in state'; previousReleasePath = $targetRelease }
    Write-Output "rollback refused: no previous release recorded in $deployStatePath"
    exit 3
}
$targetValidation = Test-ReleaseDir -Path $targetRelease -ExpectedTitle $expectedTitle
if (!$targetValidation.ok) {
    Save-DeployState -State $state -StatePath $deployStatePath -Action 'rollback-refused'
    Write-DeployLog -LogPath $deployLogPath -Event @{ event = 'rollback-refused'; reason = 'previous release failed validation'; previousReleasePath = $targetRelease; errors = $targetValidation.errors }
    Write-Output "rollback refused: previous release at $targetRelease is not valid: $($targetValidation.errors -join '; ')"
    exit 3
}

$currentRelease = $state.releasePath
$currentCommit = $state.deployedCommit
$targetCommit = $state.previousCommit
Write-Output "rollback plan: $currentCommit ($currentRelease) -> $targetCommit ($targetRelease)"
Write-DeployLog -LogPath $deployLogPath -Event @{
    event = 'rollback-start'; fromCommit = $currentCommit; fromReleasePath = $currentRelease
    toCommit = $targetCommit; toReleasePath = $targetRelease; dryRun = [bool]$DryRun
}

if ($DryRun) {
    Write-Output 'dry run: nothing was switched'
    exit 0
}

try {
    # Make sure the origin is up so the post-switch verification is meaningful.
    $origin = Test-LocalOrigin -LocalPort $LocalPort -ExpectedTitle $expectedTitle
    if (!$origin.ok -and $origin.listener -and (Test-Path -LiteralPath $startScript)) {
        Write-Output 'origin responds but the page check fails; continuing, the rollback may fix it'
    } elseif (!$origin.listener -and (Test-Path -LiteralPath $startScript)) {
        Write-Output 'origin is not listening; starting it with scripts\start-public.ps1'
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $startScript | Out-Null
        Start-Sleep -Seconds 2
    }

    if (Test-Path -LiteralPath $stagePath) {
        Write-Output "removing stale staging directory $stagePath"
        Remove-Item -LiteralPath $stagePath -Recurse -Force
    }

    # --- archive the content we are rolling back FROM ----------------------
    $rolledBackFromPath = $null
    $rolledBackFromCommit = $currentCommit
    if (Test-Path -LiteralPath $livePath) {
        $rolledBackFromPath = Join-Path $releasesRoot "$stamp-rolledback-from-$($currentCommit)"
        Copy-Release -Source $livePath -Destination $rolledBackFromPath
        Write-Output "archived the rolled-back-from release: $rolledBackFromPath"
    }

    # --- stage the previous release and switch -----------------------------
    Copy-Release -Source $targetRelease -Destination $stagePath
    $stageValidation = Test-ReleaseDir -Path $stagePath -ExpectedTitle $expectedTitle
    if (!$stageValidation.ok) { throw "staged rollback release failed validation: $($stageValidation.errors -join '; ')" }
    Write-Output "switching $stagePath -> $livePath"
    $script:liveBackup = Invoke-DistSwitch -Repo $repoRoot -Stage $stagePath -Live $livePath -Stamp $stamp

    # --- verify ------------------------------------------------------------
    Start-Sleep -Seconds 1
    $localCheck = Test-SiteTitle -Url "http://127.0.0.1:$LocalPort/" -TimeoutSec 8 -ExpectedTitle $expectedTitle
    $publicCheck = if ($localCheck.ok) { Wait-ForPublicSite -Url $PublicUrl -ExpectedTitle $expectedTitle -Attempts $PublicVerifyAttempts -TimeoutSec $HttpTimeoutSec } else { $localCheck }
    Write-Output "after rollback: local=$($localCheck.statusCode) title=$($localCheck.titleMatch); public=$($publicCheck.statusCode) title=$($publicCheck.titleMatch)"

    if ($localCheck.ok -and $publicCheck.ok) {
        $state.status = 'rolled-back'
        $state.deployedCommit = $targetCommit
        $state.deployedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
        $state.releasePath = $targetRelease
        $state.previousReleasePath = $rolledBackFromPath
        $state.previousCommit = $rolledBackFromCommit
        $state.previousReleaseAtUtc = $state.deployedAtUtc
        Save-DeployState -State $state -StatePath $deployStatePath -Action 'rollback'
        Write-DeployLog -LogPath $deployLogPath -Event @{
            event = 'rolled-back'; toCommit = $targetCommit; toReleasePath = $targetRelease
            fromCommit = $rolledBackFromCommit; fromReleasePath = $rolledBackFromPath
            localStatus = $localCheck.statusCode; publicStatus = $publicCheck.statusCode
        }
        Write-Output "rolled back to $targetCommit; public site verified"
        exit 0
    }

    # --- verification failed: put the pre-rollback content back ------------
    Write-Output 'rollback verification failed; restoring the pre-rollback release'
    if ($script:liveBackup -and (Test-Path -LiteralPath $script:liveBackup)) {
        Restore-DistBackup -Repo $repoRoot -Live $livePath -Backup $script:liveBackup -Stamp $stamp
        $script:liveBackup = $null
        Start-Sleep -Seconds 1
        $restoredLocal = Test-SiteTitle -Url "http://127.0.0.1:$LocalPort/" -TimeoutSec 8 -ExpectedTitle $expectedTitle
        $restoredPublic = Wait-ForPublicSite -Url $PublicUrl -ExpectedTitle $expectedTitle -Attempts $PublicVerifyAttempts -TimeoutSec $HttpTimeoutSec
        Write-Output "after restore: local=$($restoredLocal.ok) public=$($restoredPublic.ok)"
    }
    $state.status = 'rollback-failed-restored'
    Save-DeployState -State $state -StatePath $deployStatePath -Action 'rollback'
    Write-DeployLog -LogPath $deployLogPath -Event @{
        event = 'rollback-failed'; toCommit = $targetCommit; localStatus = $localCheck.statusCode; publicStatus = $publicCheck.statusCode; restored = $state.status
    }
    Write-Output 'rollback failed; the previous live release was put back'
    exit 5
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
}
