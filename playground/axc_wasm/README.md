# Axon Self-Hosted `axc.wasm` Browser Playground (`BT-10a`)

Compile the pure-Axon in-memory compiler directly to WebAssembly 2.0 + ES module bindings:

```bash
axc build compiler/backend/wasm_selfhost.ax --target wasm32-web --emit-js -o playground/axc_wasm/axc.wasm
```

Then serve `playground/axc_wasm/` over any static local HTTP server (required for Web Workers & ES modules):

```bash
python -m http.server 8080 -d playground/axc_wasm
```

Open `http://127.0.0.1:8080/` to type Axon code, verify Perceus 0-GC / SMT `@verified` / `@adjoint` / Algebraic Effects / `@gpu_tile`, emit WGSL/Metal shaders, or compile Axon to WebAssembly and run it inside the sandboxed Web Worker.
