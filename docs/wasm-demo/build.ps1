# Rebuild all WebAssembly 3.0 demo binaries + self-hosted `axc.wasm` directly with Axon (`bin/vync.exe`)
$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\..\.."
$axc = if ($env:AXC_BIN) { if ([System.IO.Path]::IsPathRooted($env:AXC_BIN)) { $env:AXC_BIN } else { Join-Path $root $env:AXC_BIN } } else { Join-Path $root "bin\vync.exe" }
$src = Join-Path $PSScriptRoot "src"
$dist = Join-Path $PSScriptRoot "dist"
New-Item -ItemType Directory -Force $dist | Out-Null

& $axc build --target wasm32-web -O3 --wasm-3 --emit-js --emit-wit (Join-Path $src "axon_studio.vyn") -o (Join-Path $dist "axon_studio.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $axc build --target wasm32-web -O2 --simd=scalar (Join-Path $src "axon_studio.vyn") -o (Join-Path $dist "axon_studio_scalar.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $axc build --target wasm32-web -Os (Join-Path $src "axon_studio.vyn") -o (Join-Path $dist "axon_studio_os.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $axc build --target wasm32-web -O3 --wasm-3 --wasm-threads --emit-js (Join-Path $src "axon_threads.vyn") -o (Join-Path $dist "axon_threads.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $axc build --target wasm32-web -O3 --wasm-3 --emit-js --emit-wit (Join-Path $root "compiler\backend\wasm_selfhost.vyn") -o (Join-Path $dist "axc.wasm"); if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Get-ChildItem $dist | Select-Object Name, Length | Format-Table -AutoSize
