# Axon v1.2.1 Multi-Language Benchmark Report

Strict, reproducible cross-language benchmark comparing **Axon v1.2.1 (`bc2da8c`)** against **C++20 (MSVC)**, **Rust**, **Go**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all 6 checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **Statistical Rigor (`fair_suite`)**: `1` warmup discard + `n = 7` independent OS process invocations per target (reporting **median**, with **min**, **p95**, and **stdev** recorded in [`results_fair.json`](fair_suite/results_fair.json)); cold build latency = median of `3` clean builds.
4. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C++20** and **Rust** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.1` (`bc2da8c`), `-O3` and `-Os --strip`
- **C++20**: `MSVC 19.51.36247 for x64` (`cl /O2 /EHsc /std:c++20 /arch:AVX2`)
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
| **Axon (`-O3`)** | **`15.1 ms`** | **`15.0 KB`** | `5.08 ms` | **`12.09 ms`** | **`4.01 ms`** | **`4.77 ms`** | **`2.67 ms`** | **`2.47 ms`** | **`2.43x` / `1.73x`** | **`1.26x` / `0.86x`** |
| **Axon (`-Os --strip`)** | **`15.2 ms`** | **`10.0 KB`** | **`4.57 ms`** | `20.27 ms` | **`3.98 ms`** | `4.88 ms` | **`2.60 ms`** | `2.49 ms` | **`2.27x` / `1.58x`** | **`1.18x` / `0.79x`** |
| **Rust (`-O3 native`)** | `460.7 ms` | `165.5 KB` | `3.83 ms` | `11.42 ms` | `6.08 ms` | `2.92 ms` | `22.74 ms` | `1.79 ms` | `1.93x` / `2.00x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `2924.1 ms` | `156.0 KB` | `3.86 ms` | `18.23 ms` | `12.64 ms` | `12.52 ms` | `36.22 ms` | `3.99 ms` | `1.00x` / `1.00x` | `0.52x` / `0.50x` |
| **Go 1.26.4** | `334.2 ms` | `1659.0 KB` | `6.31 ms` | `41.38 ms` | `37.00 ms` | `12.97 ms` | `42.51 ms` | `5.00 ms` | `0.63x` / `0.59x` | `0.33x` / `0.29x` |
| **C# (.NET 10)** | `1645.7 ms` | `7.0 KB†` | `17.26 ms` | `35.64 ms` | `23.48 ms` | `39.14 ms` | `45.97 ms` | `10.13 ms` | `0.43x` / `0.38x` | `0.22x` / `0.19x` |
| **Java 21 (HotSpot)** | `585.3 ms` | `2.8 KB†` | `22.87 ms` | `24.02 ms` | `23.55 ms` | `55.91 ms` | `43.05 ms` | `14.25 ms` | `0.39x` / `0.34x` | `0.20x` / `0.17x` |
| **Node.js v24 (V8)** | — | — | `12.79 ms` | `296.86 ms` | `72.26 ms` | `12.05 ms` | `104.07 ms` | `20.73 ms` | `0.25x` / `0.23x` | `0.13x` / `0.12x` |
| **Bun 1.4 (JSC)** | — | — | `13.96 ms` | `10154.24 ms` | `99.15 ms` | `1.46 ms` | `77.38 ms` | `21.28 ms` | `0.19x` / `0.16x` | `0.10x` / `0.08x` |
| **Python 3.11** | — | — | `15.31 ms` | `23221.90 ms` | `1445.00 ms` | `43.28 ms` | `2028.98 ms` | `745.50 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`10.0 KB` / `15.0 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs C++20 (MSVC `/O2 /arch:AVX2`)**: Axon `-O3` wins **5 of 6** workloads (`1.73x` GeoMean non-fib, `2.43x` all-6), compiles **`194x` faster** (`15.1 ms` vs `2,924.1 ms`), and emits **`10.4x`–`15.6x` smaller** native binaries.
- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` beats Rust on `bytesum64m` (`1.52x`) and `fib35` (`8.5x`), matches closely on `splitmix20m` (`12.09 ms` vs `11.42 ms`, `stdev=0.04 ms`), trails Rust on `sieve2m`, `sort200k`, and `matmul192` (`0.86x` GeoMean non-fib, `1.26x` all-6), compiles **`30.5x` faster** (`15.1 ms` vs `460.7 ms`), and emits **`11x`–`16.5x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`2.93x`–`3.86x`** (with `22x` faster builds and `110x`–`166x` smaller binaries), C# .NET 10 by **`4.55x`–`5.65x`**, Java 21 by **`5.09x`–`6.23x`**, Node.js by **`7.5x`–`9.7x`**, Bun by **`10.8x`–`12.8x`**, and Python 3 by **`> 100x`**.

---

## 2. Algorithmic Stress Suite (`examples/bench_hard`)

Reproduce: `python examples/bench_hard/run_hard_benchmarks.py` (all 6 checksums verified: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` |
|---|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.1 (`-O3`, `15.5 KB`, `7 ms` build)** | **`3.33 ms`** | **`0.86 ms`** | **`6.10 ms`** | **`0.81 ms`** | **`0.62 ms`** | `7.61 ms` |
| **Rust (`rustc -O3`)** | `9.29 ms` | `1.62 ms` | `6.18 ms` | `0.82 ms` | `1.94 ms` | `7.04 ms` |
| **Go 1.26** | `18.00 ms` | `4.00 ms` | `6.00 ms` | `2.00 ms` | `2.00 ms` | **`4.00 ms`** |
| **Bun 1.4 (JSC)** | `17.17 ms` | `13.73 ms` | `32.01 ms` | `4.10 ms` | `8.67 ms` | `83.79 ms` |
| **Node.js v24 (V8)** | `24.00 ms` | `15.62 ms` | `25.55 ms` | `4.50 ms` | `6.44 ms` | `80.82 ms` |
| **Python 3.11** | `948.40 ms` | `664.68 ms` | `2028.25 ms` | `51.79 ms` | `269.53 ms` | `202.56 ms` |

---

## 3. Standalone Binary Size Progression (`2dae3b5` → Wave 2 `bc2da8c`)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Total Reduction |
|---|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | **`1,905,664 B`** | **`-40.65%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | **`1,338,368 B`** | **`-42.59%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | **`522,240 B`** | **`-81.49%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | **`10,240 B`** | **`-41.18%`** |
| `bin/axc.exe` (`-O2`, self-hosted) | `3,343,360 B` | `2,970,624 B` | **`2,431,488 B`** | **`-27.27%`** |
