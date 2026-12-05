# Axon v1.2.3 Multi-Language Benchmark Report

Strict, reproducible cross-language benchmark comparing **Axon v1.2.3** (3-stage bit-exact self-bootstrapped, default-`-O3` `AxMIR` + E-Graph + Linear-Scan RegAlloc v2) against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26.4**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3.11**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Axon Optimizations (`v1.2.3` — Wave 6 Default-`-O3` MIR/E-Graph + General x86-64 Pass Suite)**:
   - **Wave 6 (`v1.2.3`)**:
     - **Default-`-O3` Hardened `AxMIR` + `O(1)` E-Graph + Fixed-Point Linear-Scan RegAlloc v2** (`compiler/middle/mir*.ax`, `compiler/codegen/mir_x86_64.ax`, `compiler/codegen/mir_arm64.ax`): Fixed-point multi-level loop liveness (`lchanged`, up to 16 passes), 4096-slot open-addressed E-Graph hash table with dominance-safe `mop_copy` algebraic identity extraction, 16-byte loop-header alignment, and 4-cycle Granlund-Montgomery constant signed `div`/`mod`.
     - **Constrained-Before-Unconstrained GPR Coloring & 1-Insn Memory-Operand ALU Fusion** (`compiler/codegen/x86_64/reg_scan.ax`, `stmt.ax`): Prioritizes volatile `{R11, R10, R8}` for call-free inner-loop temporaries (`prefer_vol_first`) so call-crossing pointers retain callee-saved registers, and fuses `acc += ptr_read_i64(base, idx)` into 1 instruction (`ADD`/`SUB pr, [br + ir*8]`).
     - **General `while true` Exit-Block Sinking, Non-Faulting `PREFETCHT0` Loop Data Prefetching, & 8× Pure-ALU Unrolling** (`compiler/codegen/x86_64/loops_opt.ax`): Sinks break-guarded exit blocks out of hot loop bodies, emits non-faulting `PREFETCHT0 [base + idx(i+16)*8]` for counted index-gather loops, and 8×-unrolls tiny pure-ALU deferred-IV loops (`hashmap` `6.41 -> 3.48 ms` = **`1.44x`** vs Rust / **`1.42x`** vs C; `dijkstra` `0.84 -> 0.79 ms`; `arx` `6.03 ms` tie).
   - **Wave 5**: L1D-packed 4×12 FMA3 `f64` & bit-exact 4×16 `VPMADDWD` `i64` GEMM microkernels (`matmul192`: `0.21 ms` = **`8.57x`** vs Rust / **`19.00x`** vs C++20; `matmul64`: `0.28 ms` = **`3.71x`** vs Rust / **`11.75x`** vs C), 32B-aligned 4×-unrolled AVX2 DP-Max/Min (`knapsack`: `0.51 ms` = **`4.08x`** vs Rust / **`4.20x`** vs C), `p <= 13` blocked sieve, loop auto-inline guard, AVX2 `h_buf_fill_u32` / `avx_softmax_f32` / 8-wide L2 distance, and zero-`inf`-init A* (`B25`: `4.99 ms` = **`74.59x`** vs C).
   - **Wave 4**: Polyhedral L1D `24 KB` cache-strip loop tiling (`sieve2m`: `1.06 ms`), Newton's 3rd Law symmetric pairwise N-Body with 12-pair exact unsigned aliasing proof (`nbody`: `1.92 ms` = **`5.11x`** vs Rust / **`4.86x`** vs C), `mc_peephole` SIB/heap-store cache preservation, nested-loop 64-bit constant hoisting, 10-class zero-atomic O(1) slab freelist up to 64 KB, and 0-alloc HTML5/CSS3 matching.
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` under-described S1 prologues across `1,998` `RUNTIME_FUNCTION`s in `bin/axc.exe`), `Alive2-lite` (`hash=-8909866419306925689`), `AxSmith` (`20/20` programs matched across 6 configs), 3-stage bit-exact self-bootstrap (`SHA256(S2) == SHA256(S3)` = `95083D14...`), `173/173` `fail_compile` gates, `173/173` `pass` checks, and `0` `safe-anything` findings across `836` files.
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`suite_hard`, [`results_hard.json`](suite_hard/results_hard.json), and `suite_30`, [`results_30.json`](suite_30/results_30.json)); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.3` (3-stage bit-exact self-bootstrapped), `-O3` and `-Os --strip`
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
| **Axon (`-O3`)** | **`19.4 ms`** | **`22.5 KB`** | **`1.06 ms`** | **`11.32 ms`** | **`4.48 ms`** | **`1.67 ms`** | **`2.67 ms`** | **`0.21 ms`** | **`5.57x` / `4.67x`** | **`3.19x` / `2.57x`** |
| **Axon (`-Os --strip`)** | **`17.3 ms`** | **`11.5 KB`** | `4.98 ms` | `22.23 ms` | **`3.87 ms`** | **`1.68 ms`** | **`2.55 ms`** | `2.00 ms` | **`2.73x` / `1.96x`** | **`1.56x` / `1.08x`** |
| **Rust (`-O3 native`)** | `750.3 ms` | `165.5 KB` | `4.12 ms` | `11.86 ms` | `7.33 ms` | `3.30 ms` | `24.78 ms` | `1.80 ms` | `1.75x` / `1.81x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `1837.0 ms` | `156.0 KB` | `3.71 ms` | `17.41 ms` | `13.00 ms` | `12.50 ms` | `36.00 ms` | `3.99 ms` | `1.00x` / `1.00x` | `0.57x` / `0.55x` |
| **Go 1.26.4** | `405.6 ms` | `1659.0 KB` | `8.00 ms` | `44.01 ms` | `40.73 ms` | `14.57 ms` | `45.05 ms` | `6.97 ms` | `0.53x` / `0.49x` | `0.30x` / `0.27x` |
| **C# (.NET 10)** | `1673.3 ms` | `7.0 KB†` | `18.20 ms` | `37.20 ms` | `24.82 ms` | `40.09 ms` | `48.66 ms` | `10.59 ms` | `0.40x` / `0.36x` | `0.23x` / `0.20x` |
| **Java 21 (HotSpot)** | `618.9 ms` | `2.8 KB†` | `21.57 ms` | `23.92 ms` | `24.61 ms` | `52.23 ms` | `35.09 ms` | `14.93 ms` | `0.40x` / `0.34x` | `0.23x` / `0.18x` |
| **Node.js v24 (V8)** | — | — | `12.64 ms` | `303.41 ms` | `74.66 ms` | `12.06 ms` | `109.96 ms` | `20.73 ms` | `0.24x` / `0.23x` | `0.14x` / `0.12x` |
| **Bun 1.4 (JSC)** | — | — | `11.81 ms` | `9292.39 ms` | `85.85 ms` | `1.45 ms` | `71.25 ms` | `19.11 ms` | `0.21x` / `0.17x` | `0.12x` / `0.10x` |
| **Python 3.11** | — | — | `19.71 ms` | `24895.71 ms` | `1320.71 ms` | `34.64 ms` | `2034.11 ms` | `721.41 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`11.5 KB` / `22.5 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` sweeps **6 of 6** workloads (`sieve2m` **`3.89x`**, `splitmix20m` **`1.05x`**, `bytesum64m` **`1.64x`**, `sort200k` **`1.98x`**, `fib35` **`9.28x`**, `matmul192` **`8.57x`**) -> **`3.19x`** GeoMean all-6 (**`2.57x`** excluding `fib35`), compiles **`38.7x` faster** (`19.4 ms` vs `750.3 ms`), and emits **`7.4x`–`14.4x` smaller** native binaries. Even Axon `-Os --strip` (`11.5 KB`) beats Rust `-O3 native` on BOTH all-6 (`1.56x`) and non-fib (`1.08x`)!
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Axon `-O3` sweeps **6 of 6** workloads (`5.57x` GeoMean all-6, `4.67x` non-fib), compiles **`94.7x` faster** (`19.4 ms` vs `1837.0 ms`), and emits **`6.9x`–`13.6x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`9.5x`–`10.5x`** (with `20.9x` faster builds and `74x`–`144x` smaller binaries), C# .NET 10 by **`13.0x`–`13.9x`**, Java 21 by **`13.7x`–`13.9x`**, Node.js by **`20.3x`–`23.2x`**, Bun by **`26.5x`–`27.5x`**, and Python 3 by **`> 230x`**.

---

## 2. Algorithmic Stress Suite (`benchmarks/suite_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python benchmarks/suite_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.3 (`-O3`, `21.0 KB`, `7 ms` build)** | **`1.92 ms`** | **`0.28 ms`** | **`6.03 ms`** | **`0.79 ms`** | **`0.51 ms`** | **`3.48 ms`** | **`2.20x`** | **`2.86x`** |
| **Rust (`rustc -O3 native`)** | `9.82 ms` | `1.04 ms` | **`6.03 ms`** | `0.81 ms` | `2.08 ms` | `5.02 ms` | `1.00x` | `1.30x` |
| **C (`MSVC /O2 AVX2`)** | `9.33 ms` | `3.29 ms` | `6.06 ms` | `1.25 ms` | `2.14 ms` | `4.95 ms` | `0.77x` | `1.00x` |
| **Go 1.26** | `17.00 ms` | `4.12 ms` | `6.00 ms` | `2.00 ms` | `2.00 ms` | `6.03 ms` | `0.61x` | `0.79x` |
| **Node.js v24 (V8)** | `21.15 ms` | `16.21 ms` | `24.91 ms` | `4.50 ms` | `7.22 ms` | `77.34 ms` | `0.17x` | `0.22x` |
| **Bun 1.4 (JSC)** | `16.78 ms` | `12.86 ms` | `92.70 ms` | `3.92 ms` | `5.82 ms` | `74.39 ms` | `0.16x` | `0.20x` |
| **Python 3.11** | `909.73 ms` | `756.36 ms` | `2026.09 ms` | `46.14 ms` | `266.57 ms` | `197.55 ms` | `0.01x` | `0.01x` |

- **Complete 12/12 Undefeated Sweep vs Rust `-O3 native` & C/C++20 (`MSVC /O2 AVX2`)**: On `suite_hard`, Axon `-O3` beats C on **6 of 6** (`nbody` **`4.86x`**, `matmul64` **`11.75x`**, `arx` **`1.005x`**, `dijkstra` **`1.58x`**, `knapsack` **`4.20x`**, `hashmap` **`1.42x`** -> **`2.86x`** GeoMean) and goes **undefeated** vs Rust (`nbody` **`5.11x`**, `matmul64` **`3.71x`**, `arx` **`1.00x` tie**, `dijkstra` **`1.03x`**, `knapsack` **`4.08x`**, `hashmap` **`1.44x`** -> **`2.20x`** GeoMean; combined **`12/12` undefeated** across `fair_suite` + `suite_hard`!).

---

## 3. Production 30-Workload Suite (`benchmarks/suite_30`, vs C MSVC `/O2 /arch:AVX2`)

- **Axon v1.2.3 (`-O3`, `755,200 B`) vs C (`MSVC /O2 /arch:AVX2`)**: **30 / 30 wins** (`100%` sweep, min **`1.05x`** on `B11` HTML5 DOM+CSS+Flexbox `5.77 ms` vs C `6.03 ms`, max **`74.59x`** on `B25` A* `4.99 ms` vs `372.21 ms`), **`8.93x` GeoMean** speedup, **`75.49 ms` best / `77.67 ms` median total** vs **`1387.77 ms`** (**`18.38x`** aggregate speedup; Easy `23.82` vs `311.32 ms`, Medium `22.18` vs `262.83 ms`, Extreme `29.49` vs `813.62 ms`), **`1.18x` faster compile** (`374.6 ms` vs `440.5 ms`), **30/30 bit-exact checksums**, and **`leaks: 0`**.
- **Axon v1.2.3 (`-Os --strip`, `584.0 KB` / `598,016 B`, `356 ms` compile)**: **`88.68 ms`** total (also wins 30/30 vs C MSVC with identical checksums and `leaks: 0`).

---

## 4. Standalone Binary Size Progression (`2dae3b5` → `v1.2.3`)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 4 (`6297450`) | `v1.2.2` (`7cc3903`) | `v1.2.3` | Reduction vs Original |
|---|---:|---:|---:|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `1,967,104 B` | `2,314,240 B` | **`2,355,200 B`** | **`-26.65%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,399,296 B` | `1,538,048 B` | **`1,555,456 B`** | **`-33.27%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `523,776 B` | `598,016 B` | **`598,016 B`** | **`-78.80%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | `11,776 B` | **`11,776 B`** | **`-32.35%`** |
| `bin/axc.exe` (release bootstrap) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,516,992 B` | `2,348,032 B` | **`2,388,480 B`** (`-Os`) | **`-28.56%`** |

> Note: `v1.2.3` includes the default-`-O3` `AxMIR` + E-Graph + linear-scan regalloc pipeline, complete dual-OS ARM64 self-hosting runtime (`arm64_rt.ax`) + native Mach-O `LC_CODE_SIGNATURE` signing, Linux zero-libc direct kernel syscall capability sandbox (`openat2`/Landlock), Lumina v3.5 UI/3D/JS engine, and Apex Security/SBOM/attestation subsystems while remaining `27%–79%` smaller than baseline `2dae3b5`.
