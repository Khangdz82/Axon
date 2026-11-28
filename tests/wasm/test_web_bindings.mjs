import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const simdWasmPath = process.argv[2];
const simdMjsPath = process.argv[3];
const simdDtsPath = process.argv[4];
const scalarWasmPath = process.argv[5];

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
}

// 1. Validate both binaries + verify ZERO imports + verify 0xFD count (SIMD > 0, scalar == 0)
const simdBytes = fs.readFileSync(simdWasmPath);
const scalarBytes = fs.readFileSync(scalarWasmPath);
assert(WebAssembly.validate(simdBytes), 'SIMD web wasm must validate');
assert(WebAssembly.validate(scalarBytes), 'Scalar web wasm must validate');

const simdMod = new WebAssembly.Module(simdBytes);
const scalarMod = new WebAssembly.Module(scalarBytes);
const simdImports = WebAssembly.Module.imports(simdMod);
const scalarImports = WebAssembly.Module.imports(scalarMod);
assert(simdImports.length === 0, `Expected 0 imports for pure wasm32-web lib, got ${simdImports.length}`);
assert(scalarImports.length === 0, `Expected 0 imports for scalar lib, got ${scalarImports.length}`);

// Scan code section for 0xFD prefix
function countSimdPrefix(bytes) {
  let pos = 8;
  while (pos < bytes.length) {
    const id = bytes[pos++];
    let sz = 0, shift = 0;
    while (true) { const b = bytes[pos++]; sz |= (b & 0x7f) << shift; if ((b & 0x80) === 0) break; shift += 7; }
    if (id === 10) {
      let c = 0;
      for (let i = pos; i < pos + sz; i++) if (bytes[i] === 0xFD) c++;
      return c;
    }
    pos += sz;
  }
  return 0;
}
const simdFd = countSimdPrefix(simdBytes);
const scalarFd = countSimdPrefix(scalarBytes);
assert(simdFd > 20, `Expected SIMD128 opcodes in SIMD build, got ${simdFd}`);
assert(scalarFd === 0, `Expected 0 SIMD128 0xFD bytes in --simd=scalar build, got ${scalarFd}`);

// 2. Verify generated `.d.ts` has typed TS signatures
const dts = fs.readFileSync(simdDtsPath, 'utf8');
assert(dts.includes('add_f64(a: number, b: number): number;'), 'd.ts missing typed add_f64');
assert(dts.includes('is_even(n: bigint | number): boolean;'), 'd.ts missing typed is_even');
assert(dts.includes('greet_upper(name: string): string;'), 'd.ts missing typed greet_upper');

// 3. Import generated `.mjs` loader and verify every JS-typed API!
const { instantiate } = await import(pathToFileURL(path.resolve(simdMjsPath)).href);
const simdApi = await instantiate(simdBytes);
const scalarApi = await instantiate(scalarBytes);

assert(simdApi.has_simd() === true, 'simdApi.has_simd() should be true');
assert(scalarApi.has_simd() === false, 'scalarApi.has_simd() should be false');
assert(Math.abs(simdApi.add_f64(4.0, 2.0) - 11.0) < 1e-9, 'add_f64(4, 2) == 11');
assert(simdApi.is_even(42) === true && simdApi.is_even(43) === false, 'is_even bool wrapper');
assert(simdApi.tail_sum(200000, 0) === 20000100000n, 'tail_sum(200000, 0) O(1) stack');
assert(simdApi.greet_upper('Axon Wasm 2.0') === 'HELLO, AXON WASM 2.0!', 'greet_upper string interop');

const pA = simdApi.writeF32Array(new Float32Array([1, 2, 3, 4, 5, 6, 7, 8]));
const pB = simdApi.writeF32Array(new Float32Array([2, 2, 2, 2, 2, 2, 2, 2]));
assert(Math.abs(simdApi.dot_f32_arrays(pA, pB, 8) - 72.0) < 1e-4, 'dot_f32_arrays == 72');
simdApi.free(Number(pA));
simdApi.free(Number(pB));

// 4. Head-to-head SIMD128 vs Scalar Micro-Benchmark
function setupBench(api) {
  const N_F32 = 4096;
  const fa = new Float32Array(N_F32), fb = new Float32Array(N_F32);
  for (let i = 0; i < N_F32; i++) { fa[i] = (i % 13) * 0.25; fb[i] = ((i * 7) % 11) * 0.5; }
  const pa = api.writeF32Array(fa), pb = api.writeF32Array(fb);

  const M = 64;
  const ma = new Float32Array(M * M), mb = new Float32Array(M * M);
  for (let i = 0; i < M * M; i++) { ma[i] = (i % 7) * 0.1; mb[i] = (i % 5) * 0.2; }
  const pma = api.writeF32Array(ma), pmb = api.writeF32Array(mb);
  const pmc = BigInt(api.alloc(M * M * 4) >>> 0);

  const N_U8 = 32768;
  const pu8 = BigInt(api.alloc(N_U8) >>> 0);
  const u8v = new Uint8Array(api.memory.buffer, Number(pu8), N_U8);
  for (let i = 0; i < N_U8; i++) u8v[i] = (i * 37) & 255;

  const N_F64 = 4096;
  const pdA = BigInt(api.alloc(N_F64 * 8) >>> 0), pdB = BigInt(api.alloc(N_F64 * 8) >>> 0);
  const f64A = new Float64Array(api.memory.buffer, Number(pdA), N_F64);
  const f64B = new Float64Array(api.memory.buffer, Number(pdB), N_F64);
  for (let i = 0; i < N_F64; i++) { f64A[i] = (i % 17) * 0.5; f64B[i] = (i % 19) * 0.25; }

  const s1 = 'Axon_WebAssembly_2_0_SIMD128_ZeroGC_'.repeat(64);
  const s2 = 'Axon_WebAssembly_2_0_SIMD128_ZeroGC_'.repeat(64);
  return { pa, pb, N_F32, pma, pmb, pmc, M, pu8, N_U8, pdA, pdB, N_F64, s1, s2 };
}

function measure(fn) {
  fn(); // warmup
  const t0 = performance.now();
  const res = fn();
  const dt = performance.now() - t0;
  return { dt, res };
}

const sCtx = setupBench(simdApi);
const cCtx = setupBench(scalarApi);

const benches = [
  ['dot_f32 (4096 x 5000)', () => simdApi.bench_dot_f32_loop(sCtx.pa, sCtx.pb, sCtx.N_F32, 5000), () => scalarApi.bench_dot_f32_loop(cCtx.pa, cCtx.pb, cCtx.N_F32, 5000)],
  ['gemm_f32 (64x64x64 x 40)', () => simdApi.bench_gemm_f32(sCtx.pma, sCtx.pmb, sCtx.pmc, sCtx.M, sCtx.M, sCtx.M, 40), () => scalarApi.bench_gemm_f32(cCtx.pma, cCtx.pmb, cCtx.pmc, cCtx.M, cCtx.M, cCtx.M, 40)],
  ['u8_sum (32KB x 1000)', () => simdApi.bench_sum_u8(sCtx.pu8, sCtx.N_U8, 1000), () => scalarApi.bench_sum_u8(cCtx.pu8, cCtx.N_U8, 1000)],
  ['f64_dot (4096 x 2000)', () => simdApi.bench_dot_f64(sCtx.pdA, sCtx.pdB, sCtx.N_F64, 2000), () => scalarApi.bench_dot_f64(cCtx.pdA, cCtx.pdB, cCtx.N_F64, 2000)],
  ['str_eq (2304B x 20000)', () => simdApi.bench_str_eq(sCtx.s1, sCtx.s2, 20000), () => scalarApi.bench_str_eq(cCtx.s1, cCtx.s2, 20000)],
];

console.log(`[PASS] wasm32-web + --emit-js verified: 0 imports | simd=${simdBytes.length}B (0xFD=${simdFd}) | scalar=${scalarBytes.length}B (0xFD=${scalarFd})`);
console.log('--- SIMD128 vs --simd=scalar Benchmark (Node.js V8) ---');
for (const [name, fSimd, fScalar] of benches) {
  const r1 = measure(fSimd);
  const r2 = measure(fScalar);
  if (typeof r1.res === 'bigint') assert(r1.res === r2.res, `${name} exact mismatch: ${r1.res} vs ${r2.res}`);
  else assert(Math.abs(r1.res - r2.res) / Math.max(1, Math.abs(r2.res)) < 1e-3, `${name} float mismatch: ${r1.res} vs ${r2.res}`);
  const speedup = r2.dt / Math.max(0.01, r1.dt);
  console.log(`  ${name.padEnd(26)} | scalar=${r2.dt.toFixed(2)}ms | SIMD128=${r1.dt.toFixed(2)}ms | speedup=${speedup.toFixed(2)}x`);
}
