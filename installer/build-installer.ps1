$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root 'installer\build'
$app = Join-Path $build 'app'
$out = Join-Path $root 'dist'
$package = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = $package.version

Remove-Item $build -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $app, $out | Out-Null

Copy-Item (Join-Path $root 'server.js') $app
Copy-Item (Join-Path $root 'programming.js') $app
Copy-Item (Join-Path $root 'package.json') $app
Copy-Item (Join-Path $root 'public') $app -Recurse
Copy-Item (Join-Path $root 'data') $app -Recurse
Copy-Item (Join-Path $root 'node_modules') $app -Recurse
Copy-Item (Join-Path $PSScriptRoot 'VersoLive.cmd') $app
Copy-Item (Join-Path $PSScriptRoot 'VersoLive.vbs') $app
Copy-Item ((Get-Command node.exe).Source) (Join-Path $app 'node.exe')
Copy-Item (Join-Path $PSScriptRoot 'install.cmd') $build

$sevenZip = 'C:\Program Files\7-Zip\7z.exe'
$sfx = 'C:\Program Files\7-Zip\7z.sfx'
if (-not (Test-Path $sevenZip) -or -not (Test-Path $sfx)) {
  throw 'O 7-Zip com suporte a SFX não foi encontrado.'
}

$archive = Join-Path $build 'VersoLive.7z'
$config = Join-Path $build 'VersoLiveConfig.txt'
$target = Join-Path $out "VersoLive-v$version-Setup.exe"
Remove-Item $archive, $config, $target -Force -ErrorAction SilentlyContinue

Push-Location $build
try {
  & $sevenZip a '-t7z' '-mx=9' $archive 'install.cmd' 'app' | Out-Null
} finally {
  Pop-Location
}

@(';!@Install@!UTF-8!'; 'RunProgram="install.cmd"'; 'GUIMode="2"'; ';!@InstallEnd@!') |
  Set-Content -Path $config -Encoding UTF8

$bytes = [Collections.Generic.List[byte]]::new()
foreach ($part in @($sfx, $config, $archive)) {
  $bytes.AddRange([IO.File]::ReadAllBytes($part))
}
[IO.File]::WriteAllBytes($target, $bytes.ToArray())
Remove-Item $archive, $config -Force

if (-not (Test-Path $target)) { throw 'O instalador não foi gerado.' }

Write-Host "Instalador criado: $target"
