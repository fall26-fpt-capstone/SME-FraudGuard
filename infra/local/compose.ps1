param(
    [ValidateSet('up', 'stop', 'status', 'build', 'logs')]
    [string]$Action = 'up',
    [string]$RuntimeEnv = (Join-Path $env:LOCALAPPDATA 'FraudGuard\compose-local\compose.env'),
    [ValidateSet('postgres', 'backend', 'dashboard', 'landing', 'shop-db', 'miumart', 'webhook-worker', 'ai')]
    [string[]]$Service,
    [switch]$WithoutAi,
    [switch]$Rebuild
)
$ErrorActionPreference = 'Stop'
$repository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$shopEnv = Join-Path $repository 'infra\woocommerce\.env'
if (!(Test-Path -LiteralPath $RuntimeEnv) -or !(Test-Path -LiteralPath $shopEnv)) {
    throw 'Private runtime or Miu Mart environment is missing. See the local Compose section in README.md.'
}
$composeArgs = @('compose', '--project-directory', $repository, '-f', (Join-Path $repository 'compose.yaml'), '--env-file', $shopEnv, '--env-file', $RuntimeEnv)
if (!$WithoutAi) { $composeArgs += @('--profile', 'ai') }
switch ($Action) {
    'up' {
        $composeArgs += @('up', '-d', '--wait', '--wait-timeout', '180')
        if ($Rebuild) { $composeArgs += '--build' }
    }
    'stop' { $composeArgs += 'stop' }
    'status' { $composeArgs += 'ps' }
    'build' { $composeArgs += 'build' }
    'logs' { $composeArgs += @('logs', '--tail', '80') }
}
if ($Service) { $composeArgs += $Service }
# Windows PowerShell treats native progress on stderr as errors when redirected.
$previousPreference = $ErrorActionPreference
try {
    $ErrorActionPreference = 'Continue'
    & docker @composeArgs
    $composeExitCode = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $previousPreference
}
if ($composeExitCode -ne 0) { throw "Compose $Action failed (exit $composeExitCode)." }
