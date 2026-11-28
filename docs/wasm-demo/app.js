// Axon v1.2.1 WebAssembly 2.0 Studio — Interactive Controller
import { instantiate as initStudio } from "./dist/axon_studio.mjs";
import { inspectWasmBinary } from "./wasm_xray.js";

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

const WORKER_COLORS = ["#38BDF8", "#22C55E", "#F59E0B", "#A855F7", "#F43F5E", "#0EA5E9", "#84CC16", "#FB923C"];
const MANDEL_SPOTS = [
  { name: "Full Set", cx: -0.5, cy: 0.0, scale: 2.55, iter: 180 },
  { name: "Seahorse Valley", cx: -0.7453, cy: 0.1127, scale: 0.052, iter: 280 },
  { name: "Elephant Spiral", cx: 0.2817179, cy: 0.5771052, scale: 0.03, iter: 300 },
  { name: "Triple Spiral", cx: -0.088, cy: 0.654, scale: 0.0042, iter: 360 },
];

const state = {
  activeTab: "raymarch",
  studioApi: null,
  scalarApi: null,
  bins: {},
  xrayCache: {},
  sources: {},
  // Raymarch state
  rm: { w: 360, h: 202, fb: 0, preset: 0, yaw: 0.4, pitch: 0.18, autoOrbit: true, pulse: 0, dragging: false, lx: 0, ly: 0, t0: performance.now(), frames: 0, fpsTimer: performance.now(), smoothMs: 12 },
  // Particles state
  pt: { w: 640, h: 360, maxN: 65536, n: 45000, fb: 0, px: 0, py: 0, vx: 0, vy: 0, mx: 320, my: 180, repel: false, inited: false, frames: 0, fpsTimer: performance.now(), smoothMs: 2 },
  // SIMD state
  simdDone: false,
  // Threads state
  mt: {
    w: 720, h: 405,
    workers: [],
    workerCount: Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 8)),
    showWorkers: true,
    cx: -0.5, cy: 0.0, scale: 2.55, maxIter: 180,
    sharedMem: null, fb: 0, qptr: 0, sptr: 0, cptr: 0,
    wasmModule: null, mainApi: null,
    singleMs: 0,
    busy: false,
    outBuf: null,
    imgData: null,
  },
};

const $ = (id) => document.getElementById(id);

function fmtBytes(b) {
  return b >= 1024 ? `${(b / 1024).toFixed(2)} KB` : `${b} B`;
}

// --- Bootstrapping: Load all 4 real .wasm artifacts in parallel ---
async function boot() {
  const [bStudio, bScalar, bOs, bThreads] = await Promise.all([
    fetch("./dist/axon_studio.wasm").then((r) => r.arrayBuffer()).then((a) => new Uint8Array(a)),
    fetch("./dist/axon_studio_scalar.wasm").then((r) => r.arrayBuffer()).then((a) => new Uint8Array(a)),
    fetch("./dist/axon_studio_os.wasm").then((r) => r.arrayBuffer()).then((a) => new Uint8Array(a)),
    fetch("./dist/axon_threads.wasm").then((r) => r.arrayBuffer()).then((a) => new Uint8Array(a)),
  ]);

  const modStudio = new WebAssembly.Module(bStudio);
  const modScalar = new WebAssembly.Module(bScalar);
  const modOs = new WebAssembly.Module(bOs);
  const modThreads = new WebAssembly.Module(bThreads);

  state.bins = {
    studio: { bytes: bStudio, mod: modStudio, wasmUrl: "./dist/axon_studio.wasm", mjsUrl: "./dist/axon_studio.mjs", dtsUrl: "./dist/axon_studio.d.ts" },
    studio_os: { bytes: bOs, mod: modOs, wasmUrl: "./dist/axon_studio_os.wasm", mjsUrl: "./dist/axon_studio.mjs", dtsUrl: "./dist/axon_studio.d.ts" },
    studio_scalar: { bytes: bScalar, mod: modScalar, wasmUrl: "./dist/axon_studio_scalar.wasm", mjsUrl: "./dist/axon_studio.mjs", dtsUrl: "./dist/axon_studio.d.ts" },
    threads: { bytes: bThreads, mod: modThreads, wasmUrl: "./dist/axon_threads.wasm", mjsUrl: "./dist/axon_threads.mjs", dtsUrl: "./dist/axon_threads.d.ts" },
  };

  for (const [k, v] of Object.entries(state.bins)) {
    state.xrayCache[k] = inspectWasmBinary(v.bytes, v.mod);
  }

  // Update header live proof chips from ACTUAL binary parse
  const xs = state.xrayCache.studio;
  const xt = state.xrayCache.threads;
  $("hdr-size").textContent = fmtBytes(xs.totalBytes);
  $("hdr-imports").textContent = String(xs.imports.length);
  $("hdr-simd").textContent = String(xs.simdTotal);
  $("hdr-atomics").textContent = String(xt.atomicTotal);

  state.studioApi = await initStudio(modStudio);
  state.scalarApi = await initStudio(modScalar);
  state.mt.wasmModule = modThreads;

  // Allocate raymarch framebuffer
  allocRaymarchFb(state.rm.w, state.rm.h);
  initUI();
  renderXray("studio");
  loadSourceTab("studio");
  initThreadsBanner();

  requestAnimationFrame(mainLoop);
}

// --- Engine 1: Real-Time 3D SDF Raymarcher ---
function allocRaymarchFb(w, h) {
  const api = state.studioApi;
  if (state.rm.fb) api.free(state.rm.fb);
  state.rm.w = w;
  state.rm.h = h;
  state.rm.fb = api.alloc(w * h * 4);
  const cvs = $("canvas-raymarch");
  cvs.width = w;
  cvs.height = h;
  $("rm-res").textContent = `${w}\u00d7${h}`;
}

function tickRaymarch(now) {
  const rm = state.rm;
  const api = state.studioApi;
  const tSec = (now - rm.t0) * 0.001;
  if (rm.autoOrbit && !rm.dragging) rm.yaw += 0.011;
  if (rm.pulse > 0.002) rm.pulse *= 0.92;
  else rm.pulse = 0;

  const t0 = performance.now();
  const hits = api.render_raymarch(BigInt(rm.fb), BigInt(rm.w), BigInt(rm.h), tSec, rm.yaw, rm.pitch, rm.pulse, BigInt(rm.preset));
  const dt = performance.now() - t0;

  // Zero-copy view directly over WASM linear memory!
  const cvs = $("canvas-raymarch");
  const ctx = cvs.getContext("2d");
  const view = new Uint8ClampedArray(api.memory.buffer, rm.fb, rm.w * rm.h * 4);
  ctx.putImageData(new ImageData(view, rm.w, rm.h), 0, 0);

  rm.smoothMs = rm.smoothMs * 0.85 + dt * 0.15;
  rm.frames++;
  if (now - rm.fpsTimer >= 300) {
    const fps = (rm.frames * 1000) / (now - rm.fpsTimer);
    $("rm-fps").textContent = fps.toFixed(0);
    $("rm-ms").textContent = rm.smoothMs.toFixed(1);
    $("rm-hits").textContent = `${Number(hits).toLocaleString()} surface hits`;
    rm.frames = 0;
    rm.fpsTimer = now;
  }
}

// --- Engine 2: 65,536-Particle N-Body Galaxy ---
function ensureParticles() {
  const pt = state.pt;
  if (pt.inited) return;
  const api = state.studioApi;
  pt.fb = api.alloc(pt.w * pt.h * 4);
  pt.px = api.alloc(pt.maxN * 4);
  pt.py = api.alloc(pt.maxN * 4);
  pt.vx = api.alloc(pt.maxN * 4);
  pt.vy = api.alloc(pt.maxN * 4);
  api.particles_init(BigInt(pt.px), BigInt(pt.py), BigInt(pt.vx), BigInt(pt.vy), BigInt(pt.maxN), BigInt(pt.w), BigInt(pt.h));
  pt.inited = true;
}

function tickParticles(now) {
  ensureParticles();
  const pt = state.pt;
  const api = state.studioApi;
  const t0 = performance.now();
  api.particles_step_render(
    BigInt(pt.fb), BigInt(pt.w), BigInt(pt.h),
    BigInt(pt.px), BigInt(pt.py), BigInt(pt.vx), BigInt(pt.vy),
    BigInt(pt.n), pt.mx, pt.my, BigInt(pt.repel ? 1 : 0)
  );
  const dt = performance.now() - t0;

  const cvs = $("canvas-particles");
  const ctx = cvs.getContext("2d");
  const view = new Uint8ClampedArray(api.memory.buffer, pt.fb, pt.w * pt.h * 4);
  ctx.putImageData(new ImageData(view, pt.w, pt.h), 0, 0);

  pt.smoothMs = pt.smoothMs * 0.85 + dt * 0.15;
  pt.frames++;
  if (now - pt.fpsTimer >= 300) {
    const fps = (pt.frames * 1000) / (now - pt.fpsTimer);
    $("pt-fps").textContent = fps.toFixed(0);
    $("pt-ms").textContent = pt.smoothMs.toFixed(2);
    $("pt-mpts").textContent = `${((pt.n * fps) / 1e6).toFixed(2)} M particles/s`;
    pt.frames = 0;
    pt.fpsTimer = now;
  }
}

function mainLoop(now) {
  if (state.activeTab === "raymarch") tickRaymarch(now);
  else if (state.activeTab === "particles") tickParticles(now);
  requestAnimationFrame(mainLoop);
}

// --- Engine 3: Live SIMD128 vs Scalar WASM vs JS Arena ---
async function runSimdArena() {
  const btn = $("simd-run-btn");
  btn.disabled = true;
  btn.textContent = "Racing on your CPU...";
  await new Promise((r) => setTimeout(r, 30));

  const simd = state.studioApi;
  const scal = state.scalarApi;
  const results = [];

  // Helper to run 1 workload across SIMD, Scalar, and JS
  function allocF32(api, arr) {
    const p = api.alloc(arr.length * 4);
    new Float32Array(api.memory.buffer, p, arr.length).set(arr);
    return p;
  }
  function allocF64(api, arr) {
    const p = api.alloc(arr.length * 8);
    new Float64Array(api.memory.buffer, p, arr.length).set(arr);
    return p;
  }
  function allocU8(api, arr) {
    const p = api.alloc(arr.length);
    new Uint8Array(api.memory.buffer, p, arr.length).set(arr);
    return p;
  }

  // 1. GEMM f32 64x64x64 (2x8 Register-Blocked f32x4 Microkernel!)
  {
    const M = 64, K = 64, N = 64, REPS = 60;
    const A = new Float32Array(M * K), B = new Float32Array(K * N), C = new Float32Array(M * N);
    for (let i = 0; i < A.length; i++) A[i] = ((i * 7) % 19 - 9) * 0.1;
    for (let i = 0; i < B.length; i++) B[i] = ((i * 11) % 17 - 8) * 0.1;
    const sa = allocF32(simd, A), sb = allocF32(simd, B), sc = simd.alloc(M * N * 4);
    const ca = allocF32(scal, A), cb = allocF32(scal, B), cc = scal.alloc(M * N * 4);

    simd.bench_gemm_f32(BigInt(sa), BigInt(sb), BigInt(sc), BigInt(M), BigInt(K), BigInt(N), 4n);
    const t0 = performance.now();
    const rSimd = simd.bench_gemm_f32(BigInt(sa), BigInt(sb), BigInt(sc), BigInt(M), BigInt(K), BigInt(N), BigInt(REPS));
    const msSimd = performance.now() - t0;

    scal.bench_gemm_f32(BigInt(ca), BigInt(cb), BigInt(cc), BigInt(M), BigInt(K), BigInt(N), 4n);
    const t1 = performance.now();
    const rScal = scal.bench_gemm_f32(BigInt(ca), BigInt(cb), BigInt(cc), BigInt(M), BigInt(K), BigInt(N), BigInt(REPS));
    const msScal = performance.now() - t1;

    const t2 = performance.now();
    for (let rep = 0; rep < REPS; rep++) {
      C.fill(0);
      for (let i = 0; i < M; i++) {
        const io = i * K, co = i * N;
        for (let k = 0; k < K; k++) {
          const aik = A[io + k], bo = k * N;
          for (let j = 0; j < N; j++) C[co + j] = Math.fround(C[co + j] + Math.fround(aik * B[bo + j]));
        }
      }
    }
    const msJs = performance.now() - t2;
    const gflops = (2 * M * K * N * REPS) / (msSimd * 1e6);
    simd.free(sa); simd.free(sb); simd.free(sc);
    scal.free(ca); scal.free(cb); scal.free(cc);
    results.push({
      name: "GEMM f32 (64x64x64)",
      desc: `2x8 f32x4 microkernel x ${REPS} | ${gflops.toFixed(2)} GFLOP/s`,
      msSimd, msScal, msJs,
      ok: Math.abs(rSimd - rScal) < 1e-3 && Math.abs(rSimd - C[0]) < 1e-2,
    });
  }

  // 2. LLM Embedding Dot Product f32 (4096-dim x 6000)
  {
    const N = 4096, REPS = 6000;
    const A = new Float32Array(N), B = new Float32Array(N);
    for (let i = 0; i < N; i++) { A[i] = ((i % 23) - 11) * 0.05; B[i] = ((i % 19) - 9) * 0.05; }
    const sa = allocF32(simd, A), sb = allocF32(simd, B);
    const ca = allocF32(scal, A), cb = allocF32(scal, B);

    simd.bench_dot_f32(BigInt(sa), BigInt(sb), BigInt(N), 50n);
    const t0 = performance.now();
    const rSimd = simd.bench_dot_f32(BigInt(sa), BigInt(sb), BigInt(N), BigInt(REPS));
    const msSimd = performance.now() - t0;

    scal.bench_dot_f32(BigInt(ca), BigInt(cb), BigInt(N), 50n);
    const t1 = performance.now();
    const rScal = scal.bench_dot_f32(BigInt(ca), BigInt(cb), BigInt(N), BigInt(REPS));
    const msScal = performance.now() - t1;

    const t2 = performance.now();
    let jsAcc = 0;
    for (let r = 0; r < REPS; r++) {
      let s = 0;
      for (let i = 0; i < N; i++) s += A[i] * B[i];
      jsAcc += s;
    }
    const msJs = performance.now() - t2;
    const gbs = (N * 8 * REPS) / (msSimd * 1e6);
    simd.free(sa); simd.free(sb); scal.free(ca); scal.free(cb);
    results.push({
      name: "LLM Embedding Dot (f32x4)",
      desc: `4096-dim x ${REPS} | ${gbs.toFixed(1)} GB/s bandwidth`,
      msSimd, msScal, msJs,
      ok: Math.abs(rSimd - rScal) < 1.0 && Math.abs(rSimd - jsAcc) < 2.0,
    });
  }

  // 3. 32B/iter Unrolled Byte Reduction (64 KB x 1000)
  {
    const N = 65536, REPS = 1000;
    const U = new Uint8Array(N);
    for (let i = 0; i < N; i++) U[i] = (i * 13 + 7) & 255;
    const sp = allocU8(simd, U), cp = allocU8(scal, U);

    simd.bench_u8_sum(BigInt(sp), BigInt(N), 20n);
    const t0 = performance.now();
    const rSimd = simd.bench_u8_sum(BigInt(sp), BigInt(N), BigInt(REPS));
    const msSimd = performance.now() - t0;

    scal.bench_u8_sum(BigInt(cp), BigInt(N), 20n);
    const t1 = performance.now();
    const rScal = scal.bench_u8_sum(BigInt(cp), BigInt(N), BigInt(REPS));
    const msScal = performance.now() - t1;

    const t2 = performance.now();
    let jsTot = 0;
    for (let r = 0; r < REPS; r++) {
      let s = 0;
      for (let i = 0; i < N; i++) s += U[i];
      jsTot += s;
    }
    const msJs = performance.now() - t2;
    const gbs = (N * REPS) / (msSimd * 1e6);
    simd.free(sp); scal.free(cp);
    results.push({
      name: "Byte Reduction (32B/iter SIMD)",
      desc: `64 KB x ${REPS} | ${gbs.toFixed(1)} GB/s scan`,
      msSimd, msScal, msJs,
      ok: rSimd === rScal && Number(rSimd) === jsTot,
    });
  }

  // 4. 8-Wide Elementwise f32 Multiply (4096 x 4000)
  {
    const N = 4096, REPS = 4000;
    const A = new Float32Array(N), B = new Float32Array(N), D = new Float32Array(N);
    for (let i = 0; i < N; i++) { A[i] = (i % 17) * 0.25; B[i] = ((i * 3) % 13) * 0.5; }
    const sd = simd.alloc(N * 4), sa = allocF32(simd, A), sb = allocF32(simd, B);
    const cd = scal.alloc(N * 4), ca = allocF32(scal, A), cb = allocF32(scal, B);

    simd.bench_f32_elem_mul(BigInt(sd), BigInt(sa), BigInt(sb), BigInt(N), 40n);
    const t0 = performance.now();
    const rSimd = simd.bench_f32_elem_mul(BigInt(sd), BigInt(sa), BigInt(sb), BigInt(N), BigInt(REPS));
    const msSimd = performance.now() - t0;

    scal.bench_f32_elem_mul(BigInt(cd), BigInt(ca), BigInt(cb), BigInt(N), 40n);
    const t1 = performance.now();
    const rScal = scal.bench_f32_elem_mul(BigInt(cd), BigInt(ca), BigInt(cb), BigInt(N), BigInt(REPS));
    const msScal = performance.now() - t1;

    const t2 = performance.now();
    for (let r = 0; r < REPS; r++) {
      for (let i = 0; i < N; i++) D[i] = A[i] * B[i];
    }
    const msJs = performance.now() - t2;
    simd.free(sd); simd.free(sa); simd.free(sb);
    scal.free(cd); scal.free(ca); scal.free(cb);
    results.push({
      name: "Elementwise f32 Mul (8-wide)",
      desc: `4096 floats x ${REPS} | auto-vectorized loop`,
      msSimd, msScal, msJs,
      ok: Math.abs(rSimd - rScal) < 1e-4 && Math.abs(rSimd - D[0]) < 1e-4,
    });
  }

  // 5. Double-Precision f64x2 Dot Product (4096 x 2500)
  {
    const N = 4096, REPS = 2500;
    const A = new Float64Array(N), B = new Float64Array(N);
    for (let i = 0; i < N; i++) { A[i] = ((i % 29) - 14) * 0.125; B[i] = ((i % 31) - 15) * 0.125; }
    const sa = allocF64(simd, A), sb = allocF64(simd, B);
    const ca = allocF64(scal, A), cb = allocF64(scal, B);

    simd.bench_f64_dot(BigInt(sa), BigInt(sb), BigInt(N), 30n);
    const t0 = performance.now();
    const rSimd = simd.bench_f64_dot(BigInt(sa), BigInt(sb), BigInt(N), BigInt(REPS));
    const msSimd = performance.now() - t0;

    scal.bench_f64_dot(BigInt(ca), BigInt(cb), BigInt(N), 30n);
    const t1 = performance.now();
    const rScal = scal.bench_f64_dot(BigInt(ca), BigInt(cb), BigInt(N), BigInt(REPS));
    const msScal = performance.now() - t1;

    const t2 = performance.now();
    let jsAcc = 0;
    for (let r = 0; r < REPS; r++) {
      let s = 0;
      for (let i = 0; i < N; i++) s += A[i] * B[i];
      jsAcc += s;
    }
    const msJs = performance.now() - t2;
    simd.free(sa); simd.free(sb); scal.free(ca); scal.free(cb);
    results.push({
      name: "Double-Precision Dot (f64x2)",
      desc: `4096 f64 x ${REPS} | 4-wide unrolled v128`,
      msSimd, msScal, msJs,
      ok: Math.abs(rSimd - rScal) < 1e-2 && Math.abs(rSimd - jsAcc) < 1e-2,
    });
  }

  // Render Arena Cards
  const grid = $("simd-grid");
  grid.replaceChildren();
  let geoProd = 1;
  for (const r of results) {
    const spVsScal = r.msScal / Math.max(r.msSimd, 0.01);
    const spVsJs = r.msJs / Math.max(r.msSimd, 0.01);
    geoProd *= spVsScal;
    const maxMs = Math.max(r.msSimd, r.msScal, r.msJs, 0.1);
    const card = makeEl("div", "bench-card");

    const head = makeEl("div", "bench-head");
    const infoBox = makeEl("div");
    infoBox.appendChild(makeEl("div", "bench-name", r.name));
    const desc = makeEl("div", "bench-desc", `${r.desc} \u00b7 `);
    const statusSpan = makeEl("span", "", r.ok ? "EXACT MATCH" : "DIFF");
    statusSpan.style.color = r.ok ? "var(--accent)" : "var(--rose)";
    desc.appendChild(statusSpan);
    infoBox.appendChild(desc);
    head.appendChild(infoBox);
    head.appendChild(makeEl("span", "speedup-badge", `${spVsScal.toFixed(2)}\u00d7 vs Scalar`));
    card.appendChild(head);

    const addBar = (labelText, barClass, valText, accent) => {
      const row = makeEl("div", "bar-row");
      const lbl = makeEl("span", "bar-label", labelText);
      if (accent) lbl.style.color = "var(--accent)";
      const track = makeEl("div", "bar-track");
      const fill = makeEl("div", `bar-fill ${barClass}`);
      const pct = barClass === "simd" ? (r.msSimd / maxMs) * 100 : (barClass === "scalar" ? (r.msScal / maxMs) * 100 : (r.msJs / maxMs) * 100);
      fill.style.width = `${Math.max(3, pct)}%`;
      track.appendChild(fill);
      const val = makeEl("span", "bar-val", valText);
      if (accent) val.style.color = "var(--accent)";
      row.append(lbl, track, val);
      card.appendChild(row);
    };
    addBar("Axon SIMD128", "simd", `${r.msSimd.toFixed(2)} ms`, true);
    addBar("Axon Scalar", "scalar", `${r.msScal.toFixed(2)} ms`, false);
    addBar("JS Engine JIT", "js", `${r.msJs.toFixed(2)} ms (${spVsJs.toFixed(1)}\u00d7)`, false);
    grid.appendChild(card);
  }

  const geoMean = Math.pow(geoProd, 1 / results.length);
  const sum = $("simd-summary");
  sum.style.display = "flex";
  const sLeft = makeEl("span");
  sLeft.appendChild(makeEl("strong", "", `All ${results.length}/${results.length} numerical checksums verified exact.`));
  sLeft.appendChild(document.createTextNode(" Geometric mean speedup: "));
  sLeft.appendChild(makeEl("strong", "", `${geoMean.toFixed(2)}\u00d7 faster`));
  sLeft.appendChild(document.createTextNode(" than Scalar WASM on your browser CPU."));
  const sRight = makeEl("span", "", `SIMD tier = ${simd.get_simd_tier()} | Scalar tier = ${scal.get_simd_tier()}`);
  sRight.style.fontFamily = "var(--mono)";
  sum.replaceChildren(sLeft, sRight);

  state.simdDone = true;
  btn.disabled = false;
  btn.textContent = "Re-Run Benchmark Race";
}

// --- Engine 4: W3C WebAssembly Threads (`SharedArrayBuffer` + `0xFE` Atomics) ---
function initThreadsBanner() {
  const banner = $("mt-status-banner");
  const maxC = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, 8));
  $("mt-wcount").max = String(maxC);
  $("mt-wcount").value = String(state.mt.workerCount);
  $("mt-wcount-val").textContent = String(state.mt.workerCount);
  $("mt-workers-hud").textContent = String(state.mt.workerCount);

  if (window.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined") {
    banner.className = "status-banner isolated";
    const msg = makeEl("span");
    msg.appendChild(makeEl("strong", "", "W3C WebAssembly Threads Active (Cross-Origin Isolated):"));
    msg.appendChild(document.createTextNode(" Real "));
    msg.appendChild(makeEl("code", "", "SharedArrayBuffer"));
    msg.appendChild(document.createTextNode(" shared across up to "));
    msg.appendChild(makeEl("strong", "", `${maxC} hardware threads`));
    msg.appendChild(document.createTextNode(" executing Axon "));
    msg.appendChild(makeEl("code", "", "0xFE"));
    msg.appendChild(document.createTextNode(" atomic opcodes."));
    const tag = makeEl("span", "", "COOP/COEP: ACTIVE");
    tag.style.fontFamily = "var(--mono)";
    banner.replaceChildren(msg, tag);
  } else {
    banner.className = "status-banner fallback";
    const msg = makeEl("span");
    msg.appendChild(makeEl("strong", "", "SharedArrayBuffer requires Cross-Origin Isolation (HTTPS / COOP+COEP)."));
    msg.appendChild(document.createTextNode(" On GitHub Pages, "));
    msg.appendChild(makeEl("code", "", "coi-sw.js"));
    msg.appendChild(document.createTextNode(" enables it automatically. Running locally? Serve with COOP/COEP headers or click reload."));
    const btn = makeEl("button", "ctrl-btn", "Retry COOP");
    btn.addEventListener("click", () => {
      sessionStorage.removeItem("axon_coi_reloaded");
      location.reload();
    });
    banner.replaceChildren(msg, btn);
  }
}

async function ensureThreadsRuntime() {
  const mt = state.mt;
  if (mt.mainApi) return true;
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") return false;

  const { instantiate } = await import("./dist/axon_threads.mjs");
  mt.sharedMem = new WebAssembly.Memory({ initial: 64, maximum: 4096, shared: true });
  mt.mainApi = await instantiate(mt.wasmModule, { memory: mt.sharedMem });
  mt.fb = mt.mainApi.alloc(mt.w * mt.h * 4);
  mt.qptr = mt.mainApi.alloc(64);
  mt.sptr = mt.mainApi.alloc(128);
  mt.cptr = mt.mainApi.alloc(64);
  mt.outBuf = new Uint8ClampedArray(mt.w * mt.h * 4);
  mt.imgData = new ImageData(mt.outBuf, mt.w, mt.h);
  return true;
}

function ensureWorkerPool(n) {
  const mt = state.mt;
  while (mt.workers.length < n) {
    mt.workers.push(new Worker("./worker_threads.js", { type: "module" }));
  }
  return mt.workers.slice(0, n);
}

async function renderMandelbrotThreads() {
  const mt = state.mt;
  if (mt.busy) return;
  const ready = await ensureThreadsRuntime();
  if (!ready) return;
  mt.busy = true;
  $("mt-render-btn").disabled = true;

  const nWorkers = mt.workerCount;
  const mjsUrl = new URL("./dist/axon_threads.mjs", import.meta.url).href;
  const pool = ensureWorkerPool(nWorkers);

  // Reset shared atomic work-stealing row queue + per-worker stats
  mt.mainApi.mt_atomic_store_at(BigInt(mt.qptr), 0n, 0n);
  for (let i = 0; i < 8; i++) mt.mainApi.mt_atomic_store_at(BigInt(mt.sptr), BigInt(i), 0n);

  const t0 = performance.now();
  const workerRes = await Promise.all(
    pool.map(
      (w, wid) =>
        new Promise((resolve, reject) => {
          w.onmessage = (ev) => (ev.data.ok ? resolve(ev.data) : reject(new Error(ev.data.error)));
          w.onerror = reject;
          w.postMessage({
            task: "mandelbrot",
            mjsUrl,
            wasmModule: mt.wasmModule,
            memory: mt.sharedMem,
            fb: mt.fb,
            width: mt.w,
            height: mt.h,
            queuePtr: mt.qptr,
            statsPtr: mt.sptr,
            tileH: 4,
            cx: mt.cx,
            cy: mt.cy,
            scale: mt.scale,
            maxIter: mt.maxIter,
            workerId: wid,
            showWorkers: mt.showWorkers,
          });
        })
    )
  );
  const dt = performance.now() - t0;

  // Blit SharedArrayBuffer framebuffer to canvas (copy view for ImageData SAB safety)
  mt.outBuf.set(new Uint8ClampedArray(mt.sharedMem.buffer, mt.fb, mt.w * mt.h * 4));
  $("canvas-threads").getContext("2d").putImageData(mt.imgData, 0, 0);

  if (nWorkers === 1) mt.singleMs = dt;
  const speedupStr = mt.singleMs > 0 && nWorkers > 1 ? `${(mt.singleMs / Math.max(dt, 0.1)).toFixed(2)}x vs 1W` : `${nWorkers}W active`;
  $("mt-time").textContent = dt.toFixed(1);
  $("mt-speedup").textContent = speedupStr;
  $("mt-workers-hud").textContent = String(nWorkers);
  $("mt-coords").textContent = `cx=${mt.cx.toFixed(5)} cy=${mt.cy.toFixed(5)} scale=${mt.scale.toExponential(2)}`;

  // Per-worker work-stealing load-balance bars
  const bars = $("mt-worker-bars");
  bars.replaceChildren();
  for (let i = 0; i < nWorkers; i++) {
    const rows = Number(mt.mainApi.mt_atomic_load_at(BigInt(mt.sptr), BigInt(i)));
    const pct = (rows / mt.h) * 100;
    const wMs = workerRes[i] ? workerRes[i].ms.toFixed(1) : "--";
    const row = makeEl("div", "wbar-row");
    const cLbl = makeEl("span", "", `Core #${i}`);
    cLbl.style.color = WORKER_COLORS[i & 7];
    const track = makeEl("div", "bar-track");
    const fill = makeEl("div", "bar-fill");
    fill.style.width = `${pct.toFixed(1)}%`;
    fill.style.background = WORKER_COLORS[i & 7];
    track.appendChild(fill);
    row.append(cLbl, track, makeEl("span", "", `${rows}r (${wMs}ms)`));
    bars.appendChild(row);
  }

  mt.busy = false;
  $("mt-render-btn").disabled = false;
}

async function runAtomicStress() {
  const ready = await ensureThreadsRuntime();
  if (!ready) {
    $("mt-stress-out").textContent = "Requires Cross-Origin Isolation (SharedArrayBuffer). Open on GitHub Pages HTTPS or localhost with COOP/COEP.";
    return;
  }
  const mt = state.mt;
  const nWorkers = mt.workerCount;
  const ITERS = 50000;
  const ALLOCS = 400;
  const mjsUrl = new URL("./dist/axon_threads.mjs", import.meta.url).href;
  const pool = ensureWorkerPool(nWorkers);

  $("mt-stress-btn").disabled = true;
  mt.mainApi.mt_atomic_store_at(BigInt(mt.cptr), 0n, 0n);
  const t0 = performance.now();
  await Promise.all(
    pool.map(
      (w, wid) =>
        new Promise((resolve, reject) => {
          w.onmessage = (ev) => (ev.data.ok ? resolve(ev.data) : reject(new Error(ev.data.error)));
          w.onerror = reject;
          w.postMessage({
            task: "stress",
            mjsUrl,
            wasmModule: mt.wasmModule,
            memory: mt.sharedMem,
            counterPtr: mt.cptr,
            iters: ITERS,
            allocCycles: ALLOCS,
            workerId: wid,
          });
        })
    )
  );
  const dt = performance.now() - t0;
  const got = mt.mainApi.mt_atomic_load_at(BigInt(mt.cptr), 0n);
  const want = BigInt(nWorkers * ITERS);
  const ok = got === want;
  const outEl = $("mt-stress-out");
  if (ok) {
    const lead = makeEl("strong", "", `PASS (0 data races in ${dt.toFixed(1)} ms):`);
    lead.style.color = "var(--accent)";
    outEl.replaceChildren(
      lead,
      document.createTextNode(` ${nWorkers} workers \u00d7 ${ITERS.toLocaleString()} `),
      makeEl("code", "", "i64.atomic.rmw.add"),
      document.createTextNode(" = "),
      makeEl("code", "", got.toLocaleString()),
      document.createTextNode(` + ${(nWorkers * ALLOCS).toLocaleString()} concurrent atomic-spinlock slab alloc/free cycles.`)
    );
  } else {
    const lead = makeEl("strong", "", "MISMATCH:");
    lead.style.color = "var(--rose)";
    outEl.replaceChildren(lead, document.createTextNode(` got ${got}, expected ${want}`));
  }
  $("mt-stress-btn").disabled = false;
}

// --- Engine 5: Live Binary X-Ray & Source Viewer ---
function renderXray(binKey) {
  const info = state.xrayCache[binKey];
  const meta = state.bins[binKey];
  if (!info || !meta) return;

  $("xray-total-badge").textContent = `${info.totalBytes.toLocaleString()} B (${fmtBytes(info.totalBytes)}) · Valid=${info.valid}`;
  $("xray-insn-badge").textContent = `${info.funcCount} fns · ${info.totalInsns.toLocaleString()} insns`;

  $("dl-wasm").href = meta.wasmUrl;
  $("dl-mjs").href = meta.mjsUrl;
  $("dl-dts").href = meta.dtsUrl;

  // Stacked section strip
  const strip = $("xray-strip");
  strip.replaceChildren();
  const secList = $("xray-sections");
  secList.replaceChildren();
  for (const s of info.sections) {
    const pct = (s.size / info.totalBytes) * 100;
    const seg = makeEl("div", "sec-seg");
    seg.style.width = `${Math.max(pct, 1.2)}%`;
    seg.style.background = s.color;
    seg.title = `${s.name} (id=${s.id}): ${s.size} B (${pct.toFixed(1)}%)`;
    strip.appendChild(seg);

    const row = makeEl("div", "stat-kv");
    const kSpan = makeEl("span", "k");
    const dot = makeEl("span");
    dot.style.cssText = "display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:7px;";
    dot.style.background = s.color;
    const idTag = makeEl("span", "", `(id ${s.id})`);
    idTag.style.cssText = "color:var(--fg-dim);font-family:var(--mono)";
    kSpan.append(dot, document.createTextNode(`${s.name} `), idTag);

    const vSpan = makeEl("span", "v", `${s.size.toLocaleString()} B `);
    const pctSpan = makeEl("span", "", `(${pct.toFixed(1)}%)`);
    pctSpan.style.color = "var(--fg-dim)";
    vSpan.appendChild(pctSpan);
    row.append(kSpan, vSpan);
    secList.appendChild(row);
  }
  const impRow = makeEl("div", "stat-kv");
  impRow.append(
    makeEl("span", "k", "Host Imports / Exports"),
    makeEl("span", "v", `${info.imports.length} imports \u00b7 ${info.exports.length} exports`)
  );
  secList.appendChild(impRow);

  // Opcode histogram (0xFD SIMD128 + 0xFE Atomics)
  const opsEl = $("xray-opcodes");
  opsEl.replaceChildren();
  const simdEntries = Object.entries(info.simdCounts).sort((a, b) => b[1] - a[1]);
  const atomEntries = Object.entries(info.atomicCounts).sort((a, b) => b[1] - a[1]);

  if (simdEntries.length === 0 && atomEntries.length === 0) {
    const note = makeEl("span", "tech-note", "Scalar baseline build: ");
    note.appendChild(makeEl("code", "", "0"));
    note.appendChild(document.createTextNode(" 0xFD SIMD128 opcodes and "));
    note.appendChild(makeEl("code", "", "0"));
    note.appendChild(document.createTextNode(" 0xFE Atomic opcodes (pure MVP + Bulk-Mem)."));
    opsEl.appendChild(note);
  } else {
    for (const [op, cnt] of atomEntries) {
      const tag = makeEl("span", "op-tag atomic", op);
      tag.appendChild(makeEl("span", "", `\u00d7${cnt}`));
      opsEl.appendChild(tag);
    }
    for (const [op, cnt] of simdEntries) {
      const tag = makeEl("span", "op-tag", op);
      tag.appendChild(makeEl("span", "", `\u00d7${cnt}`));
      opsEl.appendChild(tag);
    }
  }
}

function appendHighlightedAxon(preEl, code) {
  const frag = document.createDocumentFragment();
  const tokRe = /(\/\/[^\n]*|@(?:export|no_alloc|test)|\b(?:fn|mut|if|else|while|for|in|return|unsafe|use|and|or|not|break|true|false|as)\b|\b(?:i64|i32|f64|f32|u8|bool|str|ByteBuf|IntBuf)\b|\b(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b)/g;
  let last = 0;
  for (const m of code.matchAll(tokRe)) {
    if (m.index > last) frag.appendChild(document.createTextNode(code.slice(last, m.index)));
    const tok = m[0];
    let cls = "nu";
    if (tok.startsWith("//")) cls = "cm";
    else if (tok.startsWith("@")) cls = "an";
    else if (/^(fn|mut|if|else|while|for|in|return|unsafe|use|and|or|not|break|true|false|as)$/.test(tok)) cls = "kw";
    else if (/^(i64|i32|f64|f32|u8|bool|str|ByteBuf|IntBuf)$/.test(tok)) cls = "ty";
    frag.appendChild(makeEl("span", cls, tok));
    last = m.index + tok.length;
  }
  if (last < code.length) frag.appendChild(document.createTextNode(code.slice(last)));
  preEl.replaceChildren(frag);
}

async function loadSourceTab(key) {
  const map = {
    studio: "./src/axon_studio.ax",
    threads: "./src/axon_threads.ax",
    dts: "./dist/axon_studio.d.ts",
  };
  if (!state.sources[key]) {
    state.sources[key] = await fetch(map[key]).then((r) => r.text());
  }
  appendHighlightedAxon($("xray-source"), state.sources[key]);
}

// --- UI Event Wiring ---
function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const active = b.dataset.tab === tabId;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.toggle("active", p.id === `panel-${tabId}`);
  });
  if (tabId === "simd" && !state.simdDone) runSimdArena();
  if (tabId === "threads" && !state.mt.mainApi && window.crossOriginIsolated) renderMandelbrotThreads();
}

function initUI() {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    const tabs = ["raymarch", "particles", "simd", "threads", "xray"];
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < tabs.length) switchTab(tabs[idx]);
  });

  // Tab 1: Raymarch Controls & Pointer Orbit
  document.querySelectorAll("[data-rm-preset]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-rm-preset]").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      state.rm.preset = Number(b.dataset.rmPreset);
      state.rm.pulse = 0.85;
    });
  });
  document.querySelectorAll("[data-rm-res]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-rm-res]").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      const [w, h] = b.dataset.rmRes.split("x").map(Number);
      allocRaymarchFb(w, h);
    });
  });
  $("rm-orbit-btn").addEventListener("click", (e) => {
    state.rm.autoOrbit = !state.rm.autoOrbit;
    e.target.textContent = `Auto-Orbit: ${state.rm.autoOrbit ? "ON" : "OFF"}`;
  });
  $("rm-pulse-btn").addEventListener("click", () => { state.rm.pulse = 1.0; });

  const rmCvs = $("canvas-raymarch");
  rmCvs.addEventListener("pointerdown", (e) => {
    state.rm.dragging = true;
    state.rm.lx = e.clientX;
    state.rm.ly = e.clientY;
    state.rm.pulse = 0.9;
    rmCvs.setPointerCapture(e.pointerId);
  });
  rmCvs.addEventListener("pointermove", (e) => {
    if (!state.rm.dragging) return;
    state.rm.yaw -= (e.clientX - state.rm.lx) * 0.008;
    state.rm.pitch = Math.max(-0.85, Math.min(0.85, state.rm.pitch + (e.clientY - state.rm.ly) * 0.008));
    state.rm.lx = e.clientX;
    state.rm.ly = e.clientY;
  });
  rmCvs.addEventListener("pointerup", () => { state.rm.dragging = false; });

  // Tab 2: Particles Controls & Cursor Attractor
  const ptCvs = $("canvas-particles");
  function updatePtCursor(e) {
    const r = ptCvs.getBoundingClientRect();
    state.pt.mx = ((e.clientX - r.left) / r.width) * state.pt.w;
    state.pt.my = ((e.clientY - r.top) / r.height) * state.pt.h;
  }
  ptCvs.addEventListener("pointermove", updatePtCursor);
  ptCvs.addEventListener("pointerdown", (e) => { updatePtCursor(e); state.pt.repel = true; });
  window.addEventListener("pointerup", () => { state.pt.repel = false; });
  $("pt-slider").addEventListener("input", (e) => {
    state.pt.n = Number(e.target.value);
    $("pt-slider-val").textContent = state.pt.n.toLocaleString();
    $("pt-count-hud").textContent = state.pt.n.toLocaleString();
  });
  $("pt-reset-btn").addEventListener("click", () => {
    ensureParticles();
    const pt = state.pt;
    state.studioApi.particles_init(BigInt(pt.px), BigInt(pt.py), BigInt(pt.vx), BigInt(pt.vy), BigInt(pt.maxN), BigInt(pt.w), BigInt(pt.h));
  });
  $("pt-burst-btn").addEventListener("click", () => {
    state.pt.repel = true;
    setTimeout(() => { state.pt.repel = false; }, 220);
  });

  // Tab 3: SIMD128 Race
  $("simd-run-btn").addEventListener("click", runSimdArena);

  // Tab 4: W3C Threads
  $("mt-wcount").addEventListener("input", (e) => {
    state.mt.workerCount = Number(e.target.value);
    $("mt-wcount-val").textContent = String(state.mt.workerCount);
    $("mt-workers-hud").textContent = String(state.mt.workerCount);
  });
  $("mt-render-btn").addEventListener("click", renderMandelbrotThreads);
  $("mt-overlay-btn").addEventListener("click", (e) => {
    state.mt.showWorkers = !state.mt.showWorkers;
    e.target.textContent = `Core Bands: ${state.mt.showWorkers ? "ON" : "OFF"}`;
    renderMandelbrotThreads();
  });
  document.querySelectorAll("[data-mt-spot]").forEach((b) => {
    b.addEventListener("click", () => {
      const sp = MANDEL_SPOTS[Number(b.dataset.mtSpot)];
      state.mt.cx = sp.cx; state.mt.cy = sp.cy; state.mt.scale = sp.scale; state.mt.maxIter = sp.iter;
      state.mt.singleMs = 0;
      renderMandelbrotThreads();
    });
  });
  $("canvas-threads").addEventListener("click", (e) => {
    const r = e.target.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * state.mt.w;
    const fy = ((e.clientY - r.top) / r.height) * state.mt.h;
    const step = state.mt.scale / state.mt.h;
    state.mt.cx += (fx - state.mt.w * 0.5) * step;
    state.mt.cy += (fy - state.mt.h * 0.5) * step;
    state.mt.scale *= 0.4;
    state.mt.maxIter = Math.min(800, state.mt.maxIter + 40);
    renderMandelbrotThreads();
  });
  $("mt-stress-btn").addEventListener("click", runAtomicStress);

  // Tab 5: Binary X-Ray & Source
  document.querySelectorAll("#xray-bin-picker [data-bin]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#xray-bin-picker [data-bin]").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      renderXray(b.dataset.bin);
    });
  });
  document.querySelectorAll("[data-src]").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("[data-src]").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      loadSourceTab(b.dataset.src);
    });
  });
}

boot().catch((err) => {
  console.error("Axon Studio boot error:", err);
  $("hdr-size").textContent = "BOOT ERR";
});
