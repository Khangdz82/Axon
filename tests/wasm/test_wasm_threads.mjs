// W3C WebAssembly Threads (`--wasm-threads`), SharedArrayBuffer + 4 real Worker threads,
// Thread-Safe Atomic Slab Allocator, Web CSPRNG & Wave-3 SIMD128 Auto-Vectorizer Verification!
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { readFileSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

if (!isMainThread) {
  const { mjsUrl, wasmModule, memory, counterPtr, workerId, iters } = workerData;
  const { instantiate } = await import(mjsUrl);
  const api = await instantiate(wasmModule, { memory });

  // 1. 25,000 concurrent 0xFE i64.atomic.rmw.add increments on shared counter
  api.mt_atomic_add_loop(BigInt(counterPtr), BigInt(iters));

  // 2. 400 concurrent thread-safe atomic spinlock slab alloc/free cycles
  const seed = (workerId + 1) * 1000;
  const churn = api.mt_alloc_churn(400n, BigInt(seed));
  const expectedChurn = BigInt(400 * seed + (400 * 399) / 2);
  if (churn !== expectedChurn) {
    throw new Error(`Worker ${workerId} mt_alloc_churn mismatch: got ${churn}, want ${expectedChurn}`);
  }

  parentPort.postMessage({ ok: true, workerId, churn: churn.toString() });
} else {
  const root = process.cwd();
  const tmpDir = resolve(root, "tests/wasm/_tmp_threads");
  mkdirSync(tmpDir, { recursive: true });
  const vync = (process.env.VYNC_BIN || process.env.VYNC_BIN) ? resolve(root, (process.env.VYNC_BIN || process.env.VYNC_BIN)) : resolve(root, "bin/vync.exe");
  const srcAx = resolve(root, "tests/wasm/04_wasm32_threads_and_wasi.vyn");
  const wasmPath = resolve(tmpDir, "mt_lib.wasm");
  const mjsPath = resolve(tmpDir, "mt_lib.mjs");
  const wasmOsPath = resolve(tmpDir, "mt_lib_os.wasm");

  try {
    const t0 = performance.now();
    const b = spawnSync(vync, ["build", "--target", "wasm32-web", "--wasm-threads", "--emit-js", srcAx, "-o", wasmPath], { encoding: "utf8" });
    const compileMs = performance.now() - t0;
    if (b.status !== 0) throw new Error(`build failed: ${b.stdout}\n${b.stderr}`);

    const bOs = spawnSync(vync, ["build", "--target", "wasm32-web", "--wasm-threads", "-Os", srcAx, "-o", wasmOsPath], { encoding: "utf8" });
    if (bOs.status !== 0) throw new Error(`-Os build failed: ${bOs.stdout}\n${bOs.stderr}`);

    const wasmBytes = readFileSync(wasmPath);
    const wasmOsBytes = readFileSync(wasmOsPath);
    if (!WebAssembly.validate(wasmBytes)) throw new Error("WebAssembly.validate failed!");
    if (!WebAssembly.validate(wasmOsBytes)) throw new Error("-Os WebAssembly.validate failed!");

    const wasmModule = new WebAssembly.Module(wasmBytes);
    const imports = WebAssembly.Module.imports(wasmModule);
    const hasSharedMemImp = imports.some((i) => i.module === "env" && i.name === "memory" && i.kind === "memory");
    if (!hasSharedMemImp) throw new Error("Missing shared env.memory import!");

    let simdOps = 0, atomicOps = 0;
    for (let i = 0; i < wasmBytes.length; i++) {
      if (wasmBytes[i] === 0xFD) simdOps++;
      if (wasmBytes[i] === 0xFE) atomicOps++;
    }
    if (atomicOps === 0) throw new Error("Expected 0xFE W3C atomic instructions!");
    if (simdOps === 0) throw new Error("Expected 0xFD SIMD128 instructions!");

    // Shared 4MB initial / 256MB max SharedArrayBuffer memory shared across main + 4 workers!
    const sharedMem = new WebAssembly.Memory({ initial: 64, maximum: 4096, shared: true });
    const mjsUrl = pathToFileURL(mjsPath).href;
    const { instantiate } = await import(mjsUrl);
    const api = await instantiate(wasmModule, { memory: sharedMem });

    // Allocate shared atomic slots via thread-safe `vyn_alloc`!
    const counterPtr = api.alloc(64);
    api.mt_atomic_store_i64(BigInt(counterPtr), 0n);

    // Test CAS, fence, wait32 (non-equal immediate return 1), notify (0 waiters -> 10)
    const casOk = api.mt_atomic_cas_try(BigInt(counterPtr), 0n, 77n);
    const casFail = api.mt_atomic_cas_try(BigInt(counterPtr), 0n, 99n);
    if (casOk !== 0n || casFail !== 77n || api.mt_atomic_load_i64(BigInt(counterPtr)) !== 77n) {
      throw new Error(`CAS mismatch: ok=${casOk}, fail=${casFail}`);
    }
    const wn = api.mt_wait_notify_check(BigInt(counterPtr), 123n);
    if (wn !== 10n) throw new Error(`wait32/notify expected 10n, got ${wn}`);
    api.mt_atomic_store_i64(BigInt(counterPtr), 0n);

    // Spawn 4 REAL Worker threads hitting the same SharedArrayBuffer simultaneously!
    const NUM_WORKERS = 4;
    const ITERS_PER_WORKER = 25000;
    const tMt0 = performance.now();
    await Promise.all(
      Array.from({ length: NUM_WORKERS }, (_, wid) =>
        new Promise((res, rej) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { mjsUrl, wasmModule, memory: sharedMem, counterPtr, workerId: wid, iters: ITERS_PER_WORKER },
          });
          w.on("message", res);
          w.on("error", rej);
          w.on("exit", (code) => { if (code !== 0) rej(new Error(`Worker ${wid} exited ${code}`)); });
        })
      )
    );
    const mtMs = performance.now() - tMt0;

    const finalCount = api.mt_atomic_load_i64(BigInt(counterPtr));
    const expectedCount = BigInt(NUM_WORKERS * ITERS_PER_WORKER);
    if (finalCount !== expectedCount) {
      throw new Error(`DATA RACE! Shared atomic counter=${finalCount}, expected=${expectedCount}`);
    }
    api.free(counterPtr);

    // Verify Wave-3 SIMD128 auto-vectorizers (`ibuf_get`, 32B/iter `buf_get`, 8-wide `ptr_write_f32` elemwise)
    const ibSum = api.simd_ibuf_sum(4096n);
    if (ibSum !== 8390656n) throw new Error(`simd_ibuf_sum mismatch: ${ibSum}`);

    let wantU8 = 0n;
    for (let k = 0; k < 4097; k++) wantU8 += BigInt((k * 7 + 3) & 255);
    const u8Sum = api.simd_buf_u8_sum(4097n);
    if (u8Sum !== wantU8) throw new Error(`simd_buf_u8_sum mismatch: got ${u8Sum}, want ${wantU8}`);

    const N = 1027;
    const pa = api.alloc(N * 4), pb = api.alloc(N * 4), pd = api.alloc(N * 4);
    const fa = new Float32Array(sharedMem.buffer, pa, N);
    const fb = new Float32Array(sharedMem.buffer, pb, N);
    let wantF32 = 0;
    for (let i = 0; i < N; i++) {
      fa[i] = (i % 13) * 0.5;
      fb[i] = ((i * 3) % 11) * 0.25;
      wantF32 += Math.fround(fa[i] * fb[i]);
    }
    const gotF32 = api.simd_f32_elem_mul_sum(BigInt(pd), BigInt(pa), BigInt(pb), BigInt(N));
    if (Math.abs(gotF32 - wantF32) > 1e-2) {
      throw new Error(`simd_f32_elem_mul_sum mismatch: got ${gotF32}, want ${wantF32}`);
    }
    api.free(pa); api.free(pb); api.free(pd);

    // Verify Web CSPRNG (`os_csprng_bytes` -> `crypto.getRandomValues`) produces fresh random entropy!
    const r1 = api.web_csprng_checksum(32n);
    const r2 = api.web_csprng_checksum(32n);
    if (r1 === -1n || r2 === -1n || r1 === r2) {
      throw new Error(`Web CSPRNG failed: r1=${r1}, r2=${r2}`);
    }

    console.log(
      `[PASS] WASM32 Threads + SharedArrayBuffer + SIMD128 + Web CSPRNG: ` +
      `4 workers x ${ITERS_PER_WORKER} atomic adds = ${finalCount} (0 races, ${mtMs.toFixed(1)}ms) | ` +
      `size=${wasmBytes.length}B (-Os=${wasmOsBytes.length}B) | compile=${compileMs.toFixed(1)}ms | ` +
      `0xFE=${atomicOps} 0xFD=${simdOps}`
    );
  } finally {
    if (existsSync(tmpDir)) rmSync(tmpDir, { recursive: true, force: true });
  }
}
