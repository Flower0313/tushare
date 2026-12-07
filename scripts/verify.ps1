# 上线门禁：与 Makefile 的 lint/test/verify 等价，供没有 make 的 Windows 环境使用。
# 用法： pwsh -File scripts/verify.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$candidates = @(
    (Join-Path $root 'backend\.venv\Scripts\python.exe'),
    (Join-Path $root 'backend\.venv\bin\python')
)
$py = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $py) { throw '未找到 backend/.venv，请先创建虚拟环境并安装依赖' }

function Invoke-Step([string]$name, [scriptblock]$body) {
    Write-Host "########## $name ##########" -ForegroundColor Cyan
    & $body
    if ($LASTEXITCODE -ne 0) { throw "$name 失败（exit $LASTEXITCODE）" }
}

Invoke-Step 'ruff check' { Push-Location (Join-Path $root 'backend'); try { & $py -m ruff check app tests } finally { Pop-Location } }
Invoke-Step 'pytest' { Push-Location (Join-Path $root 'backend'); try { & $py -m pytest -q } finally { Pop-Location } }
Invoke-Step 'eslint' { & npm --prefix (Join-Path $root 'frontend') run lint }
Invoke-Step 'vitest' { & npm --prefix (Join-Path $root 'frontend') run test }
Invoke-Step 'build' { & npm --prefix (Join-Path $root 'frontend') run build }
Invoke-Step 'playwright' { & npm --prefix (Join-Path $root 'frontend') run test:e2e }

Write-Host '全部通过' -ForegroundColor Green
