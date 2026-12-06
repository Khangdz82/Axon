// Vyn v1.2.4 Self-Hosted In-Browser Compiler Worker (`vync.wasm`)
// Compiles pure Vyn source directly to WebAssembly 3.0, WebAssembly 2.0, W3C WIT & WebGPU WGSL off the main thread.
import { instantiate } from "./dist/vync.mjs";

const WASM_MAGIC_HEX = "0061736d";
const HEX_RE = /^[0-9a-fA-F]+$/;
const MAX_MEMORY_PAGES = 512; // 32 MiB

let modulePromise = null;
let compilerBytes = 0;

function hexToBytes(hex) {
  if (
    typeof hex !== "string" ||
    hex.length < 16 ||
    (hex.length & 1) !== 0 ||
    !HEX_RE.test(hex) ||
    !hex.toLowerCase().startsWith(WASM_MAGIC_HEX)
  ) {
    return null;
  }
  const out = new Uint8Array(hex.length >>> 1);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  if (out[0] !== 0x00 || out[1] !== 0x61 || out[2] !== 0x73 || out[3] !== 0x6d) {
    return null;
  }
  return out;
}

async function ensureModule() {
  if (!modulePromise) {
    modulePromise = (async () => {
      const t0 = performance.now();
      const resp = await fetch(new URL("./dist/vync.wasm", import.meta.url));
      if (!resp.ok) {
        throw new Error(`Failed to fetch vync.wasm: HTTP ${resp.status} ${resp.statusText}`);
      }
      const buf = new Uint8Array(await resp.arrayBuffer());
      compilerBytes = buf.length;
      const mod = await WebAssembly.compile(buf);
      return { mod, loadMs: performance.now() - t0 };
    })().catch((err) => {
      modulePromise = null;
      throw err;
    });
  }
  return modulePromise;
}

async function freshInstance(mod) {
  try {
    return await instantiate(mod);
  } catch (err) {
    modulePromise = null;
    throw err;
  }
}

self.onmessage = async (ev) => {
  const { id, action, src, target } = ev.data || {};
  try {
    const { mod, loadMs } = await ensureModule();
    if (action === "init") {
      const api = await freshInstance(mod);
      self.postMessage({
        id,
        ok: true,
        version: Number(api.vync_wasm_version()),
        loadMs,
        compilerBytes,
      });
      return;
    }

    if (action === "compile") {
      if (typeof src !== "string") {
        self.postMessage({ id, ok: false, compileMs: 0, diagnostics: "Expected string source.", wit: "", wgsl: "" });
        return;
      }
      const t0 = performance.now();
      let api = await freshInstance(mod);
      const useWasm3 = target !== "wasm2";
      const hexOrErr = useWasm3
        ? api.vync_wasm_compile_wasm3_hex(src)
        : api.vync_wasm_compile_wasm_hex(src);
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

      if (typeof api.memoryPages === "function" && api.memoryPages() > MAX_MEMORY_PAGES) {
        api = await freshInstance(mod);
      }

      const wit = typeof api.vync_wasm_emit_wit === "function" ? api.vync_wasm_emit_wit(src) : "";
      let wgsl = "";
      if (src.includes("@gpu") && typeof api.vync_wasm_compile_wgsl === "function") {
        if (typeof api.memoryPages === "function" && api.memoryPages() > MAX_MEMORY_PAGES) {
          api = await freshInstance(mod);
        }
        try {
          wgsl = api.vync_wasm_compile_wgsl(src);
        } catch (wgslErr) {
          console.warn("WGSL emission failed:", wgslErr);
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
    if (
      err instanceof WebAssembly.RuntimeError ||
      err instanceof WebAssembly.CompileError ||
      err instanceof WebAssembly.LinkError
    ) {
      modulePromise = null;
    }
    self.postMessage({ id, ok: false, diagnostics: String(err?.stack || err) });
  }
};
