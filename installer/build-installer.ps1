$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'dist'
$package = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = $package.version
$node = (Get-Command node.exe).Source
$compiler = $env:VERSO_ISCC
if (-not $compiler) {
  $compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
}
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
  throw 'Instale o Inno Setup 6 ou defina VERSO_ISCC com o caminho de ISCC.exe.'
}
if ((& $node -p 'process.arch') -ne 'x64') { throw 'Use Node.js x64 para gerar o instalador.' }
if (-not (Test-Path (Join-Path $root 'node_modules\express'))) { throw 'Execute npm ci antes de empacotar.' }

New-Item -ItemType Directory -Force -Path $out | Out-Null
& $compiler /Qp "/O$out" "/DAppVersion=$version" "/DNodeExe=$node" (Join-Path $PSScriptRoot 'VersoLive.iss')
if ($LASTEXITCODE -ne 0) { throw "Falha ao gerar instalador: $LASTEXITCODE" }
Write-Host "Instalador criado: $out\VersoLive-v$version-Setup.exe"
