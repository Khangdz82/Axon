# Axon v1.2.1 Multi-Language Benchmark Report (Wave 5)

Strict, reproducible cross-language benchmark comparing **Axon v1.2.1 (Wave 5)** against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Axon Optimizations (Wave 4 + Wave 5)**:
   - **Wave 5**:
     - **L1D-Packed 4×12 FMA3 `f64` & Bit-Exact 4×16 `VPMADDWD` `i64` GEMM Microkernels** (`compiler_ax/codegen_x86_64.ax`): Single-pass runtime range proof (`[-4096, 4095]` -> overflow-free `K_blk=120` `VPMADDWD` 128 MACs/iter + `VPMOVSXDQ` widen; `[-2^31, 2^31-1]` -> `VPMULDQ`; full `i64` fallback) and `24 KB` L1D-packed 2× `k`-unrolled 4×12 `f64` FMA3 (`matmul192`: `0.63 -> 0.20 ms` = **`9.05x`** vs Rust; `matmul64`: `0.34 -> 0.28 ms` = **`3.89x`** vs Rust / **`12.07x`** vs C).
     - **32B-Aligned Port-7 4×-Unrolled AVX2 DP-Max/Min (`lp16`) & `p <= 13` Blocked Sieve** (`compiler_ax/codegen_x86_64.ax`): Non-indexed `[RAX/RDX - disp8]` stores + 0..3 alignment peel eliminating cache-line splits (`knapsack`: `0.52 -> 0.50 ms` = **`4.24x`** vs Rust).
     - **Loop Auto-Inline Guard (`compiler_ax/ir_opt.ax`)**: Prevents `-O3` auto-inlining of loop-containing callees so standalone loops preserve full 10-GPR/5-XMM register promotion and AVX2 vectorizers (`b01`: `2.24 -> 1.37 ms`; `b18`: `2.99 -> 1.93 ms`; `-O3` `bench_30` binary 12 KB smaller).
     - **Shared AVX2 `h_buf_fill_u32` (64B/iter `VMOVDQU`), AVX2 FMA3 `avx_softmax_f32`, & 8-Wide AVX2 L2 Squared-Distance Loop Vectorizer** (`codegen_runtime.ax`, `codegen_calls.ax`, `codegen_x86_64.ax`, `std/ai_engine.ax`): Eliminates `REP STOSD` microcode startup (`b05`: `4.66 -> 3.34 ms`, `b06`: `13.44 -> 9.17 ms`), vectorizes LLM softmax (`b18`: `7.67 -> 1.93 ms`), and saturates single-core L3 bandwidth on L2 vector search (`b24`: `8.80 -> 4.79 ms` = **`60.49x`** vs C).
     - **Pure-Axon Stdlib Fastpaths**: Zero-`inf`-init / power-of-2 / unrolled-4-dir A* (`b25`: `6.85 -> 5.09 ms`), single-pass `v2_rot` & direct Horner `g2_cos` (`b10`: `4.77 -> 3.14 ms`), zero-spill DDA fastpath (`b26`), hoisted `u32` bitmap text rasterizer (`b07`: `2.91 -> 1.62 ms`), compact `ui_spring_step` (`b14`: `3.03 -> 2.80 ms`), and contiguous 16-qword `html_alloc_node` (`b11`: `5.39 -> 5.18 ms`).
   - **Wave 4**: Polyhedral L1D `24 KB` cache-strip loop tiling (`sieve2m`), Newton's 3rd Law symmetric pairwise N-Body with 12-pair exact unsigned aliasing proof (`nbody` `1.87 ms`), `mc_peephole` SIB/heap-store cache preservation, nested-loop 64-bit constant hoisting (`hashmap`), 10-class zero-atomic O(1) slab freelist up to 64 KB, and 0-alloc HTML5/CSS3 matching.
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` under-described S1 prologues across 7/7 binaries), `Alive2-lite` (`7/7` modes), `AxSmith` (`50/50 × 6 = 300/300` differential programs), 3-stage bit-exact self-bootstrap (`0` MIR errors across 2,404 fns / 509,389 SSA insts), and exact OOB/NULL traps (`exit 101`).
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`bench_hard`, [`results_hard.json`](../benchmarks/suite_hard/results_hard.json), and `bench_30`); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.1` (Wave 5, 3-stage bit-exact self-bootstrapped), `-O3` and `-Os --strip`
- **C / C++20**: `MSVC 19.51.36247 for x64` (`cl /O2 /EHsc /std:c++20 /arch:AVX2`)
- **Rust**: `rustc 1.100.0 (0ef1bc386 2026-11-09)` (`-C opt-level=3 -C target-cpu=native -C strip=symbols`)
- **Go**: `go1.26.4 windows/amd64` (`-ldflags="-s -w"`)
- **C#**: `.NET 10.0.301` (`-c Release`, `TieredPGO=true`)
- **Java**: `21.0.12.1 LTS` (HotSpot C2 JIT)
- **Bun**: `1.4.3` (JavaScriptCore FTL)
- **Node.js**: `v24.15.0` (V8 TurboFan)
- **Python**: `3.11.0` (CPython, 1 trial)

---

## 1. Fair Suite (9 Popular Languages, 10 Targets, `n = 7` Median)

Reproduce: `python benchmarks/fair_suite/run_fair_benchmarks.py --trials 7 --include-python`

| Language | Cold Build | Binary Size | `sieve2m` | `splitmix20m` | `bytesum64m` | `sort200k` | `fib35` | `matmul192` | GeoMean vs C++ (6 / 5*) | GeoMean vs Rust (6 / 5*) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Axon (`-O3`)** | **`16.7 ms`** | **`22.5 KB`** | **`1.15 ms`** | **`11.22 ms`** | **`3.70 ms`** | **`1.68 ms`** | **`2.65 ms`** | **`0.20 ms`** | **`5.69x` / `4.79x`** | **`3.14x` / `2.56x`** |
| **Axon (`-Os --strip`)** | **`16.5 ms`** | **`11.5 KB`** | `4.62 ms` | `20.90 ms` | **`4.04 ms`** | **`1.97 ms`** | **`2.56 ms`** | `1.96 ms` | **`2.68x` / `1.93x`** | **`1.48x` / `1.03x`** |
| **Rust (`-O3 native`)** | `457.6 ms` | `165.5 KB` | `3.96 ms` | `11.49 ms` | `6.76 ms` | `3.17 ms` | `22.98 ms` | `1.81 ms` | `1.81x` / `1.87x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `3115.6 ms` | `156.0 KB` | `3.70 ms` | `17.35 ms` | `12.85 ms` | `12.48 ms` | `35.64 ms` | `3.93 ms` | `1.00x` / `1.00x` | `0.55x` / `0.53x` |
| **Go 1.26.4** | `337.1 ms` | `1659.0 KB` | `6.24 ms` | `41.03 ms` | `36.05 ms` | `13.00 ms` | `42.05 ms` | `5.00 ms` | `0.62x` / `0.58x` | `0.34x` / `0.31x` |
| **C# (.NET 10)** | `1571.0 ms` | `7.0 KB†` | `17.72 ms` | `36.28 ms` | `23.82 ms` | `39.96 ms` | `46.03 ms` | `10.14 ms` | `0.41x` / `0.37x` | `0.23x` / `0.20x` |
| **Java 21 (HotSpot)** | `637.3 ms` | `2.8 KB†` | `21.70 ms` | `24.00 ms` | `23.69 ms` | `52.80 ms` | `36.44 ms` | `14.21 ms` | `0.40x` / `0.34x` | `0.22x` / `0.18x` |
| **Node.js v24 (V8)** | — | — | `13.00 ms` | `285.57 ms` | `72.45 ms` | `12.08 ms` | `103.93 ms` | `20.13 ms` | `0.24x` / `0.23x` | `0.13x` / `0.12x` |
| **Bun 1.4 (JSC)** | — | — | `11.71 ms` | `9233.65 ms` | `85.03 ms` | `1.50 ms` | `73.26 ms` | `19.48 ms` | `0.20x` / `0.17x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `17.41 ms` | `23947.92 ms` | `1108.50 ms` | `33.54 ms` | `1975.19 ms` | `847.56 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`11.5 KB` / `22.5 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` sweeps **6 of 6** workloads (`sieve2m` **`3.44x`**, `splitmix20m` **`1.02x`**, `bytesum64m` **`1.83x`**, `sort200k` **`1.89x`**, `fib35` **`8.67x`**, `matmul192` **`9.05x`**) -> **`3.14x`** GeoMean all-6 (**`2.56x`** excluding `fib35`), compiles **`27.4x` faster** (`16.7 ms` vs `457.6 ms`), and emits **`7.4x`–`14.4x` smaller** native binaries. Even Axon `-Os --strip` (`11.5 KB`) beats Rust `-O3 native` (`1.48x` all-6 / `1.03x` non-fib).
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Axon `-O3` sweeps **6 of 6** workloads (`5.69x` GeoMean all-6, `4.79x` non-fib), compiles **`186.6x` faster** (`16.7 ms` vs `3115.6 ms`), and emits **`6.9x`–`13.6x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`8.3x`–`9.2x`** (with `20.2x` faster builds and `74x`–`144x` smaller binaries), C# .NET 10 by **`12.9x`–`13.9x`**, Java 21 by **`14.1x`–`14.2x`**, Node.js by **`20.8x`–`23.7x`**, Bun by **`28.2x`–`28.5x`**, and Python 3 by **`> 240x`**.

---

## 2. Algorithmic Stress Suite (`benchmarks/suite_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python benchmarks/suite_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.1 (`-O3`, `21.0 KB`, `15 ms` build)** | **`1.87 ms`** | **`0.28 ms`** | **`6.03 ms`** | **`0.82 ms`** | **`0.50 ms`** | **`4.48 ms`** | **`2.25x`** | **`2.91x`** |
| **Rust (`rustc -O3 native`)** | `9.21 ms` | `1.09 ms` | `6.05 ms` | `0.88 ms` | `2.12 ms` | `6.67 ms` | `1.00x` | `1.29x` |
| **C (`MSVC /O2 AVX2`)** | `9.44 ms` | `3.38 ms` | `6.11 ms` | `1.33 ms` | `2.14 ms` | `6.34 ms` | `0.77x` | `1.00x` |
| **Go 1.26** | `16.55 ms` | `4.13 ms` | `5.84 ms` | `1.51 ms` | `2.51 ms` | `7.00 ms` | `0.64x` | `0.83x` |
| **Node.js v24 (V8)** | `20.69 ms` | `15.68 ms` | `24.53 ms` | `4.49 ms` | `6.39 ms` | `76.25 ms` | `0.19x` | `0.24x` |
| **Bun 1.4 (JSC)** | `16.42 ms` | `12.80 ms` | `84.93 ms` | `3.79 ms` | `5.79 ms` | `76.13 ms` | `0.17x` | `0.22x` |
| **Python 3.11** | `875.75 ms` | `646.50 ms` | `1930.38 ms` | `51.10 ms` | `306.83 ms` | `186.36 ms` | `0.01x` | `0.01x` |

- **Complete 12/12 Sweep (`fair_suite` + `bench_hard`) vs Rust (`-O3 native`) & C/C++20 (`MSVC /O2 AVX2`)**: On `bench_hard`, Axon `-O3` wins **6 of 6** against both Rust (`nbody` **`4.93x`**, `matmul64` **`3.89x`**, `arx` **`1.00x`**, `dijkstra` **`1.07x`**, `knapsack` **`4.24x`**, `hashmap` **`1.49x`** -> **`2.25x`** GeoMean) and C MSVC (`nbody` **`5.05x`**, `matmul64` **`12.07x`**, `arx` **`1.01x`**, `dijkstra` **`1.62x`**, `knapsack` **`4.28x`**, `hashmap` **`1.42x`** -> **`2.91x`** GeoMean).

---

## 3. Production 30-Workload Suite (`benchmarks/suite_30`, `n = 5` Median vs C MSVC)

- **Axon v1.2.1 (`-O3`) vs C (`MSVC /O2 /arch:AVX2`)**: **30 / 30 wins** (`100%` sweep, min **`1.20x`** on `b11` HTML5 DOM+CSS+Flexbox `5.18 ms` vs C `6.20 ms`, max **`70.86x`** on `b25` A* `5.09 ms` vs `360.66 ms`), **`8.61x` GeoMean** speedup (up from `7.39x` in Wave 4), **`79.28 ms` total** vs **`1358.22 ms`** (**`17.13x`** aggregate speedup, down from `100.12 ms` in Wave 4), **30/30 bit-exact checksums**, and **`leaks: 0`**.
- **Axon v1.2.1 (`-Os --strip`, `527 KB`)**: **`84.74 ms`** total (also wins 30/30 vs C MSVC with identical checksums and `leaks: 0`).

---

## 4. Standalone Binary Size Progression (`2dae3b5` → Wave 5)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 3 (`6ef81be`) | Wave 4 (`6297450`) | Wave 5 (Now) | Total Reduction |
|---|---:|---:|---:|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `1,942,528 B` | `1,967,104 B` | **`1,990,144 B`** | **`-38.02%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,375,232 B` | `1,399,296 B` | **`1,422,336 B`** | **`-38.99%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `522,240 B` | `523,776 B` | **`527,360 B`** | **`-81.31%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | `11,776 B` | **`11,776 B`** | **`-32.35%`** |
| `bin/axc.exe` (`-O2`, self-hosted) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,480,640 B` | `2,516,992 B` | **`2,543,104 B`** | **`-23.94%`** |
