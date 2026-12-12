# Vyn v1.2.5 Multi-Language Benchmark Report

Strict, reproducible cross-language benchmark comparing **Vyn v1.2.5** (3-stage bit-exact self-bootstrapped on both `-Os` and `-O2`, `--verify-ir` verified across `2,902` fns / `586,489` SSA insts with `0` IR errors, default-`-O3` `VynMIR` + E-Graph + Linear-Scan RegAlloc v2 + Wave 7–9 compiler/stdlib pass suite) against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26.4**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3.11**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Vyn, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Vyn Optimizations (`v1.2.5` — Wave 9 Core Soundness & AVX2/Align + Wave 8 58/58 Sweep + Wave 7 PeakCommit/Codegen/Stdlib + Wave 6 `VynMIR`/E-Graph)**:
   - **Wave 9 (`v1.2.5` — Compiler Core Soundness, Exact 32B Alignment & Zero-Copy AVX2 SplitMix)**:
     - **Whole-Compiler `VynMIR` Verification (`mir.vyn`)**: Fixed `mir_arena_near_full` headroom for `st[8] == 0` so `--verify-ir` verifies all `2,902` compiler functions (`76,444` BBs, `586,489` SSA insts) with **`0` IR errors** (enforced in Linux, Windows, macOS, and Release CI).
     - **3-Byte VEX Decoder Fix + Post-Relaxation 16B/32B Loop Alignment (`mc_peephole.vyn`, `mc_relax.vyn`, `reg_scan.vyn`)**: Fixed `0xC4` `mp == 1` `0x71..0x73` vector-shift `imm8` decoding and added 2-phase monotonic relaxation alignment (`br_align16() = 32`, guarded by `ph_flags[flen + 8] == 0xAA` and unrecorded-span hazard `ph_flags & 4`), landing AVX2 loops at exact 32-byte cache-line boundaries with `0` S1 SEH issues and deterministic `-Os` / `-O2` 3-stage builds.
     - **Zero-Copy AVX2 SplitMix Lane Aliasing & 3-VPMULUDQ Scheduling (`loops_simd.vyn`, `loops_opt.vyn`)**: Scheduled all 3 independent `VPMULUDQ` upfront, aliased `mut z := s` directly to `YMM1`/`YMM9` (eliminating `vmovdqu` copies), and unlocked 8× scalar pure-ALU unrolling -> **`splitmix20m` drops `11.96 ms -> 10.83 ms`**, achieving a **complete 6/6 sweep over Rust `-O3 native` (`11.82 ms`) AND C++20 (`17.39 ms`)**!
     - **ARM64 & WASM Logical Shift Fusion (`arm64.vyn`, `wasm.vyn`)**: Lowered `(x >> k) & ushr64(-1, k)` to 1-instruction `LSR` on ARM64 and `i64.shr_u` on WASM32, verified bit-exact by `Alive2-lite`.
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
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--verify-ir` (`2,902` fns / `586,489` SSA insts, `0` IR errors), `--strict-seh` (`0` under-described S1 prologues across `2,066` `RUNTIME_FUNCTION`s in `bin/vync.exe` & `1,380` in `bin/vync_jit.dll`), `Alive2-lite` (6-config bit-exact `hash=-8900639317723735877`), `VynSmith` (`20/20` programs matched across 6 configs), 3-stage bit-exact self-bootstrap on both `-Os` (`SHA256=794C2403...`) and `-O2` (`SHA256=DD7F945F...`), `185/185` `fail_compile` gates, `186/186` `pass` checks, and `163/163` WebAssembly 3.0 suites.
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`suite_hard`, [`results_hard.json`](suite_hard/results_hard.json), and `suite_30`, [`results_30.json`](suite_30/results_30.json)); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Vyn**: `vync v1.2.5` (3-stage bit-exact self-bootstrapped, `SHA256=794C2403...`), `-O3` and `-Os --strip`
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
| **Vyn v1.2.5 (`-O3`)** | **`15.3 ms`** | **`22.0 KB`** | **`1.15 ms`** | **`10.83 ms`** | **`3.81 ms`** | **`1.62 ms`** | **`2.67 ms`** | **`0.20 ms`** | **`5.69x` / `4.80x`** | **`3.05x` / `2.49x`** |
| **Vyn v1.2.5 (`-Os --strip`)** | **`14.0 ms`** | **`11.5 KB`** | `4.71 ms` | `20.32 ms` | **`4.01 ms`** | **`1.67 ms`** | **`2.58 ms`** | `1.88 ms` | **`2.77x` / `2.01x`** | **`1.48x` / `1.04x`** |
| **Rust (`-O3 native`)** | `471.5 ms` | `165.5 KB` | `4.00 ms` | `11.82 ms` | `5.84 ms` | `2.95 ms` | `22.73 ms` | `1.80 ms` | `1.86x` / `1.93x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `1,751.8 ms` | `156.0 KB` | `3.81 ms` | `17.39 ms` | `12.13 ms` | `12.41 ms` | `35.52 ms` | `3.94 ms` | `1.00x` / `1.00x` | `0.54x` / `0.52x` |
| **Go 1.26.4** | `326.1 ms` | `1,659.0 KB` | `6.11 ms` | `40.40 ms` | `35.03 ms` | `13.00 ms` | `42.00 ms` | `5.00 ms` | `0.62x` / `0.59x` | `0.33x` / `0.30x` |
| **C# (.NET 10)** | `1,479.6 ms` | `7.0 KB†` | `17.33 ms` | `35.62 ms` | `23.40 ms` | `38.94 ms` | `45.87 ms` | `10.08 ms` | `0.42x` / `0.37x` | `0.22x` / `0.19x` |
| **Java 21 (HotSpot)** | `598.7 ms` | `2.8 KB†` | `21.05 ms` | `23.78 ms` | `23.42 ms` | `59.85 ms` | `39.47 ms` | `14.26 ms` | `0.39x` / `0.33x` | `0.21x` / `0.17x` |
| **Node.js v24 (V8)** | — | — | `12.32 ms` | `284.15 ms` | `72.04 ms` | `12.04 ms` | `103.80 ms` | `19.88 ms` | `0.25x` / `0.23x` | `0.13x` / `0.12x` |
| **Bun 1.4.3 (JSC)** | — | — | `11.37 ms` | `8,846.98 ms` | `83.67 ms` | `1.42 ms` | `69.82 ms` | `17.96 ms` | `0.21x` / `0.18x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `15.43 ms` | `22,930.73 ms` | `1,072.01 ms` | `31.26 ms` | `1,755.86 ms` | `680.74 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Vyn (`11.5 KB` / `22.0 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1,659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Vyn `-O3` **sweeps 6 of 6** workloads (`sieve2m` **`3.48x`**, `splitmix20m` **`1.09x`**, `bytesum64m` **`1.53x`**, `sort200k` **`1.82x`**, `fib35` **`8.51x`**, `matmul192` **`9.00x`**) -> **`3.05x`** GeoMean all-6 (**`2.49x`** excluding `fib35`), compiles **`30.8x` faster** (`15.3 ms` vs `471.5 ms`), and emits **`7.5x`–`14.4x` smaller** native binaries. Even Vyn `-Os --strip` (`11.5 KB`) beats Rust `-O3 native` (`1.48x` all-6, `1.04x` non-fib).
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Vyn `-O3` **sweeps 6 of 6** workloads (`5.69x` GeoMean all-6, `4.80x` non-fib), compiles **`114.5x` faster** (`15.3 ms` vs `1,751.8 ms`), and emits **`7.1x`–`13.6x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Vyn `-O3` leads Go by **`8.1x`–`9.2x`** (with `21.3x` faster builds and `75x`–`144x` smaller binaries), C# .NET 10 by **`13.0x`–`13.5x`**, Java 21 by **`14.5x`–`14.6x`**, Node.js by **`20.9x`–`22.8x`**, Bun by **`26.7x`–`27.1x`**, and Python 3 by **`> 250x`**.

---

## 2. Algorithmic Stress Suite (`benchmarks/suite_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python benchmarks/suite_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Vyn v1.2.5 (`-O3`, `19.5 KB`, `5 ms` build)** | **`2.04 ms`** | **`0.35 ms`** | `6.11 ms` | **`0.90 ms`** | **`0.53 ms`** | `7.60 ms` | **`2.00x`** | **`2.60x`** |
| **Rust (`rustc -O3 native`)** | `9.30 ms` | `1.07 ms` | `6.05 ms` | `0.91 ms` | `2.15 ms` | `8.47 ms` | `1.00x` | `1.30x` |
| **C (`MSVC /O2 AVX2`)** | `9.76 ms` | `3.55 ms` | **`6.04 ms`** | `1.31 ms` | `2.25 ms` | `7.92 ms` | `0.77x` | `1.00x` |
| **Go 1.26.4** | `16.68 ms` | `4.17 ms` | `6.05 ms` | `1.99 ms` | `1.53 ms` | **`6.51 ms`** | `0.70x` | `0.91x` |
| **Node.js v24 (V8)** | `20.75 ms` | `16.24 ms` | `24.45 ms` | `5.02 ms` | `6.47 ms` | `83.02 ms` | `0.19x` | `0.25x` |
| **Bun 1.4.3 (JSC)** | `16.50 ms` | `13.34 ms` | `48.64 ms` | `3.91 ms` | `5.78 ms` | `80.73 ms` | `0.19x` | `0.25x` |
| **Python 3.11** | `922.69 ms` | `703.20 ms` | `2,138.50 ms` | `45.86 ms` | `252.86 ms` | `212.62 ms` | `0.01x` | `0.01x` |

- **vs Rust `-O3 native` & C (`MSVC /O2 AVX2`)**: On `suite_hard`, Vyn `-O3` beats C on **5 of 6** + `0.99x` tie on `arx` (`nbody` **`4.78x`**, `matmul64` **`10.14x`**, `arx` `0.99x`, `dijkstra` **`1.46x`**, `knapsack` **`4.25x`**, `hashmap` **`1.04x`** -> **`2.60x`** GeoMean) and beats Rust on **5 of 6** + `0.99x` tie on `arx` (`nbody` **`4.56x`**, `matmul64` **`3.06x`**, `arx` `0.99x`, `dijkstra` **`1.01x`**, `knapsack` **`4.06x`**, `hashmap` **`1.11x`** -> **`2.00x`** GeoMean).

---

## 3. Production 30-Workload Suite (`benchmarks/suite_30`, vs C MSVC `/O2 /arch:AVX2`)

- **Vyn v1.2.5 (`-O3`, `856,064 B`) vs C (`MSVC /O2 /arch:AVX2`)**: **`30 / 30` SWEEP** (min **`1.20x`** on security-hardened `B11` HTML5 DOM+CSS+Flexbox `5.10 ms` vs C `6.12 ms`, max **`79.68x`** on `B24` 64-dim L2 vector similarity search `3.66 ms` vs `291.64 ms`), **`9.49x` GeoMean** speedup, **`70.18 ms` total** vs **`1,334.96 ms`** (**`19.02x`** aggregate speedup; Easy `22.45` vs `294.89 ms`, Medium `19.29` vs `256.88 ms`, Extreme `28.44` vs `783.19 ms`), **`2.64x` faster compile** (`249.3 ms` vs `658.6 ms`), **30/30 bit-exact checksums**, and **`leaks: 0`**.
- **Vyn v1.2.5 (`-Os --strip`, `678.0 KB` / `694,272 B`)**: compact standalone binary (`-75.39%` vs baseline `2dae3b5`) with identical checksums and `leaks: 0`.

---

## 4. PY50 Scientific & Python-Ecosystem Parity Suite (`benchmarks/py50_bench`)

- **Vyn v1.2.5 (`-O3`, `182,784 B`, `108.3 ms` compile) vs Python `3.11.0` (`NumPy`, `SciPy`, `scikit-learn`, `PyTorch CPU`, `NetworkX`, `msgpack`, `Jinja2`)**: **`16 / 16` SWEEP** — **`23.94x` GeoMean** | **`24.13x` Median** | **`3,627.2x` Peak** (`Levenshtein`) across 16 workloads; beats **all 10 of 10** compiled C/C++/Cython/oneDNN extensions (`2.4x`–`38.4x`), including **`torch.nn.functional.conv2d`** (`2.23 ms` vs multi-threaded Intel oneDNN C++ JIT `8.16 ms` = **`3.7x`**, `EXACT` parity). Full 16-row table: [`docs/specs/PY50_BENCHMARK_REPORT.md`](../docs/specs/PY50_BENCHMARK_REPORT.md).

---

## 5. Standalone Binary Size Progression (`2dae3b5` → `v1.2.5`)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | `v1.2.2` (`7cc3903`) | `v1.2.3` | `v1.2.4` | **`v1.2.5`** | Reduction vs Original |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `vync.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `2,314,240 B` | `2,355,200 B` | `2,287,616 B` | **`2,289,664 B`** | **`-28.69%`** |
| `vync_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,538,048 B` | `1,555,456 B` | `1,478,656 B` | **`1,481,216 B`** | **`-36.46%`** |
| `vyn_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `598,016 B` | `598,016 B` | `694,272 B` | **`694,272 B`** | **`-75.39%`** |
| `vyn_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | `11,776 B` | `12,288 B` | **`11,776 B`** | **`-32.35%`** |
| `bin/vync.exe` (release bootstrap) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,348,032 B` | `2,388,480 B` | `2,322,944 B` | **`2,325,504 B`** (`-Os`) | **`-30.44%`** |

> Note: `v1.2.5` adds whole-compiler `--verify-ir` (`2,902` fns / `0` errors), exact post-relaxation 16B/32B loop alignment (`br_align16`), 3-byte VEX shift decoding, zero-copy AVX2 SplitMix lane aliasing, and ARM64/WASM logical shift-mask fusion — **shrinking** `vyn_fair.exe` (`-512 B` on both `-O3` and `-Os --strip`) and `vyn_bench_30.exe -O3` (`-512 B`) while keeping `bin/vync.exe` `30.4%` smaller than baseline `2dae3b5`.
