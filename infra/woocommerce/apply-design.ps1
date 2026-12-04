$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & docker compose config --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Invalid Compose configuration.' }
    & docker compose up -d --wait --wait-timeout 180
    if ($LASTEXITCODE -ne 0) { throw 'Shop containers did not become healthy.' }
    & docker compose run --rm cli wp eval-file /workspace/apply-design.php
    if ($LASTEXITCODE -ne 0) { throw 'Design installation failed.' }
    & docker compose run --rm cli wp eval-file /workspace/verify.php
    if ($LASTEXITCODE -ne 0) { throw 'Shop validation failed.' }
} finally {
    Pop-Location
}
