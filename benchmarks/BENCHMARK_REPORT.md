# Axon v1.2.1 Multi-Language Benchmark Report (Wave 3)

Strict, reproducible cross-language benchmark comparing **Axon v1.2.1 (Wave 3)** against **C++20 (MSVC)**, **Rust 1.100 (`-C opt-level=3 -C target-cpu=native`)**, **Go 1.26**, **C# (.NET 10)**, **Java 21 LTS**, **Node.js (V8)**, **Bun (JSC)**, and **Python 3**.

## Methodology & Fairness Rules

1. **Bit-Identical Checksum Parity**: Every language runs the exact same algorithms and must match all checksums bit-for-bit before any timing is accepted.
2. **Safe-vs-Safe Idiomatic Code (`fair_suite`)**: Zero `unsafe` blocks in Axon, Rust, Go, C#, or Java; zero memoization tricks on `fib35` (`std::hint::black_box(35)` in Rust, `volatile int64_t` in C++20).
3. **100% General Pure-Axon Optimizations**: Every Wave 3 optimization (4×8 L1D-pinned register-tiled `VFMADD231PD` / range-proven `VPMULDQ` GEMM synthesis, 128B/iter AVX2 `VPMINUB`/`VPSADBW` byte counting & micro-fused summing, AVX2 periodic-mask strided byte-store + 4× pointer-stepping unroll, YMM constant hoisting + zero-copy in-place AVX2 linear-recurrence reduction, 2×-unrolled AVX2 DP max/min, direct-SIB `ptr_read_u32`/`ptr_write_u32`, and fused cyclic-histogram `u32` adaptive range-shifted radix sort) preserves full `--shield`, Perceus 0-GC (`leaks = 0`), `--strict-seh` (`0` S1), and exact OOB/NULL traps (`exit 101`).
4. **Statistical Rigor**: `1` warmup discard + `n = 7` independent OS process invocations per target (`fair_suite`, recording median/min/p95/stdev in [`results_fair.json`](fair_suite/results_fair.json)) and `1` warmup + `n = 5` median (`bench_hard`, [`results_hard.json`](../examples/bench_hard/results_hard.json)); cold build latency = median of `3` clean builds.
5. **Transparent Aggregation**: Reports Geometric Mean speedup against both **C++20** and **Rust (`-O3 native`)** across **all 6 workloads** AND across the **5 non-recursive workloads** (`excluding fib35`).

### Environment & Toolchains

- **CPU**: `Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, L1D 32 KB / L2 256 KB / L3 12 MB)
- **OS**: `Windows-10-10.0.19044-SP0` (`AMD64`)
- **Axon**: `axc v1.2.1` (Wave 3, 3-stage bit-exact self-bootstrapped), `-O3` and `-Os --strip`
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
| **Axon (`-O3`)** | **`20.0 ms`** | **`19.0 KB`** | **`3.09 ms`** | **`11.43 ms`** | **`4.60 ms`** | **`2.25 ms`** | **`2.67 ms`** | **`0.63 ms`** | **`3.84x` / `2.95x`** | **`2.00x` / `1.47x`** |
| **Axon (`-Os --strip`)** | **`19.6 ms`** | **`11.5 KB`** | `4.78 ms` | `21.17 ms` | `5.59 ms` | `2.41 ms` | **`2.60 ms`** | `2.06 ms` | **`2.54x` / `1.79x`** | **`1.32x` / `0.89x`** |
| **Rust (`-O3 native`)** | `514.5 ms` | `165.5 KB` | `4.20 ms` | `12.14 ms` | `5.99 ms` | `2.94 ms` | `24.20 ms` | `1.79 ms` | `1.93x` / `2.00x` | `1.00x` / `1.00x` |
| **C++20 (`MSVC /O2 AVX2`)** | `3304.7 ms` | `156.0 KB` | `3.86 ms` | `19.26 ms` | `13.37 ms` | `12.92 ms` | `38.56 ms` | `4.00 ms` | `1.00x` / `1.00x` | `0.52x` / `0.50x` |
| **Go 1.26.4** | `375.5 ms` | `1659.0 KB` | `6.97 ms` | `44.03 ms` | `40.06 ms` | `13.97 ms` | `46.00 ms` | `5.00 ms` | `0.61x` / `0.57x` | `0.32x` / `0.28x` |
| **C# (.NET 10)** | `1819.7 ms` | `7.0 KB†` | `17.42 ms` | `36.23 ms` | `27.07 ms` | `40.73 ms` | `46.51 ms` | `10.25 ms` | `0.43x` / `0.37x` | `0.22x` / `0.19x` |
| **Java 21 (HotSpot)** | `793.7 ms` | `2.8 KB†` | `22.39 ms` | `24.75 ms` | `25.73 ms` | `67.40 ms` | `40.30 ms` | `14.60 ms` | `0.39x` / `0.33x` | `0.20x` / `0.16x` |
| **Node.js v24 (V8)** | — | — | `12.75 ms` | `327.08 ms` | `72.09 ms` | `12.14 ms` | `118.27 ms` | `20.67 ms` | `0.25x` / `0.23x` | `0.13x` / `0.12x` |
| **Bun 1.4 (JSC)** | — | — | `11.57 ms` | `9830.83 ms` | `92.60 ms` | `1.48 ms` | `71.06 ms` | `18.26 ms` | `0.21x` / `0.18x` | `0.11x` / `0.09x` |
| **Python 3.11** | — | — | `15.31 ms` | `25430.10 ms` | `1159.38 ms` | `32.12 ms` | `1895.77 ms` | `731.26 ms` | `0.02x` / `0.02x` | `0.01x` / `0.01x` |

- `5*`: Geometric Mean excluding `fib35` (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`).
- `†`: C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB). Axon (`11.5 KB` / `19.0 KB`), Rust (`165.5 KB`), C++20 (`156.0 KB`), and Go (`1659.0 KB`) are standalone native executables.
- **Verified Bit-Identical Checksums**: `sieve2m=148933`, `splitmix20m=4915533668758309965`, `bytesum64m=8556380160`, `sort200k=6002479`, `fib35=9227465`, `matmul192=9223372036854775745`.

### Key Takeaways (`fair_suite`)

- **vs Rust 1.100 (`-O3 target-cpu=native`)**: Axon `-O3` wins **6 of 6** workloads outright (`sieve2m` **`1.36x`**, `splitmix20m` **`1.06x`**, `bytesum64m` **`1.30x`**, `sort200k` **`1.31x`**, `fib35` **`9.06x`**, `matmul192` **`2.84x`**) -> **`2.00x`** GeoMean all-6 (**`1.47x`** excluding `fib35`), compiles **`25.7x` faster** (`20.0 ms` vs `514.5 ms`), and emits **`8.7x`–`14.4x` smaller** native binaries.
- **vs C++20 (`MSVC /O2 /arch:AVX2`)**: Axon `-O3` wins **6 of 6** workloads outright (`3.84x` GeoMean all-6, `2.95x` non-fib), compiles **`165x` faster** (`20.0 ms` vs `3304.7 ms`), and emits **`8.2x`–`13.6x` smaller** binaries.
- **vs Go / C# / Java / Node.js / Bun / Python**: Axon `-O3` leads Go by **`5.2x`–`6.3x`** (with `19x` faster builds and `87x`–`144x` smaller binaries), C# .NET 10 by **`8.0x`–`8.9x`**, Java 21 by **`8.9x`–`9.8x`**, Node.js by **`12.8x`–`15.4x`**, Bun by **`16.4x`–`18.3x`**, and Python 3 by **`> 150x`**.

---

## 2. Algorithmic Stress Suite (`examples/bench_hard`, `n = 5` Median)

Reproduce: `python examples/bench_hard/run_hard_benchmarks.py` (1 warmup + 5 independent trials median; Rust built with `-C opt-level=3 -C target-cpu=native`; all 6 checksums verified: `[9920, 2273, 1344114536, 1000006105906, 39726, 60001700000]`).

| Language / Runtime | `nbody` | `matmul64` | `arx` | `dijkstra` | `knapsack` | `hashmap` | GeoMean vs Rust |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Axon v1.2.1 (`-O3`, `17.5 KB`, `11 ms` build)** | **`3.39 ms`** | **`0.32 ms`** | `6.13 ms` | **`0.79 ms`** | **`0.53 ms`** | **`4.60 ms`** | **`1.88x`** |
| **Rust (`rustc -O3 native`)** | `9.40 ms` | `0.97 ms` | **`6.03 ms`** | `0.82 ms` | `2.11 ms` | `5.89 ms` | `1.00x` |
| **Go 1.26** | `16.98 ms` | `4.30 ms` | `6.28 ms` | `1.56 ms` | `2.06 ms` | `8.00 ms` | `0.60x` |
| **Bun 1.4 (JSC)** | `17.92 ms` | `13.64 ms` | `47.83 ms` | `4.21 ms` | `6.07 ms` | `88.08 ms` | `0.17x` |
| **Node.js v24 (V8)** | `21.82 ms` | `16.72 ms` | `25.12 ms` | `4.82 ms` | `6.53 ms` | `107.89 ms` | `0.16x` |
| **Python 3.11** | `946.65 ms` | `673.06 ms` | `1987.95 ms` | `45.63 ms` | `275.72 ms` | `211.53 ms` | `0.01x` |

- **vs Rust (`-O3 target-cpu=native`) on `bench_hard`**: Axon `-O3` wins **5 of 6** (`nbody` **`2.77x`**, `matmul64` **`3.03x`**, `dijkstra` **`1.04x`**, `knapsack` **`3.98x`**, `hashmap` **`1.28x`**) and matches within `1.6%` on `arx` (a 12-instruction serial ChaCha20 quarter-round pinned at the 1-cycle-per-op hardware latency limit: `24M cycles @ 4.0 GHz ≈ 6.00 ms`), achieving **`1.88x` overall GeoMean speedup**.

---

## 3. Standalone Binary Size Progression (`2dae3b5` → Wave 3)

| Artifact | Original (`2dae3b5`) | Wave 1 (`449682d`) | Wave 2 (`bc2da8c`) | Wave 3 (Now) | Total Reduction |
|---|---:|---:|---:|---:|---:|
| `axc.exe -Os --strip` | `3,210,752 B` | `2,828,800 B` | `1,905,664 B` | **`1,942,528 B`** | **`-39.50%`** |
| `axc_jit.dll -Os --strip` | `2,331,136 B` | `2,035,712 B` | `1,338,368 B` | **`1,375,232 B`** | **`-41.01%`** |
| `axon_bench_30.exe -Os --strip` | `2,821,120 B` | `784,896 B` | `522,240 B` | **`522,240 B`** | **`-81.49%`** |
| `axon_fair.exe -Os --strip` | — | `17,408 B` | `10,240 B` | **`11,776 B`** | **`-32.35%`** |
| `bin/axc.exe` (`-O2`, self-hosted) | `3,343,360 B` | `2,970,624 B` | `2,431,488 B` | **`2,480,640 B`** | **`-25.80%`** |
