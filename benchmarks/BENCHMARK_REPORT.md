# Axon v1.2.2 Multi-Language Benchmark Report

Strict, reproducible cross-language benchmark comparing **Axon v1.2.2** (measured at commit `e2b7158`) against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26.4**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3.11**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Axon Optimizations (`v1.2.2` — Wave 4 + Wave 5 + MIR/E-Graph Merge)**:
   - **Wave 5**:
     - **L1D-Packed 4×12 FMA3 `f64` & Bit-Exact 4×16 `VPMADDWD` `i64` GEMM Microkernels** (`compiler/codegen/x86_64/`): Single-pass runtime range proof (`[-4096, 4095]` -> overflow-free `K_blk=120` `VPMADDWD` 128 MACs/iter + `VPMOVSXDQ` widen; `[-2^31, 2^31-1]` -> `VPMULDQ`; full `i64` fallback) and `24 KB` L1D-packed 2× `k`-unrolled 4×12 `f64` FMA3 (`matmul192`: `0.20 ms` = **`8.60x`** vs Rust / **`19.75x`** vs C++20; `matmul64`: `0.28 ms` = **`3.50x`** vs Rust / **`12.32x`** vs C).
     - **32B-Aligned Port-7 4×-Unrolled AVX2 DP-Max/Min (`lp16`) & `p <= 13` Blocked Sieve** (`compiler/codegen/x86_64/`): Non-indexed `[RAX/RDX - disp8]` stores + 0..3 alignment peel eliminating cache-line splits (`knapsack`: `0.49 ms` = **`4.20x`** vs Rust / **`4.67x`** vs C).
     - **Loop Auto-Inline Guard (`compiler/middle/axir_opt.ax`)**: Prevents `-O3` auto-inlining of loop-containing callees so standalone loops preserve full 10-GPR/5-XMM register promotion and AVX2 vectorizers.
     - **Shared AVX2 `h_buf_fill_u32` (64B/iter `VMOVDQU`), AVX2 FMA3 `avx_softmax_f32`, & 8-Wide AVX2 L2 Squared-Distance Loop Vectorizer** (`compiler/codegen/runtime_ai_simd.ax`, `compiler/codegen/calls.ax`, `compiler/codegen/x86_64/`, `std/ai_engine.ax`): Eliminates `REP STOSD` microcode startup, vectorizes LLM softmax, and saturates single-core L3 bandwidth on L2 vector search.
     - **Pure-Axon Stdlib Fastpaths**: Zero-`inf`-init / power-of-2 / unrolled-4-dir A* (`B25`: `5.08 ms` = **`78.71x`** vs C), single-pass `v2_rot` & direct Horner `g2_cos`, zero-spill DDA fastpath, hoisted `u32` bitmap text rasterizer, compact `ui_spring_step`, and contiguous 16-qword `html_alloc_node`.
   - **Wave 4**: Polyhedral L1D `24 KB` cache-strip loop tiling (`sieve2m`), Newton's 3rd Law symmetric pairwise N-Body with 12-pair exact unsigned aliasing proof (`nbody`: `1.87 ms` = **`4.87x`** vs Rust / **`5.36x`** vs C), `mc_peephole` SIB/heap-store cache preservation, nested-loop 64-bit constant hoisting (`hashmap`), 10-class zero-atomic O(1) slab freelist up to 64 KB, and 0-alloc HTML5/CSS3 matching.
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` under-described S1 prologues across `1,976` `RUNTIME_FUNCTION`s in `bin/axc.exe`), `Alive2-lite` (`7/7` modes), `AxSmith` differential fuzzing, 3-stage bit-exact self-bootstrap (`SHA256(S2) == SHA256(S3)` = `B5DAE631...`), and exact OOB/NULL traps (`exit 101`).
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`suite_hard`, [`results_hard.json`](suite_hard/results_hard.json), and `suite_30`, [`results_30.json`](suite_30/results_30.json)); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.2` (`e2b7158`, 3-stage bit-exact self-bootstrapped), `-O3` and `-Os --strip`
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
| **Axon (`-O3`)** | **`19.2 ms`** | **`22.5 KB`** | **`1.30 ms`** | **`11.55 ms`** | **`4.28 ms`** | **`1.85 ms`** | **`2.67 ms`** | **`0.20 ms`** | **`5.41x` / `4.46x`** | **`2.87x` / `2.27x`** |
| **Axon (`-Os --strip`)** | **`17.5 ms`** | **`11.5 KB`** | `5.53 ms` | `22.91 ms` | **`4.67 ms`** | **`1.78 ms`** | **`2.64 ms`** | `1.94 ms` | **`2.58x` / `1.83x`** | **`1.37x` / `0.93x`** |
| **Rust (`-O3 native`)** | `479.0 ms` | `165.5 KB` | `4.00 ms` | `11.86 ms` | `5.98 ms` | `2.94 ms` | `24.74 ms` | `1.72 ms` | `1.88x` / `1.97x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `1945.8 ms` | `156.0 KB` | `3.71 ms` | `17.95 ms` | `12.82 ms` | `12.51 ms` | `37.67 ms` | `3.95 ms` | `1.00x` / `1.00x` | `0.53x` / `0.51x` |
| **Go 1.26.4** | `369.3 ms` | `1659.0 KB` | `6.00 ms` | `43.49 ms` | `38.52 ms` | `14.13 ms` | `43.13 ms` | `5.60 ms` | `0.60x` / `0.56x` | `0.32x` / `0.28x` |
| **C# (.NET 10)** | `1683.9 ms` | `7.0 KB†` | `18.20 ms` | `38.41 ms` | `24.32 ms` | `42.69 ms` | `49.19 ms` | `10.19 ms` | `0.40x` / `0.36x` | `0.21x` / `0.18x` |
| **Java 21 (HotSpot)** | `618.7 ms` | `2.8 KB†` | `22.60 ms` | `24.53 ms` | `24.37 ms` | `59.91 ms` | `38.17 ms` | `14.98 ms` | `0.39x` / `0.32x` | `0.21x` / `0.16x` |
| **Node.js v24 (V8)** | — | — | `13.23 ms` | `319.12 ms` | `77.09 ms` | `12.15 ms` | `111.07 ms` | `20.38 ms` | `0.24x` / `0.22x` | `0.13x` / `0.11x` |
| **Bun 1.4 (JSC)** | — | — | `11.80 ms` | `9383.88 ms` | `89.42 ms` | `1.45 ms` | `73.78 ms` | `18.10 ms` | `0.21x` / `0.17x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `16.06 ms` | `24739.59 ms` | `1156.15 ms` | `34.90 ms` | `1880.04 ms` | `739.49 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`11.5 KB` / `22.5 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` sweeps **6 of 6** workloads (`sieve2m` **`3.08x`**, `splitmix20m` **`1.03x`**, `bytesum64m` **`1.40x`**, `sort200k` **`1.59x`**, `fib35` **`9.27x`**, `matmul192` **`8.60x`**) -> **`2.87x`** GeoMean all-6 (**`2.27x`** excluding `fib35`), compiles **`24.9x` faster** (`19.2 ms` vs `479.0 ms`), and emits **`7.4x`–`14.4x` smaller** native binaries. Even Axon `-Os --strip` (`11.5 KB`) beats Rust `-O3 native` on all-6 (`1.37x` all-6 / `0.93x` non-fib).
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Axon `-O3` sweeps **6 of 6** workloads (`5.41x` GeoMean all-6, `4.46x` non-fib), compiles **`101.3x` faster** (`19.2 ms` vs `1945.8 ms`), and emits **`6.9x`–`13.6x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`8.0x`–`9.0x`** (with `19.2x` faster builds and `74x`–`144x` smaller binaries), C# .NET 10 by **`12.4x`–`13.5x`**, Java 21 by **`13.9x`**, Node.js by **`20.3x`–`22.5x`**, Bun by **`25.8x`–`26.2x`**, and Python 3 by **`> 220x`**.

---

## 2. Algorithmic Stress Suite (`benchmarks/suite_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python benchmarks/suite_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.2 (`-O3`, `20.5 KB`, `9 ms` build)** | **`1.87 ms`** | **`0.28 ms`** | `6.06 ms` | `0.84 ms` | **`0.49 ms`** | `6.41 ms` | **`1.97x`** | **`2.86x`** |
| **Rust (`rustc -O3 native`)** | `9.10 ms` | `0.98 ms` | **`6.05 ms`** | **`0.81 ms`** | `2.06 ms` | `5.37 ms` | `1.00x` | `1.45x` |
| **C (`MSVC /O2 AVX2`)** | `10.02 ms` | `3.45 ms` | `6.23 ms` | `1.32 ms` | `2.29 ms` | `7.01 ms` | `0.69x` | `1.00x` |
| **Go 1.26** | `16.80 ms` | `4.13 ms` | `6.29 ms` | `1.98 ms` | `3.00 ms` | **`5.33 ms`** | `0.57x` | `0.83x` |
| **Node.js v24 (V8)** | `21.12 ms` | `25.73 ms` | `27.78 ms` | `4.42 ms` | `7.34 ms` | `91.58 ms` | `0.15x` | `0.22x` |
| **Bun 1.4 (JSC)** | `18.08 ms` | `13.70 ms` | `56.56 ms` | `3.98 ms` | `5.84 ms` | `94.33 ms` | `0.16x` | `0.23x` |
| **Python 3.11** | `977.57 ms` | `671.29 ms` | `2030.91 ms` | `49.88 ms` | `272.17 ms` | `202.09 ms` | `0.01x` | `0.01x` |

- **Complete 12/12 Sweep vs C/C++20 (`MSVC /O2 AVX2`)**: On `suite_hard`, Axon `-O3` sweeps **6 of 6** against C MSVC (`nbody` **`5.36x`**, `matmul64` **`12.32x`**, `arx` **`1.03x`**, `dijkstra` **`1.57x`**, `knapsack` **`4.67x`**, `hashmap` **`1.09x`** -> **`2.86x`** GeoMean) and leads Rust (`-O3 native`) by **`1.97x`** GeoMean (`nbody` **`4.87x`**, `matmul64` **`3.50x`**, `knapsack` **`4.20x`**, parity on `arx` `1.00x` & `dijkstra` `0.96x`, `0.84x` on `hashmap`).

---

## 3. Production 30-Workload Suite (`benchmarks/suite_30`, vs C MSVC `/O2 /arch:AVX2`)

- **Axon v1.2.2 (`-O3`) vs C (`MSVC /O2 /arch:AVX2`)**: **30 / 30 wins** (`100%` sweep, min **`1.12x`** on `B11` HTML5 DOM+CSS+Flexbox `5.57 ms` vs C `6.25 ms`, max **`78.71x`** on `B25` A* `5.08 ms` vs `399.82 ms`), **`9.03x` GeoMean** speedup (up from `8.61x`), **`76.35 ms` best / `79.72 ms` median total** vs **`1449.20 ms`** (**`18.98x`** aggregate speedup; Easy `24.02` vs `313.31 ms`, Medium `22.32` vs `279.48 ms`, Extreme `30.01` vs `856.41 ms`), **`1.18x` faster compile** (`401.2 ms` vs `473.0 ms`), **30/30 bit-exact checksums**, and **`leaks: 0`**.
- **Axon v1.2.2 (`-Os --strip`, `584.0 KB` / `598,016 B`)**: **`89.56 ms`** total (also wins 30/30 vs C MSVC with identical checksums and `leaks: 0`).

---

## 4. Standalone Binary Size Progression (`2dae3b5` → `v1.2.2`)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 4 (`6297450`) | Wave 5 | `v1.2.2` (`e2b7158`) | Reduction vs Original |
|---|---:|---:|---:|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `1,967,104 B` | `1,990,144 B` | **`2,314,240 B`** | **`-27.92%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,399,296 B` | `1,422,336 B` | **`1,538,048 B`** | **`-34.02%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `523,776 B` | `527,360 B` | **`598,016 B`** | **`-78.80%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | `11,776 B` | **`11,776 B`** | **`-32.35%`** |
| `bin/axc.exe` (release bootstrap) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,516,992 B` | `2,543,104 B` | **`2,348,032 B`** (`-Os`) | **`-29.77%`** |

> Note: `v1.2.2` incorporates the merged `AxMIR` + E-Graph + linear-scan regalloc pipeline (`compiler/middle/mir*.ax`), Lumina v3 UI/3D/JS engine (`std/lumina.ax`), and hardened security/SBOM/attestation subsystems while remaining `28%–79%` smaller than baseline `2dae3b5`.
