# Rebuild all WebAssembly 2.0 demo binaries directly with Axon (`bin/axc.exe`)
$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\..\.."
$axc = Join-Path $root "bin\axc.exe"
$src = Join-Path $PSScriptRoot "src"
$dist = Join-Path $PSScriptRoot "dist"
New-Item -ItemType Directory -Force $dist | Out-Null

& $axc build --target wasm32-web --emit-js (Join-Path $src "axon_studio.ax") -o (Join-Path $dist "axon_studio.wasm")
& $axc build --target wasm32-web --simd=scalar (Join-Path $src "axon_studio.ax") -o (Join-Path $dist "axon_studio_scalar.wasm")
& $axc build --target wasm32-web -Os (Join-Path $src "axon_studio.ax") -o (Join-Path $dist "axon_studio_os.wasm")
& $axc build --target wasm32-web --wasm-threads --emit-js (Join-Path $src "axon_threads.ax") -o (Join-Path $dist "axon_threads.wasm")

Get-ChildItem $dist | Select-Object Name, Length | Format-Table -AutoSize
