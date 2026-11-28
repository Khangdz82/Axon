# Axon Programming Language (`.ax`) — v1.2.1

**Self-hosted multi-OS systems, web, desktop-GUI (`Lumina` / `Photon-Core`), and AI/data-science programming language — Flow Syntax + `AxIR` Optimizer + Perceus 0-GC + Capability Sandbox (`E0504`) + Semantic `axc lsp` & AI `axc mcp`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI Protect](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml/badge.svg)](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml)
[![Playground](https://img.shields.io/badge/Playground-WASM32_Live-orange.svg)](https://khangdz82.github.io/Axon/)
[![Compiler: Self-Hosted Pure Axon](https://img.shields.io/badge/compiler-100%25%20self--hosted%20Axon-blueviolet.svg)](compiler_ax/)
[![Stdlib: 147+ Modules](https://img.shields.io/badge/stdlib-147%2B%20modules-brightgreen.svg)](docs/STDLIB_ARCHITECTURE.md)
[![Targets: 11 Native Backends](https://img.shields.io/badge/targets-11%20native%20%2B%20WASM%20%2B%20GPU-orange.svg)](#11-zero-dependency-cross-compilation-targets)

**Axon** is a self-hosted, multi-OS native systems, web, desktop-GUI (`Lumina` / `Photon-Core`), and AI/data-science programming language combining **Axon Flow Syntax** with **algebraic `enum`/`match` (`E0410`), LIFO `defer`, `pub`, `AxIR` Mid-Level Optimization (`-O0 | -O2 | -O3 | -Os`), AVX2/FMA3/NEON/WASM-SIMD performance, zero-GC Perceus linear ownership, and fail-closed security (`E0501`–`E0504`, `--shield`, `std::sec_test`)**.

The entire compiler ([`compiler_ax/`](compiler_ax/)) compiles `.ax` source and `.h` C headers directly in memory into standalone executables, shared libraries (`--shared` / `--py-ext`), GPU kernels, and WASI WebAssembly modules across **11 hardware/OS targets** — with **zero** dependency on `LLVM`, `Clang`, `GCC`, `MSVC`, `link.exe`, `lld`, or external SDKs, and **zero build/run temp garbage**.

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

### Quickstart, Toolchain & IDE Integration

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
| `axc doc` / `axc fmt` / `axc lsp` / `axc repl` / `axc mcp` | Markdown docs, formatter, semantic JSON-RPC 2.0 LSP, interactive REPL & AI MCP server |

- **Editor Support:** [`editors/vscode-axon/`](editors/vscode-axon/) (VS Code / Cursor / Antigravity) & [`editors/tree-sitter-axon/`](editors/tree-sitter-axon/).
- **Architecture & Stdlib References:** [`docs/STDLIB_ARCHITECTURE.md`](docs/STDLIB_ARCHITECTURE.md), [`docs/STDLIB_FULL_REFERENCE.md`](docs/STDLIB_FULL_REFERENCE.md), [`LEARN_AXON_EN.md`](LEARN_AXON_EN.md), [`LEARN_AXON_VI.md`](LEARN_AXON_VI.md), [`docs/LEARN_AXON_HUMAN.md`](docs/LEARN_AXON_HUMAN.md), [`AGENTS.md`](AGENTS.md), [`AXON_LLM_SPEC.md`](AXON_LLM_SPEC.md), [`docs/internal/MEMORY.md`](docs/internal/MEMORY.md).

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

## Benchmarks & Key Highlights

- **100% Reproducible Safe-vs-Safe Suite ([`benchmarks/fair_suite/run_fair_benchmarks.py`](benchmarks/fair_suite/run_fair_benchmarks.py)) + 10-Domain Compute/SIMD Benchmarks:** Sub-25ms cold builds, $O(N)$ LSD Radix Sort, AVX2+FMA3/NEON/WASM-SIMD128 vectorizers, `MagicDiv`, `RCE`, `SRoA`, and `CMOVcc`.
- **Desktop UI (`Lumina` / `Photon-Core`):** Single-import (`use std::lumina`) native Direct2D HiDPI HTML5/CSS3/Tailwind/ES6 JS engine + hardened Chromium WebView (`std::webview`).
- **Python Bridge (`--py-ext`):** Compile `.ax` kernels to native shared libraries + `ctypes` Python wrappers in milliseconds.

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
| **GPU (`--emit-gpu`)** | `spirv` / `ptx` | Khronos `SPIR-V 1.6` / NVIDIA `PTX 8.0` | Direct compute kernels without `nvcc` |
## License

MIT License — see [`LICENSE`](LICENSE).
