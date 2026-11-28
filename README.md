# Axon Programming Language (`.ax`) — v1.2.1

**Self-hosted multi-OS systems, GPU/SPIR-V, desktop-GUI (`Lumina` / `Photon-Core`), and AI/data-science programming language — Flow Syntax + `AxIR` Optimizer + Perceus 0-GC + Capability Sandbox (`E0504`) + In-Process W^X JIT + Semantic `axc lsp` & AI `axc mcp`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Release: v1.2.1](https://img.shields.io/badge/Release-v1.2.1-blue.svg)](https://github.com/Khangdz82/Axon/releases/tag/v1.2.1)
[![CI Protect](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml/badge.svg)](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml)
[![Playground](https://img.shields.io/badge/Playground-WASM32_Live-orange.svg)](https://khangdz82.github.io/Axon/)
[![Compiler: Self-Hosted Pure Axon](https://img.shields.io/badge/compiler-100%25%20self--hosted%20Axon-blueviolet.svg)](compiler_ax/)
[![Stdlib: 200+ Modules](https://img.shields.io/badge/stdlib-200%2B%20modules%20(incl.%20PY50)-brightgreen.svg)](docs/STDLIB_ARCHITECTURE.md)
[![Targets: 11 Native Backends](https://img.shields.io/badge/targets-11%20native%20%2B%20WASM%20%2B%20GPU-orange.svg)](#11-zero-dependency-cross-compilation-targets)

**Axon** compiles `.ax` source and `.h` C headers directly in memory into standalone executables, shared libraries (`--shared` / `--py-ext`), GPU compute kernels (`SPIR-V 1.6` / `PTX 8.0`), and WASI WebAssembly modules across **11 hardware/OS targets** — with **zero** dependency on `LLVM`, `Clang`, `GCC`, `MSVC`, `link.exe`, `lld`, or external SDKs, and **zero build/run temp garbage**.

---

## Breakthrough Upgrades in v1.2.1

1. **Polyglot Language & Concurrency/SIMD Engine:** O(1) RIP-relative hardware jump tables for `match` (with OR patterns, `..`/`..=` ranges, arm `if` guards, destructuring), Pythonic list comprehensions `[x * x for x in 1..=5 if x > 2]`, inline lambdas `|x| expr`, 20+ hardware bit/SIMD/SHA-256 intrinsics, and 8 new polyglot stdlib modules (`std::swiss_map`, `std::btree`, `std::goroutine`, `std::rayon`, `std::concurrent`, `std::simd_str`, `std::simd_json`, `std::stream`).
2. **PY50 Pure-Axon Ecosystem (`std/py/*` — 50 Native Libraries):** Drop-in pure-Axon implementations of 50 major Python/C/C++ libraries (SciPy, NetworkX, Jinja2, MsgPack, HNSW, GBDT/XGBoost, PyTorch NN, NLTK, Gymnasium, Pydantic, PyYAML, JSONSchema, RapidFuzz, Pillow, etc.) — **0 Python runtime**, **84/84 checked allocations**, beating **9 of 10 compiled C/C++ extensions**.
3. **Bindless GPU SPIR-V 1.6 / Vulkan 1.3 + `@repr(std430)` + `dual_f32` Autodiff:** Exact CPU-GPU byte-level layout parity (`@repr(std430)`, `@align(N)`, `DevicePtr[T]`, `StorageImage2D`, `Int64Atomics`, `StorageImageExtendedFormats`), forward-mode `dual_f32` CPU/PTX/SPIR-V autodiff, and automated built-in + `spirv-val --target-env vulkan1.3` CI validation.
4. **Native `@com_interface` + Perceus Linear Ownership:** Zero-GC COM vtable dispatch (Win64 & SysV), deterministic `Release()`, subtype-safe casts (`E0503`), non-movable `mut` COM params & aliasing exclusivity (`E0205`), and null-vtable trap guards.
5. **Zero-Copy `<gpu_viewport>` & `@frame_pure`:** Native D3D11/DXGI/D2D 1.1 zero-copy GPU viewports (`PushLayer(NULL)` zero per-frame layer churn), BLAKE2b VRAM frame cache with lock-free atomic CAS `vram_tex_free`, and compile-time `@frame_pure` purity enforcement.
6. **In-Process W^X JIT (`bin/axc_jit.dll`) & Sub-10ms AST Byte-Span Hot-Patching:** Hardened W^X RAM JIT (`3.7 ms` cold, `1.15 ms` scene reload, `0.50 ms` GPU reload, `0.29 ms` 20x slider avg) + atomic AST byte-span patching with ancestor reparse-point guards.
7. **Deep Security Hardening & Deterministic Bootstrap:** Eliminated 7 $O(2^N)$ CWE-407 compiler DoS bugs (`72`-arm `match`: hang -> `75 ms`), CWE-427 System32-only `ffi_open_system`, `safe-anything` **0 findings** across 701 files, `147/147` `fail_compile` gates, `146/146` `tests/pass` gates, and **3-stage deterministic self-hosted bootstrap** (`SHA256(s2) == SHA256(s3)`).

---

## Standout Benchmark Results

### 1. Polyglot Systems & Concurrency Benchmark (Axon `-O3` vs Rust, Go, Java 21, Python 3.11)

Measured on Intel Core i5-10400F (6C/12T), Windows x64, identical checksums across all languages — full methodology & reproduction in [`docs/POLYGLOT_SUPREMACY_REPORT.md`](docs/POLYGLOT_SUPREMACY_REPORT.md):

| Workload (Identical Checksum) | **Axon (`-O3`)** | **Rust 1.100 (`-O3 native`)** | **Go 1.26.4** | **Java 21 (C2 JIT)** | **Python 3.11** | Axon Highlight |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| **16-Way `match` / Jump Table** (`50M` ops) | **`35.12 ms`** | `49.20 ms` | `42.54 ms` | `66.21 ms` | `21,188.83 ms` | **#1 Fastest** (`1.4x` vs Rust, **`603x`** vs Python) |
| **HashMap `5M` Random Probes** (`65,536` keys) | **`106.23 ms`** | `265.98 ms` | `87.19 ms` | `187.96 ms` | `3,208.10 ms` | **`2.5x` vs Rust**, **`1.8x` vs Java**, **`30.2x` vs Python** |
| **Parallel Sort `1,000,000` `i64`s** | **`15.88 ms`** | `57.72 ms` | `79.27 ms` | `12.38 ms` | `258.45 ms` | **`3.6x` vs Rust**, **`5.0x` vs Go**, **`16.3x` vs Python** |
| **HTTP/1.1 + Query + JSON `100K` Reqs** | **`31.65 ms`** | `43.59 ms` | `36.75 ms` | `17.46 ms` | `460.20 ms` | **`1.4x` vs Rust**, **`1.2x` vs Go**, **`14.5x` vs Python** |
| **Lock-Free Channel `2M` Send+Recv** | **`49.29 ms`** | — | `103.14 ms` | — | — | **`2.09x` faster than Go built-in `chan`** |
| **List Comprehension `1M` Filtered** | **`1.73 ms`** | — | — | — | `77.87 ms` | **`45.1x` faster than Python** |
| **SHA-256 `4 MB` FIPS 180-4** | **`15.68 ms`** min | `25.77 ms` | `13.00 ms` | `11.29 ms` | `12.68 ms` (OpenSSL) | **`1.6x` vs pure Rust** |
| **Ordered B+Tree `100K` ins + `500K` qry** | **`161.38 ms`** | `132.40 ms` | — | `170.45 ms` | — | **Faster than Java `TreeMap`** (0-GC) |
| **Cold Compile Time (6-bench binary)** | **`70.2 ms`** | `1,064 ms` | `21,311 ms` | `926 ms` | N/A | **`15.2x` vs Rust**, **`303x` vs Go** |
| **Standalone Native Binary Size** | **`86.5 KB`** | `161.3 KB` | `1,875.5 KB` | JVM + `.class` | Interpreter | **`1.86x` smaller than Rust**, **`21.7x` smaller than Go** |

### 2. PY50 Benchmark (16 Real Workloads: Pure Axon `-O3` vs Python 3.11 + Compiled C/C++/Cython Extensions)

**15.66x Geometric Mean Speedup** | **11.68x Median Speedup** | **476.9x Peak Speedup** — Pure Axon beats **9 of 10** compiled C/C++/Cython baselines (`collections`, `itertools`, `math.fsum`, `msgpack`, `scipy.*`, `sklearn` GBDT). Full report & scripts in [`docs/PY50_BENCHMARK_REPORT.md`](docs/PY50_BENCHMARK_REPORT.md) and [`benchmarks/py50_bench/`](benchmarks/py50_bench/):

| # | Workload | Python 3.11 (ms) | **Axon `-O3` (ms)** | **Speedup** | Parity |
|---|---|---:|---:|---:|---|
| 1 | Levenshtein 34x37 Myers bit-parallel (`50K`) | `17,327.06` | **`36.33`** | **`476.9x`** | EXACT |
| 2 | Jinja2 Template compile+render (`5K`) | `6,916.30` | **`55.03`** | **`125.7x`** | EXACT |
| 3 | NetworkX 500-node Dijkstra + PageRank | `8.58` | **`0.20`** | **`42.9x`** | CLOSE |
| 4 | `scipy.spatial.KDTree` (C++: `5K` build + `2K` 1-NN) | `62.53` | **`1.85`** | **`33.8x`** | EXACT |
| 5 | NLTK Porter Stemmer (`20,000` words) | `196.64` | **`7.57`** | **`26.0x`** | EXACT |
| 6 | HNSW ANN (`1,000x32` build + `200` 5-NN) | `487.48` | **`22.97`** | **`21.2x`** | CLOSE |
| 7 | Gymnasium CartPole-v1 Physics (`100K` steps) | `70.39` | **`3.64`** | **`19.3x`** | EXACT |
| 8 | GBDT / XGBoost (`1,000x8`, 40 trees depth 4) | `146.43` | **`11.78`** | **`12.4x`** | CLOSE |
| 9 | `scipy.special` `j0`+`digamma`+`lambertw` (C/Fortran, `50K`) | `210.48` | **`19.27`** | **`10.9x`** | EXACT |
| 10 | `collections.OrderedDict` LRU (C, `200K` ops) | `109.51` | **`13.31`** | **`8.2x`** | EXACT |
| 11 | `msgpack` packb+unpackb (C, `5K` maps) | `11.18` | **`1.50`** | **`7.5x`** | EXACT |
| 12 | `itertools.permutations(8, 6)` (C, `20,160` tuples) | `5.19` | **`0.81`** | **`6.4x`** | EXACT |
| 13 | `scipy.ndimage.distance_transform_edt` (C, `256x256`) | `2.36` | **`0.63`** | **`3.7x`** | EXACT |
| 14 | `scipy.optimize.linear_sum_assignment` (C++ `120x120`) | `0.43` | **`0.15`** | **`2.8x`** | EXACT |
| 15 | `math.fsum` Shewchuk exact sum (C, `5x50K`) | `2.53` | **`1.07`** | **`2.4x`** | EXACT |
| 16 | `torch.nn.functional.conv2d` (Intel oneDNN C++ JIT) | `2.29` | `3.78` | `0.6x` | EXACT |

---

## 60-Second Taste of Axon Flow & Algebraic Syntax

```axon
use std.{str, prelude}

const MAX_SCORE = 100
enum Priority { Low, Medium, High, Critical }
data Task(title: str, priority: Priority, minutes: int)

/// Algebraic Data Type + Exhaustive `match` + LIFO `defer` + Perceus 0-GC
pub enum Shape {
    Point,
    Circle(r: f64),
    Rect(w: f64, h: f64),
}

// Grouped parameter types + `=>` arrow expression + auto-inferred static return type
fn clamp_min(x, lo, hi: int) => when {
    x < lo => lo
    x > hi => hi
    else   => x
}

// Flat `guard` clauses + zero-cost register error union (`T ! E`) + optional `do ... end` blocks
fn average(total, count: int) -> int ! int do
    guard count > 0 else return err(400)
    return ok(total / count)
end

// Zero-boilerplate top-level script — no `fn main() -> i32` required!
show "=== Axon ==="
times := [45, 30, 25]                  // Owned list literal (Perceus auto-freed, 0-GC!)
var total = 0                          // Explicit mutability (`:=` fixed, `var` mutable)
for i in 0..len(times) => total += times[i]
avg := average(total, len(times)) or 0 // Error fallback without exceptions!
if 0 < avg <= 60 => show `Total={total}m | Avg={avg}m`
```

> All classic Axon syntax (`fn`/`def`, `mut`, `let`, `struct`, `{ ... }`, `f"..."`, `use std::mod`, `i64`/`f64`) remains **100% supported** alongside Axon Flow Syntax and algebraic `enum`/`match`/`defer`/`pub`.

---

## Quickstart, Toolchain & IDE Integration

```powershell
# Windows / Linux / macOS
.\bin\axc.exe run examples/flow_syntax_showcase.ax
.\bin\axc.exe check --json examples/flow_syntax_showcase.ax
.\bin\axc.exe test tests/pass/75_axon_flow_easy_syntax.ax
.\bin\axc.exe build examples/flow_syntax_showcase.ax -O3 --shield -g --emit-map -o app.exe
.\bin\axc.exe build examples/python_bridge/fast_kernel.ax --py-ext -O3
```

| Command | Description |
| :--- | :--- |
| `axc init [name]` / `axc add` / `axc audit` | Capability-sandboxed project scaffolding & supply-chain audit (`E0504`) |
| `axc check <file.ax> [--json]` | Sub-millisecond static verification (types, Perceus 0-GC, `match` exhaustiveness, taint, unsafe, caps) |
| `axc run <file.ax> [-- args...]` | Compile in memory and execute immediately (auto-cleans temp binary) |
| `axc test <file.ax>` | Discover and run all `@test` functions (fails on nonzero return or trap) |
| `axc build <file.ax> [flags] -o <out>` | Build native/WASM/GPU outputs (`-O0\|-O2\|-O3\|-Os`, `--target`, `--shared`, `--py-ext`, `--shield`, `-g`) |
| `axc hot-compile` / `axc doc` / `axc fmt` / `axc lsp` / `axc repl` / `axc mcp` | Byte-span hot-patching, Markdown docs, formatter, semantic JSON-RPC 2.0 LSP, REPL & AI MCP server |

- **Editor Support:** [`editors/vscode-axon/`](editors/vscode-axon/) (VS Code / Cursor / Antigravity) & [`editors/tree-sitter-axon/`](editors/tree-sitter-axon/).
- **Architecture & Reports:** [`docs/STDLIB_ARCHITECTURE.md`](docs/STDLIB_ARCHITECTURE.md), [`docs/POLYGLOT_SUPREMACY_REPORT.md`](docs/POLYGLOT_SUPREMACY_REPORT.md), [`docs/PY50_BENCHMARK_REPORT.md`](docs/PY50_BENCHMARK_REPORT.md), [`docs/PY50_CATALOG.md`](docs/PY50_CATALOG.md).

---

### Capability-Sandboxed Dependencies (`axon.toml`) — Stop Supply-Chain Attacks at Compile Time

```toml
[dependencies]
pure_math  = { path = "packages/pure_math",  caps = [] }      # 100% pure: fs/net/exec/unsafe -> E0504!
trusted_io = { path = "packages/trusted_io", caps = ["fs"] }  # Explicitly granted filesystem only
```

```text
$ axc check examples/capability_sandbox_demo/blocked_supply_chain.ax
[SAFETY ERROR E0504] error[E0504]: Package capability sandbox violation: dependency called restricted OS/FS/Net/unsafe API without grant in `axon.toml`
  --> evil_dep/steal.ax:4:10
```

---

## Install in 1 Command

```bash
curl -fsSL https://raw.githubusercontent.com/Khangdz82/Axon/master/install.sh -o install.sh && sh install.sh
```

```powershell
Invoke-WebRequest -Uri https://raw.githubusercontent.com/Khangdz82/Axon/master/install.ps1 -OutFile install.ps1; .\install.ps1
```

Packaging manifests: [Docker](packaging/Dockerfile), [Homebrew](packaging/homebrew/axon.rb), [Scoop](packaging/scoop/axon.json), [Nix Flakes](flake.nix).

---

## 11 Zero-Dependency Cross-Compilation Targets

| Category | Target (`--target`) | Output Format | Notes |
| :--- | :--- | :--- | :--- |
| **Desktop / Server** | `win-x64` *(default)* | Win64 `PE32+` (`.exe`, `--shared` `.dll`/`.pyd`) | Multi-DLL `.idata`/`.edata`, `.pdata` SEH, strict `W^X`, IOCP |
| **Desktop / Server** | `linux-x64` | Linux x86_64 `ELF64` | Direct `SYSCALL` zero-CRT runtime, `.eh_frame`, `SSE2`/`AVX2`/`AVX-512` |
| **Desktop / Server** | `linux-arm64` | Linux AArch64 `ELF64` | Native ARM64 machine code + 128-bit `NEON` + DCE |
| **Desktop / Server** | `macos-arm64` | Apple Silicon `Mach-O 64` | 16 KB page-aligned `LC_MAIN` + `NEON` + DCE |
| **Desktop / Server** | `macos-x64` | Intel macOS `Mach-O 64` | Direct Darwin BSD `SYSCALL` |
| **Web / Edge** | `wasm32` | W3C WebAssembly (`.wasm`) | `wasi_snapshot_preview1`, `0xFD SIMD128`, 0 external SDK |
| **Bare-Metal** | `unikernel-x64` / `freestanding-x64` / `freestanding-riscv64` | `Multiboot2` / `ELF64` / `RV64GC` | Ring-0 kernel & embedded targets |
| **GPU (`--emit-gpu`)** | `spirv` / `ptx` | Khronos `SPIR-V 1.6` / NVIDIA `PTX 8.0` | Bindless Vulkan 1.3 + `@repr(std430)` + `dual_f32` without `nvcc` |

## License

MIT License — see [`LICENSE`](LICENSE).
