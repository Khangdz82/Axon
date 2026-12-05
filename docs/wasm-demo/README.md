# Axon v1.2.1 — WebAssembly 2.0 Studio Demo

Zero-LLVM, zero-Emscripten, zero-Binaryen interactive showcase compiled 100% directly from pure Axon (`.ax`) to W3C WebAssembly 2.0.

## Highlights
- **Real-Time 3D SDF Raymarcher (`11,196 B` / `10.9 KiB`, `0 imports`)**: 3 presets (Liquid Chrome Metaballs, Cyber Torus Reactor, Infinite Crystal Vault) rendered straight from WASM linear memory via zero-copy `Uint8ClampedArray`.
- **65,536-Particle Interactive N-Body Galaxy**: SoA `f32` physics + 64-bit SWAR trail fade (`2 px / i64 op`) + HDR velocity splat, 1 `putImageData` call per frame.
- **Live In-Browser SIMD128 (`0xFD`) Arena**: Races `axon_studio.wasm` (`0xFD` SIMD128) vs `axon_studio_scalar.wasm` (`--simd=scalar`) vs JavaScript JIT on 5 real workloads (`2x8` GEMM `f32`, LLM Dot `f32`, `32B/iter` Byte Sum, 8-wide Elementwise `f32`, `f64x2` Dot).
- **W3C WebAssembly Threads (`2,589 B` / `2.53 KiB`, `0xFE` Atomics + `SharedArrayBuffer`)**: Multi-core lock-free work-stealing Mandelbrot renderer + atomic contention & spinlock slab stress test (enabled on GitHub Pages automatically via `coi-sw.js` COOP/COEP Service Worker).
- **Live W3C Binary X-Ray & Source Viewer**: Parses the live loaded `.wasm` bytes in-browser (section map, `0xFD`/`0xFE` opcode histogram, imports/exports, downloadable `.wasm`/`.mjs`/`.d.ts`).

## Local Preview (with COOP/COEP for Real Multi-Core `SharedArrayBuffer`)
```powershell
node -e "const h=require('http'),f=require('fs'),p=require('path'),m={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.ax':'text/plain','.ts':'text/plain'};h.createServer((q,s)=>{const u=p.join('docs/wasm-demo',q.url==='/'?'index.html':q.url.split('?')[0]);if(!f.existsSync(u)){s.writeHead(404);return s.end();}s.writeHead(200,{'Content-Type':m[p.extname(u)]||'application/octet-stream','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'credentialless'});f.createReadStream(u).pipe(s);}).listen(4173,()=>console.log('http://localhost:4173'));"
```

## Deploy to GitHub Pages
1. Push to `master` (includes `.github/workflows/deploy-wasm-demo.yml` and prebuilt `docs/wasm-demo/dist/*.wasm`).
2. In GitHub repo **Settings -> Pages -> Build and deployment -> Source**, select **GitHub Actions**.
3. Live URL: `https://khangdz82.github.io/Axon/`
