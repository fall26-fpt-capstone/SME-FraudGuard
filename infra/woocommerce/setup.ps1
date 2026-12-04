$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function New-LocalSecret {
    $bytes = New-Object byte[] 24
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

Push-Location $PSScriptRoot
try {
    $environmentFile = Join-Path $PSScriptRoot '.env'
    if (-not (Test-Path -LiteralPath $environmentFile)) {
        $template = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '.env.example'))
        foreach ($key in @('SHOP_ADMIN_PASSWORD', 'MYSQL_PASSWORD', 'MYSQL_ROOT_PASSWORD')) {
            $template = $template.Replace("$key=", "$key=$(New-LocalSecret)")
        }
        [IO.File]::WriteAllText($environmentFile, $template, [Text.UTF8Encoding]::new($false))
        Write-Host 'Created ignored .env with random local credentials. Existing credentials are never reset.'
    }
    & docker compose config --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Invalid Compose configuration or missing .env values.' }
    & docker compose up -d --wait --wait-timeout 180
    if ($LASTEXITCODE -ne 0) { throw 'Shop containers did not become healthy. Check docker compose logs.' }
    & docker compose run --rm cli sh /workspace/bootstrap.sh
    if ($LASTEXITCODE -ne 0) { throw 'Shop setup failed. Fix the reported error and rerun setup.ps1.' }
    Write-Host 'Shop ready. Use SHOP_URL from .env; append /wp-admin/ for administration.'
    Write-Host 'Read SHOP_ADMIN_USER and SHOP_ADMIN_PASSWORD privately from .env; do not paste them into chat or Git.'
} finally {
    Pop-Location
}
