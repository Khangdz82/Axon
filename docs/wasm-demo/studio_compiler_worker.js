// Axon v1.2.3 Self-Hosted In-Browser Compiler Worker (`axc.wasm`)
// Compiles pure Axon source directly to WebAssembly 3.0, WebAssembly 2.0, W3C WIT & WebGPU WGSL off the main thread.
import { instantiate } from "./dist/axc.mjs";

let axcPromise = null;
let compilerBytes = 0;

function hexToBytes(hex) {
  if (!hex || (hex.length & 1) !== 0 || !hex.startsWith("0061736d")) return null;
  const out = new Uint8Array(hex.length >>> 1);
  for (let i = 0; i < out.length; i++) {
    const v = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(v)) return null;
    out[i] = v;
  }
  return out;
}

async function ensureAxc() {
  if (!axcPromise) {
    axcPromise = (async () => {
      const t0 = performance.now();
      const resp = await fetch(new URL("./dist/axc.wasm", import.meta.url));
      const buf = new Uint8Array(await resp.arrayBuffer());
      compilerBytes = buf.length;
      const api = await instantiate(buf);
      return { api, loadMs: performance.now() - t0 };
    })();
  }
  return axcPromise;
}

self.onmessage = async (ev) => {
  const { id, action, src, target } = ev.data || {};
  try {
    const { api, loadMs } = await ensureAxc();
    if (action === "init") {
      self.postMessage({
        id,
        ok: true,
        version: Number(api.axc_wasm_version()),
        loadMs,
        compilerBytes,
      });
      return;
    }

    if (action === "compile") {
      const t0 = performance.now();
      const useWasm3 = target !== "wasm2";
      const hexOrErr = useWasm3
        ? api.axc_wasm_compile_wasm3_hex(src)
        : api.axc_wasm_compile_wasm_hex(src);
      const compileMs = performance.now() - t0;

      const bytes = hexToBytes(hexOrErr);
      if (!bytes) {
        self.postMessage({
          id,
          ok: false,
          compileMs,
          diagnostics: hexOrErr,
          wit: "",
          wgsl: "",
        });
        return;
      }

      const wit = typeof api.axc_wasm_emit_wit === "function" ? api.axc_wasm_emit_wit(src) : "";
      let wgsl = "";
      if (src.includes("@gpu") && typeof api.axc_wasm_compile_wgsl === "function") {
        try {
          wgsl = api.axc_wasm_compile_wgsl(src);
        } catch {
          wgsl = "";
        }
      }

      self.postMessage(
        {
          id,
          ok: true,
          target: useWasm3 ? "wasm3" : "wasm2",
          compileMs,
          wasmBytes: bytes,
          wit,
          wgsl,
        },
        [bytes.buffer]
      );
      return;
    }

    self.postMessage({ id, ok: false, diagnostics: `Unknown action: ${action}` });
  } catch (err) {
    self.postMessage({ id, ok: false, diagnostics: String(err?.stack || err) });
  }
};
