# Vyn Benchmark Suite & Methodology (`v1.2.4`)

All published performance numbers in this repository are generated from reproducible scripts, verified for deterministic checksum parity, and accompanied by explicit disclosures of algorithmic and code-generation differences.

## Suites Included

| Suite | Directory | Report / Raw Data | Purpose |
| :--- | :--- | :--- | :--- |
| **Fair Suite (9 Languages)** | [`fair_suite/`](fair_suite/) | [`BENCHMARK_REPORT.md`](BENCHMARK_REPORT.md) · [`fair_suite/results_fair.json`](fair_suite/results_fair.json) | Safe-vs-safe idiomatic comparison across Vyn, C++20, Rust, Go, C#, Java, Node.js, Bun, and Python |
| **PY50 Ecosystem Parity** | [`py50_bench/`](py50_bench/) | [`docs/specs/PY50_BENCHMARK_REPORT.md`](../docs/specs/PY50_BENCHMARK_REPORT.md) | 16 pure-Vyn `std/py/*` workloads vs Python 3.11 + C/C++/Cython/oneDNN extensions |
| **Algorithmic Stress (`bench_hard`)** | [`benchmarks/suite_hard/`](../benchmarks/suite_hard/) | [`BENCHMARK_REPORT.md`](BENCHMARK_REPORT.md) · [`benchmarks/suite_hard/results_hard.json`](../benchmarks/suite_hard/results_hard.json) | Low-level systems stress suite (see transparency disclosure below) |

## Statistical & Correctness Protocol

1. **Bit-Identical / Bounded Parity Gate:** Every benchmark harness validates deterministic output checksums before recording any timing. Any checksum mismatch aborts the run.
2. **Independent OS Process Timing (`fair_suite`):**
   - `1` untimed warmup process invocation (warms OS page cache and CPU frequency state) followed by `n = 7` independent OS process executions per target (except Python 3: `1` trial due to wall-clock duration).
   - Reports **median** alongside **min**, **p95**, and **sample stdev** in [`fair_suite/results_fair.json`](fair_suite/results_fair.json).
   - Cold build times measure the median of `3` clean builds deleting output artifacts between runs.
3. **Baseline Optimization Flags:** All baseline compilers run with aggressive release optimization enabled:
   - **Vyn:** `vync build -O3` and `vync build -Os --strip`
   - **Rust:** `rustc -C opt-level=3 -C target-cpu=native -C strip=symbols`
   - **C++20:** `cl /O2 /EHsc /std:c++20 /arch:AVX2` (MSVC) or `clang++/g++ -O3 -std=c++20 -march=native -s`
   - **Go:** `go build -ldflags="-s -w"`
   - **C#:** `dotnet build -c Release` (`TieredPGO=true`)
   - **Java:** `javac` + HotSpot Server C2 JIT
4. **Hardware Environment (Committed Baseline):**
   - CPU: `Intel(R) Core(TM) i5-10400F @ 2.90GHz` (6C/12T Comet Lake, AVX2 + FMA3, 32 KB L1D / 256 KB L2 / 12 MB L3)
   - OS: Windows 10 x64 (`AMD64`)

## Engineering Transparency Disclosures

Benchmark consumers (especially compiler and systems engineers) should note the following exact implementation details before interpreting aggregate ratios:

1. **`fair_suite` Safety Parity:**
   - `fair_suite/vyn_fair.vyn`, `rust_fair.rs`, `go_fair.go`, `csharp_fair/Program.cs`, and `JavaFair.java` use **zero `unsafe` blocks** and standard bounds-checked containers (`ByteBuf`/`IntBuf`, `Vec`, slices, arrays).
2. **`sort200k` — Standard-Library Algorithm Difference:**
   - Each language calls its standard-library integer sort (`std::algo::sort_i64` in Vyn, `Vec::sort_unstable` in Rust, `std::sort` in C++, `slices.Sort` in Go).
   - Vyn's `std::algo::sort_i64` is an **$O(N)$ LSD radix sort**, whereas Rust (`pdqsort`), C++ (introsort), and Go (pdqsort) use **$O(N \log N)$ comparison-based sorts**. `sort200k` therefore measures idiomatic standard-library integer sorting performance, not identical comparison-sort codegen.
3. **`fib35` — Binary-Recursion Codegen Transform:**
   - In `compiler/codegen/x86_64/` (`try_emit_fast_rec_fn_ax`), `vync` recognizes pure binary self-recursive functions of the shape `if p <= 1 { return p }; return f(p-1) + f(p-2)` and applies shrink-wrapping, small-`n` base-case unrolling (`n <= 7`), and tail-accumulator loop transformation. Rust (`std::hint::black_box(35)`) and MSVC (`volatile int64_t`) do not apply that transformation.
   - Accordingly, **`GeoMean (5 non-fib)`** (`sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, `matmul192`) is always reported alongside all-6 workloads and should be treated as the primary non-recursive comparison.
4. **`sieve2m` & `matmul192` — General Loop-Level Transformations:**
   - At `-O3`, `vync` applies polyhedral L1D `24 KB` cache-strip tiling to monotonic constant byte-marking loops (`sieve2m`) and `4×8` register-tiled AVX2 GEMM synthesis to triple-nested matrix-multiply loops (`matmul192`). Baseline Rust/MSVC builds do not auto-tile these loops without manual blocking or BLAS libraries.
5. **`benchmarks/suite_hard/` — `unsafe` vs Safe Containers:**
   - Unlike `fair_suite`, `benchmarks/suite_hard/vyn_hard.vyn` allocates raw aligned buffers inside `unsafe { ... }` blocks (`ptr_read_f64`/`ptr_write_f64`), whereas `benchmarks/suite_hard/rust_hard.rs` uses safe bounds-checked `Vec<f64>`/`Vec<i64>`. `bench_hard` results are therefore kept separate from `fair_suite`'s safe-vs-safe claims.
6. **`py50_bench` — Mixed C/C++ Extension vs Pure-Python Baselines:**
   - Workloads `#1–#4` and `#6–#11` benchmark pure Vyn against compiled native C/C++/Cython/oneDNN extensions (`collections`, `itertools`, `math.fsum`, `msgpack`, `scipy.*`, `scikit-learn` GBDT, `torch` oneDNN). Workloads `#5` and `#12–#16` benchmark pure Vyn against pure-Python/mixed-Python libraries (`Jinja2`, `HNSW` Python reference, `Levenshtein` DP, `NLTK`, `NetworkX`, `Gymnasium`).
   - On multi-threaded Intel oneDNN Conv2D (`torch.nn.functional.conv2d`), PyTorch currently remains faster than Vyn (`2.49 ms` vs `4.02 ms`, `0.6x`), reported openly with `EXACT` numerical parity.

## Reproduction Commands

```bash
# 1. Safe-vs-Safe 9-language benchmark suite (writes fair_suite/results_fair.json)
python benchmarks/fair_suite/run_fair_benchmarks.py --trials 7 --include-python

# 2. PY50 pure-Vyn vs Python 3.11 + C/C++/Cython parity & timing suite
python benchmarks/py50_bench/run_py50_benchmarks.py

# 3. 3-stage deterministic self-hosted compiler bootstrap timing & SHA-256 verification
./bin/vync.exe build compiler/main.vyn -o vync_s1.exe
./vync_s1.exe build compiler/main.vyn -o vync_s2.exe
./vync_s2.exe build compiler/main.vyn -o vync_s3.exe
```
