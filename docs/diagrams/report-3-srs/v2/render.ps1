$ErrorActionPreference = 'Stop'
& python (Join-Path $PSScriptRoot 'render_layouts.py')
if ($LASTEXITCODE -ne 0) { throw 'Controlled layout generation or validation failed.' }
