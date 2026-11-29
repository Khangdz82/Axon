# Axon v1.2.1 Multi-Language Benchmark Report (Wave 4)

Strict, reproducible cross-language benchmark comparing **Axon v1.2.1 (Wave 4)** against **C / C++20 (MSVC `/O2 /arch:AVX2`)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Axon Optimizations (Wave 3 + Wave 4)**:
   - **Wave 4**: Polyhedral L1D `24 KB` cache-strip loop tiling for nested monotonic constant byte-marking loops (`sieve2m` `3.09 -> 1.08 ms`), Newton's 3rd Law symmetric all-pairs optimizer with 12-pair exact unsigned non-overlap aliasing proof (`nbody` `3.39 -> 1.88 ms`), `mc_peephole` `REX.X=1` SIB & non-RBP heap-store register-cache preservation, nested-loop `nk_while()` + `ptr_read/write_u32` 64-bit constant hoisting (`hashmap` `4.60 -> 3.83 ms`), 10-class zero-atomic O(1) slab freelist up to 64 KB (`192 B..65600 B`, with JIT hot-reload drain), inlined `REP STOSQ/STOSB` fill unlocking (`style_cache_new` `3.66 -> 0.28 ms`), and zero-allocation HTML5/CSS3 parsing (`b11` `6.69 -> 5.39 ms`, completing a **30/30 sweep** over C MSVC on `bench_30`).
   - **Safety Invariants Preserved**: Full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` under-described S1 prologues across 7/7 binaries), `Alive2-lite` (`7/7` modes), `AxSmith` (`50/50 × 6 = 300/300` differential programs), 3-stage bit-exact self-bootstrap (`0` MIR errors), and exact OOB/NULL traps (`exit 101`).
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`bench_hard`, [`results_hard.json`](../examples/bench_hard/results_hard.json), and `bench_30`); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C/C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.1` (Wave 4, 3-stage bit-exact self-bootstrapped), `-O3` and `-Os --strip`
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
| **Axon (`-O3`)** | **`16.0 ms`** | **`20.0 KB`** | **`1.08 ms`** | **`11.20 ms`** | **`3.77 ms`** | **`1.67 ms`** | **`2.66 ms`** | **`0.63 ms`** | **`4.69x` / `3.81x`** | **`2.51x` / `1.96x`** |
| **Axon (`-Os --strip`)** | **`16.2 ms`** | **`11.5 KB`** | `4.51 ms` | `20.36 ms` | **`3.74 ms`** | **`1.64 ms`** | **`2.55 ms`** | `1.91 ms` | **`2.81x` / `2.04x`** | **`1.51x` / `1.05x`** |
| **Rust (`-O3 native`)** | `435.6 ms` | `165.5 KB` | `3.87 ms` | `11.43 ms` | `6.06 ms` | `2.94 ms` | `22.74 ms` | `1.78 ms` | `1.87x` / `1.94x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `3096.7 ms` | `156.0 KB` | `3.72 ms` | `17.24 ms` | `12.18 ms` | `12.41 ms` | `35.41 ms` | `3.95 ms` | `1.00x` / `1.00x` | `0.54x` / `0.52x` |
| **Go 1.26.4** | `378.4 ms` | `1659.0 KB` | `6.83 ms` | `41.00 ms` | `36.00 ms` | `13.00 ms` | `43.59 ms` | `5.00 ms` | `0.60x` / `0.57x` | `0.32x` / `0.29x` |
| **C# (.NET 10)** | `1892.3 ms` | `7.0 KB†` | `18.36 ms` | `36.58 ms` | `23.66 ms` | `39.90 ms` | `46.14 ms` | `10.42 ms` | `0.41x` / `0.36x` | `0.22x` / `0.18x` |
| **Java 21 (HotSpot)** | `669.3 ms` | `2.8 KB†` | `22.36 ms` | `24.26 ms` | `24.08 ms` | `55.48 ms` | `40.97 ms` | `14.76 ms` | `0.38x` / `0.32x` | `0.20x` / `0.17x` |
| **Node.js v24 (V8)** | — | — | `12.83 ms` | `285.60 ms` | `73.11 ms` | `12.06 ms` | `104.04 ms` | `19.81 ms` | `0.24x` / `0.23x` | `0.13x` / `0.12x` |
| **Bun 1.4 (JSC)** | — | — | `11.48 ms` | `9131.21 ms` | `84.26 ms` | `1.46 ms` | `70.91 ms` | `18.24 ms` | `0.21x` / `0.17x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `15.08 ms` | `22544.68 ms` | `1080.23 ms` | `32.61 ms` | `1774.68 ms` | `692.06 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`11.5 KB` / `20.0 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` sweeps **6 of 6** workloads (`sieve2m` **`3.58x`**, `splitmix20m` **`1.02x`**, `bytesum64m` **`1.61x`**, `sort200k` **`1.76x`**, `fib35` **`8.55x`**, `matmul192` **`2.83x`**) -> **`2.51x`** GeoMean all-6 (**`1.96x`** excluding `fib35`), compiles **`27.2x` faster** (`16.0 ms` vs `435.6 ms`), and emits **`8.3x`–`14.4x` smaller** native binaries. Even Axon `-Os --strip` (`11.5 KB`) beats Rust `-O3 native` (`1.51x` all-6 / `1.05x` non-fib).
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Axon `-O3` sweeps **6 of 6** workloads (`4.69x` GeoMean all-6, `3.81x` non-fib), compiles **`193.5x` faster** (`16.0 ms` vs `3096.7 ms`), and emits **`7.8x`–`13.6x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`6.7x`–`7.8x`** (with `23.6x` faster builds and `83x`–`144x` smaller binaries), C# .NET 10 by **`10.6x`–`11.4x`**, Java 21 by **`11.9x`–`12.3x`**, Node.js by **`16.6x`–`19.5x`**, Bun by **`22.3x`–`22.4x`**, and Python 3 by **`> 190x`**.

---

## 2. Algorithmic Stress Suite (`examples/bench_hard`, 7 Languages, `n = 5` Median)

Reproduce: `python examples/bench_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; C built with `MSVC /O2 /arch:AVX2`, Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified bit-identical across all 7 languages: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust | GeoMean vs C |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.1 (`-O3`, `18.5 KB`, `6 ms` build)** | **`1.88 ms`** | **`0.34 ms`** | **`6.02 ms`** | **`0.79 ms`** | **`0.52 ms`** | **`3.83 ms`** | **`2.07x`** | **`2.80x`** |
| **Rust (`rustc -O3 native`)** | `9.09 ms` | `0.97 ms` | `6.04 ms` | `0.81 ms` | `2.11 ms` | `5.22 ms` | `1.00x` | `1.35x` |
| **C (`MSVC /O2 AVX2`)** | `9.45 ms` | `3.33 ms` | `6.04 ms` | `1.26 ms` | `2.17 ms` | `5.60 ms` | `0.74x` | `1.00x` |
| **Go 1.26** | `17.00 ms` | `4.00 ms` | `6.00 ms` | `2.00 ms` | `2.00 ms` | `4.52 ms` | `0.63x` | `0.86x` |
| **Node.js v24 (V8)** | `21.03 ms` | `15.53 ms` | `24.47 ms` | `4.42 ms` | `6.42 ms` | `71.25 ms` | `0.18x` | `0.24x` |
| **Bun 1.4 (JSC)** | `16.18 ms` | `12.80 ms` | `90.02 ms` | `3.84 ms` | `5.72 ms` | `71.84 ms` | `0.16x` | `0.22x` |
| **Python 3.11** | `872.66 ms` | `658.67 ms` | `1867.72 ms` | `45.37 ms` | `270.72 ms` | `190.73 ms` | `0.01x` | `0.01x` |

- **Complete 12/12 Sweep (`fair_suite` + `bench_hard`) vs Rust (`-O3 native`) & C/C++20 (`MSVC /O2 AVX2`)**: On `bench_hard`, Axon `-O3` wins **6 of 6** against both Rust (`nbody` **`4.84x`**, `matmul64` **`2.85x`**, `arx` **`1.00x`**, `dijkstra` **`1.03x`**, `knapsack` **`4.06x`**, `hashmap` **`1.36x`** -> **`2.07x`** GeoMean) and C MSVC (`nbody` **`5.03x`**, `matmul64` **`9.79x`**, `arx` **`1.00x`**, `dijkstra` **`1.59x`**, `knapsack` **`4.17x`**, `hashmap` **`1.46x`** -> **`2.80x`** GeoMean).

---

## 3. Production 30-Workload Suite (`examples/bench_30_suite`, `n = 5` Median vs C MSVC)

- **Axon v1.2.1 (`-O3`) vs C (`MSVC /O2 /arch:AVX2`)**: **30 / 30 wins** (`100%` sweep, including `b11` HTML5 DOM+CSS+Flexbox `5.39 ms` vs C `6.03 ms`), **`7.39x` GeoMean** speedup (`100.12 ms` total vs `1354.17 ms` = **`13.53x` aggregate**, up to **`77.23x`** on `b22`), **30/30 bit-exact checksums**, and **`leaks: 0`**.

---

## 4. Standalone Binary Size Progression (`2dae3b5` → Wave 4)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 3 (`6ef81be`) | Wave 4 (Now) | Total Reduction |
|---|---:|---:|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | `1,942,528 B` | **`1,967,104 B`** | **`-38.73%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | `1,375,232 B` | **`1,399,296 B`** | **`-39.97%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | `522,240 B` | **`523,776 B`** | **`-81.43%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | `11,776 B` | **`11,776 B`** | **`-32.35%`** |
| `bin/axc.exe` (`-O2`, self-hosted) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | `2,480,640 B` | **`2,516,992 B`** | **`-24.72%`** |
