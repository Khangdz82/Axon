# Axon Programming Language (`.ax`) — v1.2.4

**Self-hosted multi-OS native systems, WebAssembly 3.0 (`Relaxed SIMD` + `Tail Calls` + `WIT` + `axc.wasm`), Lumina v4 Desktop UI, GPU (`SPIR-V` / `PTX` / `Metal` / `WGSL`), and scientific/AI programming language — direct machine-code emission, Perceus deterministic memory management (0-GC), compile-time capability sandboxing (`E0504`), in-process `W^X` JIT, semantic `axc lsp`, and 18-tool `axc mcp`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Release: v1.2.4](https://img.shields.io/badge/Release-v1.2.4-blue.svg)](https://github.com/Khangdz82/Axon/releases/tag/v1.2.4)
[![CI Protect](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml/badge.svg)](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml)
[![WASM Studio](https://img.shields.io/badge/Demo-WebAssembly_3.0_Studio-orange.svg)](https://khangdz82.github.io/Axon/)
[![Compiler: Self-Hosted Axon](https://img.shields.io/badge/compiler-100%25%20self--hosted%20Axon%20(76%20files)-blueviolet.svg)](compiler/README.md)
[![Stdlib: 230 Modules](https://img.shields.io/badge/stdlib-230%20pure--Axon%20modules-brightgreen.svg)](std/README.md)
[![Targets: 14 Backends](https://img.shields.io/badge/targets-14%20native%20%2B%20WASM3%20%2B%20GPU-orange.svg)](#cross-compilation-targets)

**Axon** compiles `.ax` source files and `.h` C headers directly in memory into standalone executables, shared libraries (`--shared` / `--py-ext`), WebAssembly 3.0 modules (`0xFD` SIMD128 & Relaxed SIMD, `0x12`/`0x13` Tail Calls, `0xFE` Atomics, W3C Component Model `--emit-wit`), and GPU compute kernels (`SPIR-V` / `PTX` / `Metal` / `WGSL`) across **14 direct backends** — with **zero** dependency on LLVM, Clang, GCC, MSVC, `link.exe`, `lld`, Emscripten, Binaryen, or external SDKs.

---

## Core Architecture

- **100% Self-Hosted Compiler ([`compiler/`](compiler/README.md)):** `76` pure-Axon files (`126,128` LOC, every file `<= 4.6k` LOC) organized into **9 layered subsystems** (`frontend`, `sema`, `middle`, `codegen`, `backend`, `linker`, `jit`, `security`, `tooling`) implementing lexer, Pratt/recursive-descent parser, `@cImport`, `comptime`, Perceus 0-GC, Micro-SMT refinement prover, affine typestates, algebraic effects, lossless 32-bit wrapper type encoding (`ty_wrap`/`ty_unwrap`), default-`-O3` `AxIR`/`AxMIR` + E-Graph + RegAlloc v2 optimizer, forward/reverse autodiff, PGO/BOLT layout, direct `PE32+` / `ELF64` / `Mach-O 64` (with native `LC_CODE_SIGNATURE`) / `DWARF5` / `PDB` / `WASM 3.0` / `SPIR-V` / `PTX` / `Metal` / `WGSL` emitters, and 3-stage deterministic self-hosting on both Windows x64 and Apple Silicon ARM64.
- **Deterministic Memory Safety & Hardened Security (0-GC):** Compile-time Perceus linear ownership (`E0201`–`E0205`), non-escaping `&T` borrows (`E0101`–`E0102`), enforced `unsafe { ... }` boundaries (`E0503`), static taint flow (`tainted[str]`, `E0502`), `@no_alloc` verification (`E0601`), slab double-free/UAF traps, Linux zero-libc direct kernel syscall `openat2`/`O_NOFOLLOW` + `PR_SET_NO_NEW_PRIVS` + Landlock ABI v1–v3 capability confinement (`std/cap.ax`, `std/sandbox.ax`), Static-PIE ELF64 + Intel CET (`ENDBR64` / `CETCOMPAT`) + ARM64 `BTI`/`PAC` + native Mach-O `LC_CODE_SIGNATURE`, `--shield` Zero-on-Free + Safe-Linking, Lockfile v2, CycloneDX v1.5 SBOM, and Ed25519 SLSA-4 capability attestation (`E0726`–`E0727`).
- **Compile-Time Package Capability Sandbox (`E0504`):** Dependencies declared in `axon.toml` receive zero ambient OS/FS/Net/`unsafe` capabilities unless explicitly granted.
- **Batteries-Included Pure-Axon Standard Library ([`std/`](std/README.md)):** `230` modules (`180` core `std/*.ax` + `50` `std/py/*.ax`, `154,909` LOC) covering TCP/UDP, TLS 1.2/1.3, HTTP/1.1, WebSockets, gRPC/Protobuf, PostgreSQL/MySQL/SQLite/Redis/ACID KV, AEAD/Ed25519/PQC (ML-KEM/ML-DSA)/Argon2id/TOTP/DPAPI, OS sandboxing, AI firewall, linear algebra/ML/DataFrames, **Lumina v4 Desktop UI** (Direct2D 1.1 + DirectWrite, 12 WCAG-AA themes, 66 Lucide SVG icons, pit-of-success agent kit, 7-viewport × 22-detector `lumina_verify` UI Doctor), and 16-arg Win64/SysV C-ABI FFI.
- **WebAssembly 3.0, GPU, Autodiff, COM & W^X JIT:** Direct `--target wasm32` / `wasm32-web` emission (`--wasm-3`, `--wasm-threads`, `--emit-js`, `--emit-wit`) plus self-hosted in-browser `axc.wasm` ([Live Studio](https://khangdz82.github.io/Axon/)), `@repr(std430)` CPU-GPU layout validation + `spirv-val --target-env vulkan1.3` CI gate, forward-mode `dual_f32` autodiff, Perceus-managed `@com_interface`, `@frame_pure` + BLAKE2b frame caching, in-process W^X JIT (`bin/axc_jit.dll`), and byte-span `axc hot-compile`.

---

## Verified Engineering Status (`v1.2.4`)

Every metric below is directly reproducible from this repository (measured live on `v1.2.4`, Intel Core i5-10400F, Windows 10 x64):

| Verification Gate | Command | Verified Result |
| :--- | :--- | :--- |
| **3-Stage Deterministic Bootstrap** | `axc build compiler/main.ax -Os` (Stage 1 -> 2 -> 3) | **PASS** — `SHA256(S2) == SHA256(S3)` (`8A00EECC...`, `2,314,752 B`, `-73.7 KB` vs `v1.2.3`) + Apple Silicon ARM64 3-stage CI |
| **Win64 PE32+ SEH Unwind Audit** | `axc run tools/verify_gate.ax -- --audit-seh=bin/axc.exe --strict-seh` | **PASS** — `2,062` `RUNTIME_FUNCTION`s, `169` unique `UNWIND_INFO`s, `0` under-described prologues (`S1`) |
| **Negative Safety / Reject Suite** | `axc check` across `tests/fail_compile/*.ax` | **`185 / 185`** rejected (`0` unexpected pass) |
| **Positive Static Check Suite** | `axc check` across `tests/pass/*.ax` | **`186 / 186`** passed |
| **Optimization, Fuzz & ABI Gates** | `alive_check.ax`, `axsmith_fuzz.ax`, `gpu_std430_abi_gate.ax`, `com_vtable_perceus_o0_o3.ax` | **PASS** (`Alive2-lite` `hash=-8909866419306925689` + `20/20` AxSmith across 6 configs + `std430`/SPIR-V 1.6 & COM vtable parity at `-O0`/`-O3`) |
| **WebAssembly 3.0 & Studio Gate** | `node tests/wasm/run_all_wasm_tests.mjs` & `docs/wasm-demo/dist/` | **PASS** — **`163 / 163`** WASM suites; `axon_studio.wasm` = **`21,952 B`** (`-O3 --wasm-3`), `axon_threads.wasm` = **`2,668 B`** (`0xFE` Atomics), `axc.wasm` = **`780,795 B`** |

---

## Reproducible Benchmarks

Full protocol, raw JSON statistics (`median`, `min`, `p95`, `stdev`), and **explicit algorithmic/codegen transparency disclosures** are documented in [`benchmarks/README.md`](benchmarks/README.md) and [`benchmarks/BENCHMARK_REPORT.md`](benchmarks/BENCHMARK_REPORT.md).

### 1. Safe-vs-Safe 9-Language Suite (`benchmarks/fair_suite/`, `n = 7` Median)

Zero `unsafe` blocks in Axon, Rust, Go, C#, and Java; bit-identical checksums verified across all 10 targets on Intel Core i5-10400F (Windows 10 x64, live `v1.2.4`).  
Reproduce: `python benchmarks/fair_suite/run_fair_benchmarks.py --trials 7 --include-python`

| Language / Toolchain | Cold Build | Binary Size | `sieve2m` | `splitmix20m` | `bytesum64m` | `sort200k`¹ | `matmul192` | `fib35`² | GeoMean vs Rust (`5*` / all-6) | GeoMean vs C++ (`5*` / all-6) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Axon v1.2.4 (`-O3`)** | **`15.4 ms`** | **`22.5 KB`** | **`1.12 ms`** | **`11.24 ms`** | **`4.33 ms`** | **`1.73 ms`** | **`0.22 ms`** | **`2.67 ms`** | **`2.36x` / `2.92x`** | **`4.52x` / `5.41x`** |
| **Axon v1.2.4 (`-Os --strip`)** | **`15.2 ms`** | **`12.0 KB`** | `4.58 ms` | `20.33 ms` | **`4.79 ms`** | **`1.77 ms`** | `1.96 ms` | **`2.60 ms`** | `0.99x` / **`1.43x`** | **`1.91x` / `2.65x`** |
| **Rust 1.100 (`-O3 native`)** | `445.1 ms` | `165.5 KB` | `3.86 ms` | `11.74 ms` | `6.20 ms` | `2.99 ms` | `1.79 ms` | `22.74 ms` | `1.00x` / `1.00x` | `1.92x` / `1.85x` |
| **C++20 (`MSVC /O2 AVX2`)** | `1,993.7 ms` | `156.0 KB` | `3.78 ms` | `17.27 ms` | `12.28 ms` | `12.41 ms` | `3.92 ms` | `35.44 ms` | `0.52x` / `0.54x` | `1.00x` / `1.00x` |
| **Go 1.26.4** | `332.1 ms` | `1,659.0 KB` | `6.27 ms` | `41.00 ms` | `36.02 ms` | `13.00 ms` | `5.00 ms` | `42.02 ms` | `0.30x` / `0.33x` | `0.58x` / `0.62x` |
| **C# (.NET 10)** | `2,927.3 ms` | `7.0 KB†` | `17.67 ms` | `35.94 ms` | `23.74 ms` | `39.21 ms` | `10.12 ms` | `45.98 ms` | `0.19x` / `0.22x` | `0.37x` / `0.41x` |
| **Java 21 (HotSpot C2)** | `603.4 ms` | `2.8 KB†` | `22.14 ms` | `23.79 ms` | `23.72 ms` | `62.34 ms` | `14.56 ms` | `36.64 ms` | `0.17x` / `0.21x` | `0.32x` / `0.39x` |
| **Node.js v24 (V8)** | — | — | `12.26 ms` | `288.83 ms` | `72.78 ms` | `12.04 ms` | `20.25 ms` | `103.74 ms` | `0.12x` / `0.13x` | `0.23x` / `0.24x` |
| **Bun 1.4.3 (JSC)** | — | — | `11.58 ms` | `8,997.77 ms` | `84.06 ms` | `1.46 ms` | `18.08 ms` | `70.99 ms` | `0.09x` / `0.11x` | `0.18x` / `0.21x` |
| **Python 3.11** *(1 trial)* | — | — | `15.99 ms` | `23,748.07 ms` | `1,098.56 ms` | `42.25 ms` | `775.00 ms` | `2,052.97 ms` | `0.01x` / `0.01x` | `0.02x` / `0.02x` |

**Additional `v1.2.4` Suites ([`benchmarks/BENCHMARK_REPORT.md`](benchmarks/BENCHMARK_REPORT.md)):**
- **Algorithmic Stress (`benchmarks/suite_hard/`, 7 languages, `n = 5` median):** Axon `-O3` (`19.5 KB`, `5 ms` build) sweeps **6/6** vs C (`MSVC /O2 AVX2`, **`3.09x`** GeoMean) and **6/6** vs Rust (`-O3 native`, **`2.29x`** GeoMean: `nbody` `1.87 ms`, `matmul64` `0.27 ms`, `arx` `6.02 ms`, `dijkstra` `0.79 ms`, `knapsack` `0.49 ms`, `hashmap` `2.98 ms` — **12/12 wins combined with `fair_suite`**!).
- **Production 30-Workload Suite (`benchmarks/suite_30/`, vs C `MSVC /O2 AVX2`):** Axon `-O3` (`843,776 B`) wins **29/30** (**`9.18x`** GeoMean, **`73.89 ms`** vs **`1,343.39 ms`** = **`18.18x`** aggregate speedup, **`1.68x`** faster compile at `247.9 ms` vs `417.3 ms`, `30/30` bit-exact checksums, `leaks: 0`; `B11` DOM+CSS+Flexbox is `8.09 ms` vs `6.23 ms` after DOM/CSS security hardening).

**Methodology Notes (Full details in [`benchmarks/README.md`](benchmarks/README.md)):**
- `5*` is the primary **non-recursive** Geometric Mean across `sieve2m`, `splitmix20m`, `bytesum64m`, `sort200k`, and `matmul192`.
- `†` C# `.dll` and Java `.class` require the `.NET` / `JVM` runtime (~70–200 MB); Axon, Rust, C++20, and Go outputs are standalone native executables.
- ¹ `sort200k` compares each language's standard-library integer sort (`std::algo::sort_i64` $O(N)$ LSD radix sort in Axon vs $O(N \log N)$ comparison sorts in Rust/C++/Go).
- ² `fib35` triggers `axc`'s binary-recursion shrink-wrap + small-`n` unrolling (`n <= 7`) + tail-accumulator pass (`try_emit_fast_rec_fn_ax`), which Rust/MSVC do not apply; use `5*` when comparing general non-recursive codegen.
- At `-O3`, `axc` also applies polyhedral `24 KB` L1D cache-strip tiling (`sieve2m`) and L1D-packed `4×12` FMA3 / `4×16` `VPMADDWD` AVX2 GEMM synthesis (`matmul192`).

### 2. PY50 Scientific & Python-Ecosystem Parity Suite (`benchmarks/py50_bench/`)

Live-measured on `v1.2.4` (`180,736 B` standalone `-O3` binary built in `108.7 ms`) against Python `3.11.0` (`NumPy 1.23.5`, `SciPy 1.15.3`, `scikit-learn 1.7.2`, `PyTorch 2.14.1+cpu`, `NetworkX 3.6.1`, `msgpack 1.2.3`, `Jinja2 3.1.6`).  
**Summary:** **`22.83x` Geometric Mean** | **`26.07x` Median Speedup** | **`3,639.4x` Peak Speedup** across 16 workloads; beats **9 of 10** compiled C/C++/Cython extensions (`2.5x`–`1,167.8x`) and runs at `0.9x` vs multi-threaded Intel oneDNN C++ JIT `torch.nn.functional.conv2d` (`7.82 ms` vs `7.31 ms`, `EXACT` parity).  
Full 16-row table & reproduction: [`docs/specs/PY50_BENCHMARK_REPORT.md`](docs/specs/PY50_BENCHMARK_REPORT.md) (`python benchmarks/py50_bench/run_py50_benchmarks.py`).

---

## Language Overview

Axon supports both **Flow Syntax** (`data`, `var`, `when`, `guard`, `=>`, `do ... end`, backtick templates) and **Classic Syntax** (`struct`, `mut`, `let`, `match`, `{ ... }`, `f"..."`, `use std::mod`):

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

// Grouped parameter types + `=>` arrow expression + inferred static return type
fn clamp_min(x, lo, hi: int) => when {
    x < lo => lo
    x > hi => hi
    else   => x
}

// Flat `guard` clauses + zero-cost register error union (`T ! E`)
fn average(total, count: int) -> int ! int do
    guard count > 0 else return err(400)
    return ok(total / count)
end

// Zero-boilerplate top-level execution
show "=== Axon ==="
times := [45, 30, 25]                  // Owned list literal (Perceus auto-freed, 0-GC)
var total = 0                          // Explicit mutability (`:=` immutable, `var` mutable)
for i in 0..len(times) => total += times[i]
avg := average(total, len(times)) or 0 // Explicit error fallback without exceptions
if 0 < avg <= 60 => show `Total={total}m | Avg={avg}m`
```

---

## Capability-Sandboxed Dependencies (`E0504`)

Dependencies declared in `axon.toml` cannot access the filesystem, network, processes, or `unsafe` APIs unless explicitly granted:

```toml
[dependencies]
pure_math  = { path = "packages/pure_math",  caps = [] }      # Pure computation only
trusted_io = { path = "packages/trusted_io", caps = ["fs"] }  # Explicitly granted filesystem access
```

Verbatim compiler output from `./bin/axc.exe check examples/systems/capability_sandbox_demo/blocked_supply_chain.ax`:

```text
[SAFETY ERROR E0504] error[E0504]: Security/purity violation: ungranted package capability (`axon.toml`) or non-deterministic I/O inside `@frame_pure`
  --> evil_dep/steal.ax:4:10
   |
 4 |     b := fs_read_file("axon.toml") or buf_new(0)
   |          ^~~~~~~~~~~~
   |
   = help: Grant explicit capability in `axon.toml` (e.g. `caps = ["fs"]`), or remove wall-clock/RNG/net/unsafe/external-FS calls from `@frame_pure`.
Compilation aborted for `examples/systems/capability_sandbox_demo/blocked_supply_chain.ax`
```

---

## Quickstart & Toolchain CLI

```powershell
# Run examples directly in memory (zero temporary build files left behind)
.\bin\axc.exe run examples/hello.ax
.\bin\axc.exe run examples/basics/flow_syntax_showcase.ax

# Sub-millisecond static verification (types, Perceus 0-GC, taint, unsafe, capabilities)
.\bin\axc.exe check --json examples/basics/flow_syntax_showcase.ax

# Built-in @test runner
.\bin\axc.exe test tests/pass/core_flow_syntax.ax

# Hardened production build (-O3, overflow/integrity --shield, debug info, symbol map)
.\bin\axc.exe build examples/basics/flow_syntax_showcase.ax -O3 --shield -g --emit-map -o app.exe

# Native Python C-extension (.pyd / .so)
.\bin\axc.exe build examples/integrations/python_bridge/fast_kernel.ax --py-ext -O3
```

| Command | Description |
| :--- | :--- |
| `axc init [name]` / `axc add` / `axc remove` / `axc audit` | Capability-sandboxed project scaffolding & supply-chain audit (`E0504`) |
| `axc check <file.ax> [--json]` | Static verification (types, Perceus 0-GC, `match` exhaustiveness, taint, `unsafe`, caps) |
| `axc run <file.ax> [-- args...]` | Compile and execute directly (auto-cleans temp executable) |
| `axc test <file.ax> [-O0\|-O3]` | Discover and execute all `@test` functions |
| `axc build <file.ax> [flags] -o <out>` | Build standalone native, shared, WASM, or GPU outputs (`-O0\|-O2\|-O3\|-Os`, `--target`, `--shield`, `-g`) |
| `axc hot-compile` / `axc fmt` / `axc doc` | AST byte-span hot-patching, formatter, and Markdown API doc generator |
| `axc lsp` / `axc repl` / `axc mcp` | Semantic JSON-RPC 2.0 LSP, interactive REPL, and 18-tool AI MCP server ([`axon_mcp.json`](axon_mcp.json)) |

**Editor Integrations:** [`editors/vscode-axon/`](editors/vscode-axon/) (VS Code / Cursor / Antigravity) · [`editors/tree-sitter-axon/`](editors/tree-sitter-axon/) (Neovim / Zed / Helix).

---

## Cross-Compilation Targets

Verify locally with `axc targets` (**14** built-in direct backends, zero external cross-toolchains):

| Support Tier | Target (`--target`) | Output Format | Notes |
| :--- | :--- | :--- | :--- |
| **Tier 1 (CI-Verified)** | `win-x64` *(default)* | Win64 `PE32+` (`.exe`, `--shared` `.dll`/`.pyd`) | Multi-DLL `.idata`/`.edata`, `.pdata` SEH (`0` S1), `W^X`, IOCP, AVX2/AVX-512 |
| **Tier 1 (CI-Verified)** | `linux-x64` | Linux x86_64 `ELF64` | Direct `SYSCALL` zero-CRT runtime, `.eh_frame`, `W^X`, SSE2/AVX2/AVX-512 |
| **Tier 1 (CI-Verified)** | `macos-arm64` | Apple Silicon `Mach-O 64` | 16 KB page-aligned `LC_MAIN`, native `LC_CODE_SIGNATURE`, ARM64 `NEON`, DCE |
| **Tier 1 (CI-Verified)** | `wasm32` | W3C WebAssembly 3.0 (`.wasm`) | `wasi_snapshot_preview1`, `0xFD` SIMD128/Relaxed SIMD, `0x12`/`0x13` Tail Calls, bulk-memory |
| **Tier 1 (CI-Verified)** | `wasm32-web` | W3C WebAssembly 3.0 + JS/TS/WIT (`--emit-js --emit-wit`) | Zero-WASI browser/edge modules + `--wasm-3` + `--wasm-threads` (`0xFE` Atomics) |
| **Tier 1 (CI-Verified)** | `spirv` | Khronos Binary `SPIR-V 1.3` (`.spv`) | Bindless Vulkan 1.3, `@repr(std430)`, `dual_f32`; validated by `spirv-val` in CI |
| **Tier 2 (Cross-Compiled)** | `linux-arm64` | Linux AArch64 `ELF64` | Native ARM64 machine code + 128-bit `NEON` |
| **Tier 2 (Cross-Compiled)** | `macos-x64` | Intel macOS `Mach-O 64` | Direct Darwin BSD `SYSCALL` |
| **Tier 2 (GPU)** | `ptx` | NVIDIA CUDA `PTX 8.0` (`sm_80`) | Direct PTX emission without `nvcc` |
| **Tier 2 (GPU)** | `metal` | Apple Metal Shading Language 3.1 (`.metal`) | Direct MSL compute shader emission |
| **Tier 2 (GPU)** | `wgsl` | W3C WebGPU Compute Shader (`.wgsl`) | Direct WGSL emission (also available in-browser via `axc.wasm`) |
| **Bare-Metal / Embedded** | `unikernel-x64` | Multiboot2 `ELF` | QEMU `-kernel` / GRUB2, COM1 UART |
| **Bare-Metal / Embedded** | `freestanding-x64` | Zero-OS `ELF64` | Direct `port_in`/`port_out` + MMIO |
| **Bare-Metal / Embedded** | `freestanding-riscv64` | `RV64GC` `ELF64` | Bare-metal & Linux RISC-V 64-bit |

---

## Installation & Packaging

Installers verify SHA-256 checksums against `SHA256SUMS.txt` on release downloads and install all `230` standard library modules (`std/*.ax` and `std/py/*.ax`):

```bash
# Linux / macOS (release download or local checkout)
curl -fsSL https://raw.githubusercontent.com/Khangdz82/Axon/master/install.sh -o install.sh && sh install.sh
```

```powershell
# Windows x64 (release download or local checkout)
Invoke-WebRequest -Uri https://raw.githubusercontent.com/Khangdz82/Axon/master/install.ps1 -OutFile install.ps1; .\install.ps1
```

Additional packaging manifests: [Dockerfile](packaging/Dockerfile) · [Homebrew](packaging/homebrew/axon.rb) · [Scoop](packaging/scoop/axon.json) · [Nix Flakes](flake.nix).

---

## Repository Layout

```text
.
├── compiler/       # Self-hosted compiler in 9 layered subsystems (76 .ax files, 126,128 LOC, <= 4.6k LOC/file)
│   ├── frontend/   # ast, diagnostics, lexer, parser_{expr,stmt}, parser, syntax_v2, polyglot_lower, c_import, comptime
│   ├── sema/       # generics, effects, effect_lower, types, expr_check, perceus, smt, typestate, pass_registry
│   ├── middle/     # axir_opt, mir, mir_egraph, mir_regalloc, autodiff_*, async_sm, multiversion, pgo_bolt
│   ├── codegen/    # x86_asm, runtime_{core,ai_simd}, intrinsics_*, calls, x86_64/* (6 files), arm64*, rv64, mc_*
│   ├── backend/    # gpu_abi_gate, gpu_tile, gpu_metal_wgsl, gpu_spirv*, gpu_ptx, wasm_runtime, wasm, wasm_opt, wasm_selfhost
│   ├── linker/     # pe, unix_bare, debug_info (DWARF5/PDB)
│   ├── jit/        # core, dll_api, hot_swap, merkle_cache
│   ├── security/   # sha256 (shared FIPS 180-4), supply_chain (Lock-v2/SBOM), attest (Ed25519 SLSA-4)
│   └── tooling/    # axpm, pkg_mcp, lsp_doc, span_patch
├── std/            # Pure-Axon standard library (180 core std/*.ax + 50 std/py/*.ax, 154,909 LOC)
├── tests/          # 186 pass/, 185 fail_compile/ (domain-prefixed), wasm/ (163 suites), audit/, fixtures/
├── benchmarks/     # 7 reproducible suites (fair_suite, py50_bench, suite_30, suite_hard, suite_multilang, vs_rust_*)
├── examples/       # Runnable demos grouped by domain (hello.ax, basics/, ui/, systems/, integrations/)
├── docs/           # Architecture map, specifications, guides/, specs/, wasm-demo/, internal/
├── playground/     # Browser WASM playgrounds (index.html, axc_wasm/)
├── editors/        # VS Code extension & Tree-sitter grammar
├── packaging/      # Docker, Homebrew & Scoop manifests
├── tools/          # Pure-Axon regression/SEH gate, Alive2-lite verifier, AxSmith fuzzer, repo hygiene & packager
└── bin/            # Self-hosted bootstrap binaries (win-x64, linux-x64, macos-arm64, axc_jit.dll)
```

## Documentation & Governance

- **Architecture & Documentation Hub:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/README.md`](docs/README.md) · [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md) · [`docs/TRUST_AND_BOOTSTRAP.md`](docs/TRUST_AND_BOOTSTRAP.md) · [`AXON_LLM_SPEC.md`](AXON_LLM_SPEC.md)
- **Subsystem Indexes:** [`compiler/README.md`](compiler/README.md) · [`std/README.md`](std/README.md) · [`examples/README.md`](examples/README.md) · [`tests/README.md`](tests/README.md)
- **Tutorials:** [`docs/guides/LEARN_AXON_EN.md`](docs/guides/LEARN_AXON_EN.md) · [`docs/guides/LEARN_AXON_VI.md`](docs/guides/LEARN_AXON_VI.md)
- **Project Governance:** [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`SECURITY.md`](SECURITY.md) · [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) · [`CHANGELOG.md`](CHANGELOG.md)
- **License:** MIT — see [`LICENSE`](LICENSE).
