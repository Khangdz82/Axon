# Axon v1.2.4 Multi-Language Benchmark Report

Strict, reproducible cross-language benchmark comparing **Axon v1.2.4** (3-stage bit-exact self-bootstrapped, default-`-O3` `AxMIR` + E-Graph + Linear-Scan RegAlloc v2 + Wave 7 compiler/stdlib pass suite) against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26.4**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3.11**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Axon Optimizations (`v1.2.4` — Wave 7 PeakCommit/Codegen/Stdlib + Wave 6 Default-`-O3` MIR/E-Graph Pass Suite)**:
   - **Wave 7 (`v1.2.4`)**:
     - **23× Compiler PeakCommit Cut & Fast Codegen/Sema/Lexer (`compiler/`)**: Exact import-graph pre-sizer + deferred post-parse `sym_cap`, `br_raw3`/`br_cmp_r_i32` MC peephole + NEG/`buf_len` fastpaths, ARM64 peephole compaction, lossless 32-bit `ty_wrap`/`ty_unwrap` wrapper type encoding, shrinking `bin/axc.exe` by `73.7 KB` (`2,388,480 -> 2,314,752 B`) and cutting `suite_30` compile time from `374.6 ms` to `247.9 ms` (`1.68x` faster than MSVC).
     - **Stdlib Rounds 1–4 Extreme Optimization & Hardening (52+ modules)**: `mulhi_u64` crypto, `avx_gemm_f64`, zero-copy parsing, zero-alloc `StyleCache` for Lumina v4 UI auditing, and slab double-free/UAF traps — pushing `suite_hard` `hashmap` down to `2.98 ms` (**6/6 wins** vs both Rust `2.29x` & C `3.09x`) and `py50_bench` up to **`22.83x` GeoMean** (`26.07x` Median).
   - **Wave 6 (`v1.2.3`)**:
     - Default-`-O3` hardened `AxMIR` + `O(1)` 4096-slot E-Graph + fixed-point multi-level loop liveness linear-scan RegAlloc v2, 16-byte loop-header alignment, 4-cycle Granlund-Montgomery constant signed `div`/`mod`, constrained-before-unconstrained GPR coloring (`prefer_vol_first`), 1-insn memory-operand ALU fusion, `while true` exit-block sinking, non-faulting `PREFETCHT0` gather prefetching, and 8× pure-ALU loop unrolling.
   - **Wave 4–5**: Polyhedral L1D `24 KB` cache-strip loop tiling (`sieve2m`), L1D-packed `4×12` FMA3 `f64` & `4×16` `VPMADDWD` `i64` GEMM microkernels (`matmul192`, `matmul64`), 32B-aligned 4×-unrolled AVX2 DP-Max/Min (`knapsack`), symmetric pairwise N-Body with 12-pair unsigned aliasing proof (`nbody`), 10-class zero-atomic O(1) slab freelist up to 64 KB.
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` under-described S1 prologues across `2,062` `RUNTIME_FUNCTION`s in `bin/axc.exe`), `Alive2-lite` (`hash=-8909866419306925689`), `AxSmith` (`20/20` programs matched across 6 configs), 3-stage bit-exact self-bootstrap (`SHA256(S2) == SHA256(S3)` = `8A00EECC...`), `185/185` `fail_compile` gates, `186/186` `pass` checks, and `163/163` WebAssembly 3.0 suites.
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`suite_hard`, [`results_hard.json`](suite_hard/results_hard.json), and `suite_30`); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.4` (3-stage bit-exact self-bootstrapped), `-O3` and `-Os --strip`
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
| **Axon v1.2.4 (`-O3`)** | **`15.4 ms`** | **`22.5 KB`** | **`1.12 ms`** | **`11.24 ms`** | **`4.33 ms`** | **`1.73 ms`** | **`2.67 ms`** | **`0.22 ms`** | **`5.41x` / `4.52x`** | **`2.92x` / `2.36x`** |
| **Axon v1.2.4 (`-Os --strip`)** | **`15.2 ms`** | **`12.0 KB`** | `4.58 ms` | `20.33 ms` | **`4.79 ms`** | **`1.77 ms`** | **`2.60 ms`** | `1.96 ms` | **`2.65x` / `1.91x`** | **`1.43x`** / `0.99x` |
| **Rust (`-O3 native`)** | `445.1 ms` | `165.5 KB` | `3.86 ms` | `11.74 ms` | `6.20 ms` | `2.99 ms` | `22.74 ms` | `1.79 ms` | `1.85x` / `1.92x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `1,993.7 ms` | `156.0 KB` | `3.78 ms` | `17.27 ms` | `12.28 ms` | `12.41 ms` | `35.44 ms` | `3.92 ms` | `1.00x` / `1.00x` | `0.54x` / `0.52x` |
| **Go 1.26.4** | `332.1 ms` | `1,659.0 KB` | `6.27 ms` | `41.00 ms` | `36.02 ms` | `13.00 ms` | `42.02 ms` | `5.00 ms` | `0.62x` / `0.58x` | `0.33x` / `0.30x` |
| **C# (.NET 10)** | `2,927.3 ms` | `7.0 KB†` | `17.67 ms` | `35.94 ms` | `23.74 ms` | `39.21 ms` | `45.98 ms` | `10.12 ms` | `0.41x` / `0.37x` | `0.22x` / `0.19x` |
| **Java 21 (HotSpot)** | `603.4 ms` | `2.8 KB†` | `22.14 ms` | `23.79 ms` | `23.72 ms` | `62.34 ms` | `36.64 ms` | `14.56 ms` | `0.39x` / `0.32x` | `0.21x` / `0.17x` |
| **Node.js v24 (V8)** | — | — | `12.26 ms` | `288.83 ms` | `72.78 ms` | `12.04 ms` | `103.74 ms` | `20.25 ms` | `0.24x` / `0.23x` | `0.13x` / `0.12x` |
| **Bun 1.4.3 (JSC)** | — | — | `11.58 ms` | `8,997.77 ms` | `84.06 ms` | `1.46 ms` | `70.99 ms` | `18.08 ms` | `0.21x` / `0.18x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `15.99 ms` | `23,748.07 ms` | `1,098.56 ms` | `42.25 ms` | `2,052.97 ms` | `775.00 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`12.0 KB` / `22.5 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1,659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` sweeps **6 of 6** workloads (`sieve2m` **`3.45x`**, `splitmix20m` **`1.04x`**, `bytesum64m` **`1.43x`**, `sort200k` **`1.73x`**, `fib35` **`8.52x`**, `matmul192` **`8.14x`**) -> **`2.92x`** GeoMean all-6 (**`2.36x`** excluding `fib35`), compiles **`28.9x` faster** (`15.4 ms` vs `445.1 ms`), and emits **`7.4x`–`13.8x` smaller** native binaries. Even Axon `-Os --strip` (`12.0 KB`) reaches `0.99x` non-fib parity (`1.43x` all-6) against Rust `-O3 native`.
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Axon `-O3` sweeps **6 of 6** workloads (`5.41x` GeoMean all-6, `4.52x` non-fib), compiles **`129.5x` faster** (`15.4 ms` vs `1,993.7 ms`), and emits **`6.9x`–`13.0x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`7.8x`–`8.8x`** (with `21.6x` faster builds and `74x`–`138x` smaller binaries), C# .NET 10 by **`12.2x`–`13.3x`**, Java 21 by **`13.9x`–`14.1x`**, Node.js by **`19.7x`–`22.5x`**, Bun by **`25.1x`–`26.5x`**, and Python 3 by **`> 225x`**.

---

## 2. Algorithmic Stress Suite (`benchmarks/suite_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python benchmarks/suite_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.4 (`-O3`, `19.5 KB`, `5 ms` build)** | **`1.87 ms`** | **`0.27 ms`** | **`6.02 ms`** | **`0.79 ms`** | **`0.49 ms`** | **`2.98 ms`** | **`2.29x`** | **`3.09x`** |
| **Rust (`rustc -O3 native`)** | `9.12 ms` | `1.05 ms` | `6.03 ms` | `0.81 ms` | `2.08 ms` | `5.26 ms` | `1.00x` | `1.35x` |
| **C (`MSVC /O2 AVX2`)** | `9.41 ms` | `3.42 ms` | `6.04 ms` | `1.27 ms` | `2.15 ms` | `5.80 ms` | `0.74x` | `1.00x` |
| **Go 1.26.4** | `17.00 ms` | `5.00 ms` | `6.00 ms` | `2.00 ms` | `3.00 ms` | `9.00 ms` | `0.51x` | `0.69x` |
| **Node.js v24 (V8)** | `20.14 ms` | `15.58 ms` | `24.38 ms` | `4.66 ms` | `6.57 ms` | `79.99 ms` | `0.17x` | `0.23x` |
| **Bun 1.4.3 (JSC)** | `16.30 ms` | `12.76 ms` | `36.41 ms` | `3.83 ms` | `5.71 ms` | `77.44 ms` | `0.18x` | `0.25x` |
| **Python 3.11** | `919.00 ms` | `641.84 ms` | `1,830.04 ms` | `45.01 ms` | `253.07 ms` | `189.26 ms` | `0.01x` | `0.01x` |

- **Complete 12/12 Sweep vs Rust `-O3 native` & C/C++20 (`MSVC /O2 AVX2`)**: On `suite_hard`, Axon `-O3` beats C on **6 of 6** (`nbody` **`5.03x`**, `matmul64` **`12.67x`**, `arx` **`1.003x`**, `dijkstra` **`1.61x`**, `knapsack` **`4.39x`**, `hashmap` **`1.95x`** -> **`3.09x`** GeoMean) and beats Rust on **6 of 6** (`nbody` **`4.88x`**, `matmul64` **`3.89x`**, `arx` **`1.002x`**, `dijkstra` **`1.03x`**, `knapsack` **`4.24x`**, `hashmap` **`1.77x`** -> **`2.29x`** GeoMean; combined **`12/12` wins** across `fair_suite` + `suite_hard`!).

---

## 3. Production 30-Workload Suite (`benchmarks/suite_30`, vs C MSVC `/O2 /arch:AVX2`)

- **Axon v1.2.4 (`-O3`, `843,776 B`) vs C (`MSVC /O2 /arch:AVX2`)**: **29 / 30 wins** (min `0.77x` on security-hardened `B11` HTML5 DOM+CSS+Flexbox `8.09 ms` vs C `6.23 ms`, max **`75.72x`** on `B24` 64-dim L2 vector similarity search `3.84 ms` vs `290.75 ms`), **`9.18x` GeoMean** speedup, **`73.89 ms` total** vs **`1,343.39 ms`** (**`18.18x`** aggregate speedup; Easy `22.64` vs `298.40 ms`, Medium `22.36` vs `257.52 ms`, Extreme `28.89` vs `787.46 ms`), **`1.68x` faster compile** (`247.9 ms` vs `417.3 ms`), **30/30 bit-exact checksums**, and **`leaks: 0`**.
- **Axon v1.2.4 (`-Os --strip`, `665.5 KB` / `681,472 B`, `229 ms` compile)**: **`88.31 ms`** total (`15.21x` faster aggregate than C MSVC with identical checksums and `leaks: 0`).

---

## 4. PY50 Scientific & Python-Ecosystem Parity Suite (`benchmarks/py50_bench`)

- **Axon v1.2.4 (`-O3`, `180,736 B`, `108.7 ms` compile) vs Python `3.11.0` (`NumPy`, `SciPy`, `scikit-learn`, `PyTorch CPU`, `NetworkX`, `msgpack`, `Jinja2`)**: **`22.83x` GeoMean** | **`26.07x` Median** | **`3,639.4x` Peak** (`Levenshtein`) across 16 workloads; beats **9 of 10** compiled C/C++/Cython extensions (`2.5x`–`1,167.8x`) and runs at **`0.9x`** (`7.82 ms` vs `7.31 ms`, `EXACT` parity) vs multi-threaded Intel oneDNN C++ JIT `torch.nn.functional.conv2d`. Full 16-row table: [`docs/specs/PY50_BENCHMARK_REPORT.md`](../docs/specs/PY50_BENCHMARK_REPORT.md).

---

## 5. Standalone Binary Size Progression (`2dae3b5` → `v1.2.4`)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 4 (`6297450`) | `v1.2.2` (`7cc3903`) | `v1.2.3` | **`v1.2.4`** | Reduction vs Original |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `1,967,104 B` | `2,314,240 B` | `2,355,200 B` | **`2,279,424 B`** | **`-29.01%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,399,296 B` | `1,538,048 B` | `1,555,456 B` | **`1,474,560 B`** | **`-36.74%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `523,776 B` | `598,016 B` | `598,016 B` | **`681,472 B`** | **`-75.84%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | `11,776 B` | `11,776 B` | **`12,288 B`** | **`-29.41%`** |
| `bin/axc.exe` (release bootstrap) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,516,992 B` | `2,348,032 B` | `2,388,480 B` | **`2,314,752 B`** (`-Os`) | **`-30.77%`** |

> Note: `v1.2.4` adds the full WebAssembly 3.0 backend (`Relaxed SIMD`, `Tail Calls`, `WIT`, self-hosted `axc.wasm`), Lumina v4 UI engine + UI Doctor, lossless `ty_wrap`/`ty_unwrap` type encoding, and Round 1–4 stdlib hardening — while **shrinking** `bin/axc.exe` by `73.7 KB` and `axc_jit.dll` by `80.9 KB` compared to `v1.2.3` (`29%–76%` smaller than baseline `2dae3b5`).
