<#
.SYNOPSIS
    Isolated verification harness for ops\deploy.ps1.

.DESCRIPTION
    Runs a deploy against an ISOLATED origin so that the public game is never
    used as a test bed:

      * its own port (default 4273) - never 4173;
      * its own live and staging directories under <WorkRoot>;
      * its own state, log, release and backup directories under <WorkRoot>;
      * no tunnel at all - the isolated origin is a plain http-server;
      * the deploy is told to skip the public check, so the live public URL is
        never probed by the deploy itself.

    The harness probes the live origin and the public URL before and after the
    run and fails if either of them is not HTTP 200: the point of the harness
    is to prove that a deploy can be verified without ever touching the live
    site.

    Modes:
      normal       a plain deploy against the isolated origin
      forced-kill  the isolated origin is killed right after the release switch
                   (the incident of 2026-10-19T23:28:43Z, reproduced safely)
      negative     the staged release is invalid (no index.html), so the deploy
                   must refuse and keep the previous release

.NOTES
    Nothing here is scheduled and nothing here touches the tunnel, the live
    origin or the live state directory.
#>
[CmdletBinding()]
param(
    [ValidateSet('normal', 'forced-kill', 'negative')]
    [string]$Mode = 'normal',
    [string]$RepoRoot = 'C:\Users\super\Desktop\enginedurability',
    [string]$WorkRoot = (Join-Path $env:TEMP 'engine-lab-deploy-verify'),
    [int]$Port = 4273,
    [int]$LivePort = 4173,
    [string]$PublicUrl = 'https://engine.webproject.id.lv/',
    [switch]$RunGate,
    [switch]$KeepWorkRoot
)

$ErrorActionPreference = 'Stop'
$expectedTitle = '<title>ENGINE FAILURE LAB</title>'

$opsDir = $PSScriptRoot
$deployScript = Join-Path $opsDir 'deploy.ps1'
$libPath = Join-Path $opsDir 'lib-deploy.ps1'
if (!(Test-Path -LiteralPath $deployScript)) { throw "deploy script is missing: $deployScript" }
. $libPath

$workLive = Join-Path $WorkRoot 'dist'
$workStage = Join-Path $WorkRoot 'dist.next'
$stateDir = Join-Path $WorkRoot 'state'
$logsRoot = Join-Path $stateDir 'logs'
$releasesRoot = Join-Path $stateDir 'releases'
$startScript = Join-Path $WorkRoot 'start-origin.ps1'
$deployLogPath = Join-Path $logsRoot 'deploy.jsonl'

function Get-HttpStatus {
    param([string]$Url, [int]$TimeoutSec = 15)
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSec
        return [int]$response.StatusCode
    } catch {
        return 0
    }
}

function Get-ListenerPid {
    param([int]$Port)
    $listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) { return [int]$listener.OwningProcess }
    return $null
}

function Stop-IsolatedOrigin {
    param([int]$Port)
    $pidToStop = Get-ListenerPid -Port $Port
    if ($pidToStop) {
        try { Stop-Process -Id $pidToStop -Force -ErrorAction SilentlyContinue } catch { }
    }
    # the npm wrapper of the isolated server keeps running; stop it too
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like "*http-server*" -and $_.CommandLine -like "*$Port*" } |
        ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch { } }
}

function Start-IsolatedOrigin {
    param([string]$Script, [int]$Port, [string]$Directory)
    # The start script is started detached with its own log files: the server it
    # starts lives for hours, and a standard handle inherited from this process
    # would keep the caller's output pipe open forever.
    $outLog = Join-Path $WorkRoot 'origin-start.out.log'
    $errLog = Join-Path $WorkRoot 'origin-start.err.log'
    $proc = Start-Process -FilePath 'powershell.exe' `
        -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', "`"$Script`"") `
        -WindowStyle Hidden -PassThru -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    $proc | Wait-Process -Timeout 60 -ErrorAction SilentlyContinue
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        if ((Get-HttpStatus -Url "http://127.0.0.1:$Port/" -TimeoutSec 3) -eq 200) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

Write-Host "=== isolated deploy verification ($Mode) ==="
Write-Host "work root : $WorkRoot"
Write-Host "origin    : http://127.0.0.1:$Port/  (live origin on $LivePort and the tunnel are never touched)"

# ---------------------------------------------------------------- prepare
# A leftover origin of an earlier run still holds its directory: stop it first.
Stop-IsolatedOrigin -Port $Port
if (Test-Path -LiteralPath $WorkRoot) { Remove-Item -LiteralPath $WorkRoot -Recurse -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Path $WorkRoot, $workLive, $stateDir, $logsRoot, $releasesRoot -Force | Out-Null

# the isolated origin serves its own live directory
$nodeExe = (Get-Command node.exe -ErrorAction Stop).Source
$npmCli = Join-Path (Split-Path -Parent $nodeExe) 'node_modules\npm\bin\npm-cli.js'
$startBody = @"
`$ErrorActionPreference = 'Stop'
`$engineNode = '$nodeExe'
`$engineNpmCli = '$npmCli'
`$engineDist = '$workLive'
`$engineArgs = @(
    ('"' + `$engineNpmCli + '"'), 'exec', '--yes', '--package=http-server@14.1.1', '--',
    'http-server', ('"' + `$engineDist + '"'), '-a', '127.0.0.1', '-p', '$Port',
    '-c-1', '-d', 'false', '--no-dotfiles'
)
Start-Process -FilePath `$engineNode -ArgumentList `$engineArgs -WorkingDirectory '$RepoRoot' -WindowStyle Hidden -RedirectStandardOutput (Join-Path '$WorkRoot' 'origin.out.log') -RedirectStandardError (Join-Path '$WorkRoot' 'origin.err.log') | Out-Null
"@
Set-Content -LiteralPath $startScript -Value $startBody -Encoding UTF8

# seed the isolated live directory with the current build, so the switch has a
# release to park
$seed = Join-Path $RepoRoot 'dist'
if (Test-Path -LiteralPath $seed) {
    Copy-Item -Path (Join-Path $seed '*') -Destination $workLive -Recurse -Force
}
if (!(Test-Path -LiteralPath (Join-Path $workLive 'index.html'))) {
    Write-Host "seeding the isolated origin with a minimal release"
    Set-Content -LiteralPath (Join-Path $workLive 'index.html') -Value "<html><head>$expectedTitle</head><body>isolated</body></html>" -Encoding UTF8
    Set-Content -LiteralPath (Join-Path $workLive 'asset.txt') -Value 'isolated' -Encoding UTF8
}

if (!(Start-IsolatedOrigin -Script $startScript -Port $Port -Directory $workLive)) {
    Write-Host 'the isolated origin did not start'
    exit 1
}
Write-Host "isolated origin up: HTTP $(Get-HttpStatus -Url "http://127.0.0.1:$Port/")"

# ------------------------------------------------------- the live site guard
$liveBefore = Get-HttpStatus -Url "http://127.0.0.1:$LivePort/"
$publicBefore = Get-HttpStatus -Url $PublicUrl
Write-Host "live origin before: $liveBefore   public before: $publicBefore"
if ($liveBefore -ne 200 -or $publicBefore -ne 200) {
    Write-Host 'the live site is not healthy - refusing to run the verification'
    Stop-IsolatedOrigin -Port $Port
    exit 1
}

# ------------------------------------------------------------------- run
$deployArgs = @(
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', $deployScript,
    '-RepoRoot', $RepoRoot,
    '-LivePath', $workLive,
    '-StagePath', $workStage,
    '-StateDir', $stateDir,
    '-LocalPort', $Port,
    '-PublicUrl', $PublicUrl,
    '-SkipPublicCheck',
    '-Verification',
    '-OriginStartScript', $startScript,
    '-DeployLockPath', (Join-Path $stateDir 'deploy.lock'),
    '-ReliabilityLogPath', (Join-Path $logsRoot 'reliability.jsonl')
)

# ------------------------------------------------- the deterministic gate
if ($RunGate) {
    Write-Host ''
    Write-Host '--- release-candidate gate (npm run verify:release) ---'
    $gateOut = Join-Path $WorkRoot 'gate.out.log'
    Push-Location -LiteralPath $RepoRoot
    try {
        & npm run verify:release 1> $gateOut 2>&1
        $gateExit = $LASTEXITCODE
    } finally { Pop-Location }
    Get-Content -LiteralPath $gateOut -ErrorAction SilentlyContinue | Select-Object -Last 12 | ForEach-Object { Write-Host "  $_" }
    Write-Host "gate exit code: $gateExit"
    if ($gateExit -ne 0) {
        Write-Host 'the release-candidate gate is red - the verification stops here'
        Stop-IsolatedOrigin -Port $Port
        if (!$KeepWorkRoot) { Remove-Item -LiteralPath $WorkRoot -Recurse -Force -ErrorAction SilentlyContinue }
        exit 1
    }
}

$watcher = $null
if ($Mode -eq 'forced-kill') {
    # Kill the ISOLATED origin right after the release switch.
    $watcherScript = Join-Path $WorkRoot 'kill-isolated-origin.ps1'
    $watcherBody = @"
`$seen = @(Get-Content -LiteralPath '$deployLogPath' -ErrorAction SilentlyContinue).Count
`$deadline = (Get-Date).AddMinutes(15)
while ((Get-Date) -lt `$deadline) {
    `$lines = @(Get-Content -LiteralPath '$deployLogPath' -ErrorAction SilentlyContinue)
    if (`$lines.Count -gt `$seen) {
        `$new = `$lines[`$seen..(`$lines.Count - 1)]
        `$seen = `$lines.Count
        if (`$new | Where-Object { `$_ -match '"event":"switched"' }) {
            Start-Sleep -Milliseconds 150
            `$listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
            if (`$listener) {
                Stop-Process -Id `$listener.OwningProcess -Force -ErrorAction SilentlyContinue
                Set-Content -LiteralPath '$WorkRoot\kill-result.txt' -Value "killed pid `$(`$listener.OwningProcess) on port $Port" -Encoding UTF8
                exit 0
            }
        }
    }
    Start-Sleep -Milliseconds 150
}
exit 2
"@
    Set-Content -LiteralPath $watcherScript -Value $watcherBody -Encoding UTF8
    $watcher = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', "`"$watcherScript`"") -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $WorkRoot 'killer.out.log') -RedirectStandardError (Join-Path $WorkRoot 'killer.err.log')
    Write-Host "watcher started (kills the isolated origin after the switch)"
}

if ($Mode -eq 'negative') {
    # a staged release without index.html, through a temporary npm shim
    $shim = Join-Path $WorkRoot 'npm-shim'
    New-Item -ItemType Directory -Path $shim -Force | Out-Null
    $shimBody = @"
@echo off
setlocal
if "%~1"=="ci" exit /b 0
set "OUTDIR="
:parse
if "%~1"=="" goto afterparse
if "%~1"=="--outDir" set "OUTDIR=%~2"
shift
goto parse
:afterparse
if not "%OUTDIR%"=="" (
  if not exist "%OUTDIR%" mkdir "%OUTDIR%"
  echo a > "%OUTDIR%\a.txt"
  echo b > "%OUTDIR%\b.txt"
  echo c > "%OUTDIR%\c.txt"
  echo d > "%OUTDIR%\d.txt"
)
exit /b 0
"@
    Set-Content -LiteralPath (Join-Path $shim 'npm.cmd') -Value $shimBody -Encoding ASCII
    $env:PATH = "$shim;$env:PATH"
    Write-Host 'npm shim active: the staged release will have no index.html'
}

$deployOut = Join-Path $WorkRoot 'deploy.out.log'
$deployErr = Join-Path $WorkRoot 'deploy.err.log'
# The deploy is started as a process with file redirection and waited for as a
# process: a pipeline would wait for the output pipe to reach EOF, and a build
# tool that outlives its command would hold that pipe open for hours.
$deployProc = Start-Process -FilePath 'powershell.exe' -ArgumentList $deployArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput $deployOut -RedirectStandardError $deployErr
$deployProc | Wait-Process -Timeout 1200 -ErrorAction SilentlyContinue
if (!$deployProc.HasExited) {
    Write-Host 'the deploy did not finish within 20 minutes'
    try { Stop-Process -Id $deployProc.Id -Force -ErrorAction SilentlyContinue } catch { }
    $deployExit = 124
} else {
    $deployExit = $deployProc.ExitCode
}
if ($Mode -eq 'negative') { $env:PATH = $env:PATH -replace "^$([regex]::Escape($shim));", '' }
if ($watcher) { try { $watcher | Wait-Process -Timeout 30 -ErrorAction SilentlyContinue } catch { } }

Write-Host ''
Write-Host '--- deploy output ---'
Get-Content -LiteralPath $deployOut -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "  $_" }
Write-Host "deploy exit code: $deployExit"

# ------------------------------------------------------------- assertions
$state = $null
if (Test-Path -LiteralPath (Join-Path $stateDir 'state\deploy.json')) {
    $state = Get-Content -LiteralPath (Join-Path $stateDir 'state\deploy.json') -Raw | ConvertFrom-Json
}
$isolatedStatus = Get-HttpStatus -Url "http://127.0.0.1:$Port/"
$liveAfter = Get-HttpStatus -Url "http://127.0.0.1:$LivePort/"
$publicAfter = Get-HttpStatus -Url $PublicUrl
$killResult = if (Test-Path -LiteralPath (Join-Path $WorkRoot 'kill-result.txt')) { Get-Content -LiteralPath (Join-Path $WorkRoot 'kill-result.txt') -Raw } else { $null }

Write-Host ''
Write-Host '--- results ---'
Write-Host "  isolated origin        : HTTP $isolatedStatus"
Write-Host "  isolated deploy status : $($state.status)  commit=$($state.deployedCommit)"
Write-Host "  isolated last attempt  : $($state.lastAttempt.outcome)  error=$($state.lastError)"
Write-Host "  isolated backup        : $($state.liveBackupPath)"
if ($killResult) { Write-Host "  forced kill            : $killResult" }
Write-Host "  live origin            : before $liveBefore -> after $liveAfter"
Write-Host "  public URL             : before $publicBefore -> after $publicAfter"

$failures = @()
if ($liveAfter -ne 200) { $failures += 'the live origin is not 200 after the run' }
if ($publicAfter -ne 200) { $failures += 'the public URL is not 200 after the run' }
if ($Mode -eq 'normal' -and $deployExit -ne 0) { $failures += "the deploy exited $deployExit" }
if ($Mode -eq 'forced-kill' -and $deployExit -ne 0) { $failures += "the deploy exited $deployExit" }
if ($Mode -eq 'forced-kill' -and -not $killResult) { $failures += 'the isolated origin was not killed' }
if ($Mode -eq 'forced-kill' -and "$($state.status)" -ne 'deployed') { $failures += "the status is '$($state.status)' instead of deployed" }
if ($Mode -eq 'negative' -and $deployExit -ne 3) { $failures += "the deploy exited $deployExit instead of 3" }
if ($Mode -eq 'negative' -and "$($state.lastAttempt.outcome)" -ne 'refused-invalid-release') { $failures += "the last attempt was '$($state.lastAttempt.outcome)' instead of refused-invalid-release" }
if ($Mode -eq 'negative' -and "$($state.status)" -eq 'deployed') { $failures += 'the status says deployed although nothing was switched in' }
if ($Mode -eq 'negative' -and -not "$($state.lastError)") { $failures += 'the refused attempt was not recorded in lastError' }
if ($Mode -eq 'negative' -and $isolatedStatus -ne 200) { $failures += 'the isolated origin is not 200 after the refused deploy' }

Stop-IsolatedOrigin -Port $Port
Start-Sleep -Seconds 1
if ($failures.Count -gt 0) {
    Write-Host ''
    Write-Host 'VERIFICATION FAILED:'
    foreach ($failure in $failures) { Write-Host "  - $failure" }
    if (!$KeepWorkRoot) { Remove-Item -LiteralPath $WorkRoot -Recurse -Force -ErrorAction SilentlyContinue }
    exit 1
}
Write-Host ''
Write-Host 'VERIFICATION PASSED (the live site was never touched)'
if (!$KeepWorkRoot) { Remove-Item -LiteralPath $WorkRoot -Recurse -Force -ErrorAction SilentlyContinue }
exit 0
