# Vyn v1.2.4 Multi-Language Benchmark Report

Strict, reproducible cross-language benchmark comparing **Vyn v1.2.4** (3-stage bit-exact self-bootstrapped, default-`-O3` `VynMIR` + E-Graph + Linear-Scan RegAlloc v2 + Wave 7–8 compiler/stdlib pass suite) against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26.4**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3.11**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Vyn, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Vyn Optimizations (`v1.2.4` — Wave 8 58/58 Sweep + Wave 7 PeakCommit/Codegen/Stdlib + Wave 6 `VynMIR`/E-Graph)**:
   - **Wave 8 (`v1.2.4` — 58/58 Sweep Kernel & Runtime Upgrades)**:
     - **15-Class 2 MB O(1) Slab Freelist (`x86_asm.vyn`, `runtime_core.vyn`, `jit/core.vyn`)**: Extends O(1) zero-atomic single-threaded slab caching up to `2 MB` (adaptive cap `64` for `<= 64 KB`, `2` for `128 KB..2 MB`) while preserving `--shield` Zero-on-Free, Safe-Linking, and double-free/UAF traps — eliminating OS alloc/free overhead for `conv2d` im2col scratch buffers (`std/py/torch_nn.vyn`).
     - **Dekker-Safe Physical-Core AI Pool + Smart 2D-Sharded `KC=48` 2x-Unrolled FMA3 GEMM (`runtime_ai_simd.vyn`)**: Physical-core thread sizing (`threads >> 1` when `> 4`) + `4096 PAUSE` spin-wait eliminates SMT/OS convoy spikes -> **`torch.nn.functional.conv2d` drops `7.82 ms -> 1.88 ms`** (beating multi-threaded Intel oneDNN C++ JIT `2.16 ms` at `EXACT` parity, sweeping **16/16 on `py50_bench`**!).
     - **16-Wide 4-Accumulator `f64` AVX2+FMA3 Vectorizer (`loops_opt.vyn`)**: Uses volatile `YMM0..YMM5` with zero callee-save spills -> `math.fsum` `1.02 ms` (`3.8x` faster than CPython C).
     - **Zero-Scan CSS Theme SSC (`std/css.vyn`) + AVX2 `str_find_byte` Quote-Jump HTML Parser (`std/html.vyn`) + 64-bit Short-Span `h_buf_fill_u32` + True-Leaf DDA Raycaster (`std/game2d.vyn`)**: `B11` HTML5 DOM+CSS+Flexbox drops `8.09 ms -> 5.16 ms` (beating C MSVC `6.24 ms`), achieving **`30/30` wins** on `suite_30` at **`20.50x`** aggregate speedup (`70.69 ms` vs `1,449.07 ms`) with `leaks: 0`.
   - **Wave 7 (`v1.2.4`)**:
     - **23× Compiler PeakCommit Cut & Fast Codegen/Sema/Lexer (`compiler/`)**: Exact import-graph pre-sizer + deferred post-parse `sym_cap`, `br_raw3`/`br_cmp_r_i32` MC peephole + NEG/`buf_len` fastpaths, ARM64 peephole compaction, lossless 32-bit `ty_wrap`/`ty_unwrap` wrapper type encoding, shrinking `bin/vync.exe` to `2,322,944 B` (`-30.5%` vs baseline `2dae3b5`) and compiling `suite_30` `1.72x` faster than MSVC (`274.0 ms` vs `472.3 ms`).
     - **Stdlib Rounds 1–4 Extreme Optimization & Hardening (52+ modules)**: `mulhi_u64` crypto, `avx_gemm_f64`, zero-copy parsing, zero-alloc `StyleCache` for Lumina v4 UI auditing, and slab double-free/UAF traps.
   - **Wave 6 (`v1.2.3`)**:
     - Default-`-O3` hardened `VynMIR` + `O(1)` 4096-slot E-Graph + fixed-point multi-level loop liveness linear-scan RegAlloc v2, 16-byte loop-header alignment, 4-cycle Granlund-Montgomery constant signed `div`/`mod`, constrained-before-unconstrained GPR coloring (`prefer_vol_first`), 1-insn memory-operand ALU fusion, `while true` exit-block sinking, non-faulting `PREFETCHT0` gather prefetching, and 8× pure-ALU loop unrolling.
   - **Wave 4–5**: Polyhedral L1D `24 KB` cache-strip loop tiling (`sieve2m`), L1D-packed `4×12` FMA3 `f64` & `4×16` `VPMADDWD` `i64` GEMM microkernels (`matmul192`, `matmul64`), 32B-aligned 4×-unrolled AVX2 DP-Max/Min (`knapsack`), symmetric pairwise N-Body with 12-pair unsigned aliasing proof (`nbody`).
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` under-described S1 prologues across `2,064` `RUNTIME_FUNCTION`s in `bin/vync.exe`), `Alive2-lite`, `VynSmith` (`20/20` programs matched across 6 configs), 3-stage bit-exact self-bootstrap (`SHA256(S2) == SHA256(S3)` = `27F8CA5C...`), `185/185` `fail_compile` gates, `186/186` `pass` checks, and `163/163` WebAssembly 3.0 suites.
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`suite_hard`, [`results_hard.json`](suite_hard/results_hard.json), and `suite_30`, [`results_30.json`](suite_30/results_30.json)); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Vyn**: `vync v1.2.4` (3-stage bit-exact self-bootstrapped, `SHA256=27F8CA5C...`), `-O3` and `-Os --strip`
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
| **Vyn v1.2.4 (`-O3`)** | **`17.5 ms`** | **`22.5 KB`** | **`1.05 ms`** | `11.96 ms` | **`3.88 ms`** | **`1.80 ms`** | **`2.67 ms`** | **`0.20 ms`** | **`6.01x` / `5.04x`** | **`3.06x` / `2.47x`** |
| **Vyn v1.2.4 (`-Os --strip`)** | **`15.6 ms`** | **`12.0 KB`** | `4.82 ms` | `21.09 ms` | **`3.98 ms`** | **`1.56 ms`** | **`2.57 ms`** | `1.92 ms` | **`2.99x` / `2.16x`** | **`1.52x` / `1.06x`** |
| **Rust (`-O3 native`)** | `480.0 ms` | `165.5 KB` | `4.06 ms` | **`11.85 ms`** | `5.92 ms` | `3.08 ms` | `23.94 ms` | `1.82 ms` | `1.97x` / `2.04x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `1,815.6 ms` | `156.0 KB` | `3.83 ms` | `18.25 ms` | `15.90 ms` | `12.78 ms` | `38.86 ms` | `4.00 ms` | `1.00x` / `1.00x` | `0.51x` / `0.49x` |
| **Go 1.26.4** | `361.6 ms` | `1,659.0 KB` | `6.30 ms` | `43.11 ms` | `37.71 ms` | `13.12 ms` | `44.10 ms` | `5.00 ms` | `0.65x` / `0.61x` | `0.33x` / `0.30x` |
| **C# (.NET 10)** | `1,706.9 ms` | `7.0 KB†` | `19.18 ms` | `37.92 ms` | `26.11 ms` | `43.03 ms` | `49.03 ms` | `10.44 ms` | `0.42x` / `0.37x` | `0.21x` / `0.18x` |
| **Java 21 (HotSpot)** | `667.4 ms` | `2.8 KB†` | `21.32 ms` | `25.62 ms` | `25.08 ms` | `60.78 ms` | `38.33 ms` | `16.10 ms` | `0.40x` / `0.34x` | `0.21x` / `0.16x` |
| **Node.js v24 (V8)** | — | — | `13.16 ms` | `316.74 ms` | `77.76 ms` | `12.21 ms` | `109.87 ms` | `21.50 ms` | `0.25x` / `0.23x` | `0.13x` / `0.11x` |
| **Bun 1.4.3 (JSC)** | — | — | `12.09 ms` | `9,477.37 ms` | `90.69 ms` | `1.46 ms` | `74.75 ms` | `19.68 ms` | `0.22x` / `0.18x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `15.83 ms` | `24,108.59 ms` | `1,144.40 ms` | `34.89 ms` | `1,869.23 ms` | `731.02 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Vyn (`12.0 KB` / `22.5 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1,659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Vyn `-O3` wins **5 of 6** and reaches parity (`0.99x`) on `splitmix20m` (`sieve2m` **`3.87x`**, `splitmix20m` `0.99x`, `bytesum64m` **`1.53x`**, `sort200k` **`1.71x`**, `fib35` **`8.97x`**, `matmul192` **`9.10x`**) -> **`3.06x`** GeoMean all-6 (**`2.47x`** excluding `fib35`), compiles **`27.4x` faster** (`17.5 ms` vs `480.0 ms`), and emits **`7.4x`–`13.8x` smaller** native binaries. Even Vyn `-Os --strip` (`12.0 KB`) beats Rust `-O3 native` (`1.52x` all-6, `1.06x` non-fib).
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Vyn `-O3` sweeps **6 of 6** workloads (`6.01x` GeoMean all-6, `5.04x` non-fib), compiles **`103.6x` faster** (`17.5 ms` vs `1,815.6 ms`), and emits **`6.9x`–`13.0x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Vyn `-O3` leads Go by **`8.3x`–`9.2x`** (with `20.6x` faster builds and `74x`–`138x` smaller binaries), C# .NET 10 by **`13.6x`–`14.3x`**, Java 21 by **`14.8x`–`15.0x`**, Node.js by **`21.9x`–`24.0x`**, Bun by **`27.3x`–`28.0x`**, and Python 3 by **`> 250x`**.

---

## 2. Algorithmic Stress Suite (`benchmarks/suite_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python benchmarks/suite_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Vyn v1.2.4 (`-O3`, `19.5 KB`, `6 ms` build)** | **`1.95 ms`** | **`0.27 ms`** | **`6.03 ms`** | **`0.94 ms`** | **`0.49 ms`** | **`3.22 ms`** | **`2.63x`** | **`3.16x`** |
| **Rust (`rustc -O3 native`)** | `10.53 ms` | `1.62 ms` | `6.14 ms` | `0.97 ms` | `2.10 ms` | `7.38 ms` | `1.00x` | `1.20x` |
| **C (`MSVC /O2 AVX2`)** | `9.84 ms` | `3.51 ms` | `6.06 ms` | `1.47 ms` | `2.10 ms` | `7.32 ms` | `0.83x` | `1.00x` |
| **Go 1.26.4** | `17.02 ms` | `7.93 ms` | `6.63 ms` | `2.00 ms` | `3.00 ms` | `10.00 ms` | `0.56x` | `0.67x` |
| **Node.js v24 (V8)** | `21.66 ms` | `17.44 ms` | `25.21 ms` | `4.92 ms` | `6.67 ms` | `83.40 ms` | `0.20x` | `0.24x` |
| **Bun 1.4.3 (JSC)** | `17.58 ms` | `15.45 ms` | `49.24 ms` | `4.09 ms` | `6.99 ms` | `80.36 ms` | `0.19x` | `0.23x` |
| **Python 3.11** | `1,004.34 ms` | `750.35 ms` | `2,047.57 ms` | `50.64 ms` | `271.88 ms` | `214.30 ms` | `0.01x` | `0.01x` |

- **Complete 6/6 Sweep vs Rust `-O3 native` & C (`MSVC /O2 AVX2`)**: On `suite_hard`, Vyn `-O3` beats C on **6 of 6** (`nbody` **`5.05x`**, `matmul64` **`13.00x`**, `arx` **`1.005x`**, `dijkstra` **`1.56x`**, `knapsack` **`4.29x`**, `hashmap` **`2.27x`** -> **`3.16x`** GeoMean) and beats Rust on **6 of 6** (`nbody` **`5.40x`**, `matmul64` **`6.00x`**, `arx` **`1.018x`**, `dijkstra` **`1.03x`**, `knapsack` **`4.29x`**, `hashmap` **`2.29x`** -> **`2.63x`** GeoMean).

---

## 3. Production 30-Workload Suite (`benchmarks/suite_30`, vs C MSVC `/O2 /arch:AVX2`)

- **Vyn v1.2.4 (`-O3`, `856,576 B`) vs C (`MSVC /O2 /arch:AVX2`)**: **`30 / 30` SWEEP** (min **`1.21x`** on security-hardened `B11` HTML5 DOM+CSS+Flexbox `5.16 ms` vs C `6.24 ms`, max **`82.09x`** on `B24` 64-dim L2 vector similarity search `3.88 ms` vs `318.51 ms`), **`9.92x` GeoMean** speedup, **`70.69 ms` total** vs **`1,449.07 ms`** (**`20.50x`** aggregate speedup; Easy `22.71` vs `322.92 ms`, Medium `19.38` vs `270.75 ms`, Extreme `28.60` vs `855.40 ms`), **`1.72x` faster compile** (`274.0 ms` vs `472.3 ms`), **30/30 bit-exact checksums**, and **`leaks: 0`**.
- **Vyn v1.2.4 (`-Os --strip`, `678.0 KB` / `694,272 B`)**: compact standalone binary (`-75.39%` vs baseline `2dae3b5`) with identical checksums and `leaks: 0`.

---

## 4. PY50 Scientific & Python-Ecosystem Parity Suite (`benchmarks/py50_bench`)

- **Vyn v1.2.4 (`-O3`, `182,784 B`, `120.3 ms` compile) vs Python `3.11.0` (`NumPy`, `SciPy`, `scikit-learn`, `PyTorch CPU`, `NetworkX`, `msgpack`, `Jinja2`)**: **`16 / 16` SWEEP** — **`24.27x` GeoMean** | **`26.91x` Median** | **`2,429.4x` Peak** (`Levenshtein`) across 16 workloads; beats **all 10 of 10** compiled C/C++/Cython/oneDNN extensions (`1.1x`–`37.2x`), including **`torch.nn.functional.conv2d`** (`1.88 ms` vs multi-threaded Intel oneDNN C++ JIT `2.16 ms`, `EXACT` parity). Full 16-row table: [`docs/specs/PY50_BENCHMARK_REPORT.md`](../docs/specs/PY50_BENCHMARK_REPORT.md).

---

## 5. Standalone Binary Size Progression (`2dae3b5` → `v1.2.4`)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 4 (`6297450`) | `v1.2.2` (`7cc3903`) | `v1.2.3` | **`v1.2.4`** | Reduction vs Original |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `vync.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `1,967,104 B` | `2,314,240 B` | `2,355,200 B` | **`2,287,616 B`** | **`-28.75%`** |
| `vync_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,399,296 B` | `1,538,048 B` | `1,555,456 B` | **`1,478,656 B`** | **`-36.57%`** |
| `vyn_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `523,776 B` | `598,016 B` | `598,016 B` | **`694,272 B`** | **`-75.39%`** |
| `vyn_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | `11,776 B` | `11,776 B` | **`12,288 B`** | **`-29.41%`** |
| `bin/vync.exe` (release bootstrap) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,516,992 B` | `2,348,032 B` | `2,388,480 B` | **`2,322,944 B`** (`-Os`) | **`-30.52%`** |

> Note: `v1.2.4` adds the full WebAssembly 3.0 backend (`Relaxed SIMD`, `Tail Calls`, `WIT`, self-hosted `vync.wasm`), Lumina v4 UI engine + UI Doctor, lossless `ty_wrap`/`ty_unwrap` type encoding, 15-class 2 MB slab freelist, Dekker physical-core AI pool + 2D-sharded GEMM, 16-wide 4-acc AVX2 `f64` vectorizer, and Round 1–4 stdlib hardening — while **shrinking** `bin/vync.exe` by `65.5 KB` and `vync_jit.dll` by `76.8 KB` compared to `v1.2.3` (`28.8%–75.4%` smaller than baseline `2dae3b5`).
