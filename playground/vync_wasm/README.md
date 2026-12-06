# Vyn Self-Hosted `vync.wasm` Browser Playground (`BT-10a`)

Compile the pure-Vyn in-memory compiler directly to WebAssembly 2.0 + ES module bindings:

```bash
vync build compiler/backend/wasm_selfhost.vyn --target wasm32-web --emit-js -o playground/vync_wasm/vync.wasm
```

Then serve `playground/vync_wasm/` over any static local HTTP server (required for Web Workers & ES modules):

```bash
python -m http.server 8080 -d playground/vync_wasm
```

Open `http://127.0.0.1:8080/` to type Vyn code, verify Perceus 0-GC / SMT `@verified` / `@adjoint` / Algebraic Effects / `@gpu_tile`, emit WGSL/Metal shaders, or compile Vyn to WebAssembly and run it inside the sandboxed Web Worker.
