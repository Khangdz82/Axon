# Rebuild all WebAssembly 3.0 demo binaries + self-hosted `vync.wasm` directly with Vyn (`bin/vync.exe`)
$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\..\.."
$vync = if ($env:VYNC_BIN) { if ([System.IO.Path]::IsPathRooted($env:VYNC_BIN)) { $env:VYNC_BIN } else { Join-Path $root $env:VYNC_BIN } } else { Join-Path $root "bin\vync.exe" }
$src = Join-Path $PSScriptRoot "src"
$dist = Join-Path $PSScriptRoot "dist"
New-Item -ItemType Directory -Force $dist | Out-Null

& $vync build --target wasm32-web -O3 --wasm-3 --emit-js --emit-wit (Join-Path $src "vyn_studio.vyn") -o (Join-Path $dist "vyn_studio.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $vync build --target wasm32-web -O2 --simd=scalar (Join-Path $src "vyn_studio.vyn") -o (Join-Path $dist "vyn_studio_scalar.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $vync build --target wasm32-web -Os (Join-Path $src "vyn_studio.vyn") -o (Join-Path $dist "vyn_studio_os.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $vync build --target wasm32-web -O3 --wasm-3 --wasm-threads --emit-js (Join-Path $src "vyn_threads.vyn") -o (Join-Path $dist "vyn_threads.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $vync build --target wasm32-web -O3 --wasm-3 --emit-js --emit-wit (Join-Path $root "compiler\backend\wasm_selfhost.vyn") -o (Join-Path $dist "vync.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Get-ChildItem $dist | Select-Object Name, Length | Format-Table -AutoSize
