param([switch]$OpenBrowser)

$ErrorActionPreference = 'Stop'
$engineRoot = Split-Path $PSScriptRoot -Parent
$engineDist = Join-Path $engineRoot 'dist'
$engineConfig = Join-Path $env:USERPROFILE '.cloudflared\engine-lab.yml'
$engineTunnelId = '33dd3150-6097-4c70-94d2-47d08d686391'
$engineUrl = 'https://engine.webproject.id.lv/'
$engineLogDir = Join-Path $engineRoot 'artifacts\hosting'
$engineNode = (Get-Command node.exe -ErrorAction Stop).Source
$engineCloudflared = (Get-Command cloudflared.exe -ErrorAction Stop).Source
$engineNpmCli = Join-Path (Split-Path $engineNode -Parent) 'node_modules\npm\bin\npm-cli.js'

if (!(Test-Path -LiteralPath (Join-Path $engineDist 'index.html'))) {
    throw 'Build the game first: npm run build'
}
if (!(Test-Path -LiteralPath $engineConfig)) {
    throw "Tunnel configuration is missing: $engineConfig"
}
New-Item -ItemType Directory -Path $engineLogDir -Force | Out-Null

$engineListener = Get-NetTCPConnection -State Listen -LocalPort 4173 -ErrorAction SilentlyContinue
if ($engineListener) {
    $enginePage = Invoke-WebRequest 'http://127.0.0.1:4173/' -UseBasicParsing -TimeoutSec 5
    if ($enginePage.Content -notmatch '<title>ENGINE FAILURE LAB</title>') {
        throw 'Port 4173 is occupied by another application.'
    }
} else {
    $engineServerArgs = @(
        ('"' + $engineNpmCli + '"'), 'exec', '--yes', '--package=http-server@14.1.1', '--',
        'http-server', ('"' + $engineDist + '"'), '-a', '127.0.0.1', '-p', '4173',
        '-c-1', '-d', 'false', '--no-dotfiles'
    )
    Start-Process -FilePath $engineNode -ArgumentList $engineServerArgs -WorkingDirectory $engineRoot `
        -WindowStyle Hidden -RedirectStandardOutput (Join-Path $engineLogDir 'server.out.log') `
        -RedirectStandardError (Join-Path $engineLogDir 'server.err.log') | Out-Null
    $engineReady = $false
    for ($engineAttempt = 0; $engineAttempt -lt 30; $engineAttempt++) {
        try {
            $enginePage = Invoke-WebRequest 'http://127.0.0.1:4173/' -UseBasicParsing -TimeoutSec 2
            if ($enginePage.StatusCode -eq 200 -and $enginePage.Content -match '<title>ENGINE FAILURE LAB</title>') {
                $engineReady = $true
                break
            }
        } catch { }
        Start-Sleep -Seconds 1
    }
    if (!$engineReady) { throw "Game server failed to start. See $engineLogDir" }
}

$engineTunnel = Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" |
    Where-Object { $_.CommandLine -like "*$engineTunnelId*" }
if (!$engineTunnel) {
    Start-Process -FilePath $engineCloudflared -ArgumentList @(
        'tunnel', '--config', ('"' + $engineConfig + '"'), 'run', $engineTunnelId
    ) -WorkingDirectory $engineRoot -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $engineLogDir 'tunnel.out.log') `
        -RedirectStandardError (Join-Path $engineLogDir 'tunnel.err.log') | Out-Null
}

Write-Output "Game server ready; tunnel started: $engineUrl"
if ($OpenBrowser) { Start-Process $engineUrl }
