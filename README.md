<div align="center">

# Axon (`axc` v2.0.0)

**Native systems speed in Pythonic syntax — `21 ms` zero-LLVM builds, Perceus 0-GC safety, capability-sandboxed packages (`E0504`), and the first AI-agent-native compiler (`axc mcp` + semantic `axc lsp`).**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI Protect](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml/badge.svg)](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml)
[![Playground](https://img.shields.io/badge/Playground-WASM32_Live-orange.svg)](https://khangdz82.github.io/Axon/)
[![Targets](https://img.shields.io/badge/Targets-11_Native_OS%2FGPU%2FWASM-brightgreen.svg)](#11-zero-dependency-cross-compilation-targets)

</div>

---

## Why Developers & AI Agents Switch to Axon

Most languages force an ugly trade-off: **Python** is readable but 100x slow; **Rust/C++** are fast but take seconds-to-minutes to compile and drown you in lifetime annotations & LLVM toolchains; **npm/PyPI/Cargo** packages execute arbitrary code on your machine with ambient filesystem & network access.

**Axon eliminates those trade-offs in one `2.8 MB` self-hosted binary (zero LLVM, Clang, GCC, MSVC, or external linker):**

- **Pythonic Ergonomics + Algebraic Safety (v2.0):** Clean `:=` bindings, exhaustive `enum` (unit + tagged unions) & `match` (`E0410`), guaranteed LIFO `defer`, `pub` visibility, `?` error propagation, zero-cost generics (`Box[T]`, `Pair[A, B]`), and Perceus 0-GC linear ownership with **no lifetime `'a` annotations**.
- **Built-In Compile-Time Security & Capability-Sandboxed Packages (`E0501`–`E0504`):**
  - **First-of-its-kind `axpm` v2 (`E0504`):** Every dependency in `axon.toml` defaults to `caps = []` (pure compute). A compromised dependency attempting to read `~/.ssh`, open a socket, spawn a shell, or enter `unsafe` is **rejected at compile time**.
  - **Taint Barrier (`E0502`) & Enforced `unsafe` (`E0503`):** `tainted[str]` blocks SQLi/CMDi/path-traversal before a single byte executes.
- **`21 ms` Cold Builds & `17 KB` Standalone Binaries (`36x` faster build than Rust, `20x` faster than Go):** Self-hosted compiler ([`compiler_ax/`](compiler_ax/)) verified by deterministic 3-stage bootstrap (`SHA256(Stage 2) == SHA256(Stage 3)`).
- **2-Millisecond Native Python Extensions (`axc build --py-ext`):** Write Python-like `.ax` kernels, compile to a `2 KB` native shared library + Python `ctypes` wrapper in `2 ms`, and `import` directly in Python (`692x` speedup measured live on `fib(32)`).
- **First AI-Agent-Native Compiler + Real Semantic IDE Tooling:** Built-in `axc mcp` (`19` JSON-RPC tools, `<1 ms` JSON diagnostics), real `Content-Length` framed semantic `axc lsp` (live diagnostics, hover, goto-definition, document outline, completion, formatting), stateful `axc repl`, `axc doc`, [`editors/vscode-axon`](editors/vscode-axon/), and [`editors/tree-sitter-axon`](editors/tree-sitter-axon/).
- **Zero-Chromium Native Desktop UI (`Photon-Core`):** Build `< 12 MB` RAM HiDPI desktop apps using HTML5 + CSS3 + Tailwind CSS + `<script>` JS with zero Electron or WebView2 bloat.

---

## 30-Second Taste of Axon v2.0

```axon
/// Algebraic Data Type + Exhaustive `match` + LIFO `defer` + Perceus 0-GC
pub enum Shape {
    Point,
    Circle(r: f64),
    Rect(w: f64, h: f64),
}

pub fn area(s: Shape) -> f64 {
    return match s {
        Shape::Point      => 0.0,
        Shape::Circle(r)  => 3.14159265 * r * r,
        Shape::Rect(w, h) => w * h,
    } // Missing any variant? Rejected at compile time with E0410!
}

pub fn inspect_buffer() -> i64 {
    buf := buf_new(1024)
    defer buf_free(move buf)   // Runs LIFO even on early return (return value evaluated first)
    buf_push_str(buf, "zero-gc")
    return buf_len(buf)
}
```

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
   |
 4 |     b := fs_read_file("axon.toml") or buf_new(0)
   |          ^~~~~~~~~~~~
   = help: Grant explicit capability in `axon.toml` (e.g. `caps = ["fs"]` or `caps = ["net"]`) or remove the privileged call from the package.
```

---

## Install in 1 Command

```bash
# Linux / macOS (downloads release archive and verifies SHA-256 checksum automatically)
curl -fsSL https://raw.githubusercontent.com/Khangdz82/Axon/master/install.sh -o install.sh && sh install.sh
```

```powershell
# Windows x64 PowerShell (downloads release archive and verifies SHA-256 checksum automatically)
Invoke-WebRequest -Uri https://raw.githubusercontent.com/Khangdz82/Axon/master/install.ps1 -OutFile install.ps1; .\install.ps1
```

Local checkout install: `./install.sh` (Linux/macOS) or `.\install.ps1` (Windows). Packaging manifests are also included for [Docker](packaging/Dockerfile), [Homebrew](packaging/homebrew/axon.rb), [Scoop](packaging/scoop/axon.json), and [Nix Flakes](flake.nix).

---

## 100% Reproducible Safe-vs-Safe Benchmarks

Every number below is **100% safe, idiomatic code** (zero `unsafe` blocks in Axon or Rust) with **6/6 bit-identical verified checksums**, reproducible in one command on your own machine:

```bash
python benchmarks/fair_suite/run_fair_benchmarks.py
```

Measured live (median of 3 trials, Windows x64, `rustc 1.100.0 -C opt-level=3 -C target-cpu=native -C strip=symbols`, `go1.26.4 -ldflags="-s -w"`, `Node.js v24.15.0`; source in [`benchmarks/fair_suite/`](benchmarks/fair_suite/)):

| Metric / Workload | Axon (`-O3`, 100% safe) | Rust (`-O3 native`) | Go `1.26` | Node `v24` | Assessment |
| :--- | ---: | ---: | ---: | ---: | :--- |
| **Cold Build Time** | **`21.6 ms`** | `785.8 ms` | `437.6 ms` | — | **`36.4x` faster than Rust, `20.3x` faster than Go** |
| **Standalone Binary Size** | **`17.0 KB`** | `165.5 KB` | `1,659.0 KB` | — | **`9.7x` smaller than Rust, `97.6x` smaller than Go** |
| **`fib35`** (recursive) | **`2.65 ms`** | `33.86 ms` | `53.02 ms` | `113.83 ms` | **`12.8x` faster than Rust, `20.0x` faster than Go** |
| **`sort200k`** (stdlib sort) | **`6.89 ms`** | `4.38 ms` | `13.02 ms` | `12.19 ms` | **`1.89x` faster than Go, `1.77x` faster than Node** |
| **`sieve2m`** (primes to 2M) | `11.07 ms` | **`4.00 ms`** | `7.00 ms` | `13.67 ms` | Faster than Node; Rust/LLVM leads via scalar regalloc |
| **`splitmix20m`** (20M PRNG) | `59.99 ms` | **`13.17 ms`** | `42.59 ms` | `327.28 ms` | `5.5x` faster than Node; tracked for SSA RegAlloc v2.1 |
| **`bytesum64m`** (64 MB sum) | `52.30 ms` | **`9.73 ms`** | `43.05 ms` | `85.62 ms` | `1.6x` faster than Node; Rust/LLVM auto-vectorizes loop |
| **`matmul192`** (`192×192` i64) | `12.99 ms` | **`3.27 ms`** | `5.49 ms` | `23.29 ms` | `1.8x` faster than Node; SIMD/table kernels in [`docs/BENCHMARK_REPORT.md`](docs/BENCHMARK_REPORT.md) |

> **Engineering Transparency:** We publish both where Axon dominates (cold compile speed, binary footprint, fast-ABI calls, $O(N)$ stdlib sort, AVX2/SoA/GEMM kernels) and where LLVM's SSA register allocator currently leads on register-heavy scalar loops (our active roadmap item in [`docs/WORLD_TOP_STRATEGY_ROADMAP.md`](docs/WORLD_TOP_STRATEGY_ROADMAP.md)).

### Accelerate Python in 2 Milliseconds (`--py-ext`)

```powershell
# Compile examples/python_bridge/fast_kernel.ax -> fast_kernel.dll (2 KB) + fast_kernel.py in 2 ms!
axc build examples/python_bridge/fast_kernel.ax --py-ext -O3
python examples/python_bridge/demo.py
# -> [PASS] fib(32) = 2178309: Axon=0.63ms vs Python=434.67ms (692.6x speedup)
```

---

## CLI, IDE, AI Agent & Package Toolchain

```bash
axc init my_app                              # Scaffold axon.toml, main.ax, axon.lock
axc add pure_math --path pkg/math --caps none # Add capability-sandboxed dependency
axc audit                                    # Audit dependency caps (E0504) & security gates
axc check --json app.ax                      # <1 ms static check (types, Perceus, taint, caps)
axc run app.ax -- arg1 arg2                  # Compile & run immediately (0 leftover temp files)
axc test app.ax                              # Run @test functions (fails on nonzero return or trap)
axc build app.ax -O3 --shield -g -o app.exe  # Production build + anti-tamper + .axdbg.json map
axc build kernel.ax --py-ext -O3             # Native Python extension (.dll/.so + .py wrapper)
axc doc app.ax -o API.md                     # Generate Markdown API docs from /// comments
axc fmt app.ax -w                            # Canonical code formatter
axc lsp                                      # Real Content-Length framed semantic LSP server
axc repl                                     # Stateful interactive native REPL
axc mcp --install                            # Wire 19 compiler MCP tools into Claude / Cursor / IDE
```

### Editor Support
- **VS Code / Cursor / Antigravity:** [`editors/vscode-axon/`](editors/vscode-axon/) — TextMate grammar, real `axc lsp` client, Run/Test/Check/Audit commands.
- **Neovim / Zed / Helix / GitHub Linguist:** [`editors/tree-sitter-axon/`](editors/tree-sitter-axon/) — full Axon v2.0 Tree-sitter grammar & highlight/locals queries.

---

## 11 Zero-Dependency Cross-Compilation Targets

| Category | Target (`--target`) | Output Format | Notes |
| :--- | :--- | :--- | :--- |
| **Desktop / Server** | `win-x64` (default) | Win64 `PE32+` (`.exe`, `.dll`/`.pyd`) | Multi-DLL `.idata`/`.edata`, SEH `.pdata`, `W^X`, IOCP |
| **Desktop / Server** | `linux-x64` | Linux x86_64 `ELF64` | Direct `SYSCALL` zero-CRT, `.eh_frame`, AVX2/AVX-512 |
| **Desktop / Server** | `linux-arm64` | Linux AArch64 `ELF64` | Native ARM64 machine code + 128-bit NEON |
| **Desktop / Server** | `macos-arm64` | Apple Silicon `Mach-O 64` | 16 KB page-aligned `LC_MAIN` + NEON |
| **Desktop / Server** | `macos-x64` | Intel macOS `Mach-O 64` | Direct Darwin BSD `SYSCALL` |
| **Web / Edge** | `wasm32` | W3C WebAssembly (`.wasm`) | `wasi_snapshot_preview1`, `0xFD SIMD128`, 0 external SDK |
| **Bare-Metal** | `unikernel-x64` / `freestanding-x64` / `freestanding-riscv64` | `Multiboot2` / `ELF64` / `RV64GC` | Ring-0 kernel & embedded targets |
| **GPU (`--emit-gpu`)** | `spirv` / `ptx` | Khronos `SPIR-V 1.6` / NVIDIA `PTX 8.0` | Direct compute kernels without `nvcc` |

---

## Standard Library & Documentation

Axon ships with a clean **two-tier standard library** ([`docs/STDLIB_ARCHITECTURE.md`](docs/STDLIB_ARCHITECTURE.md)) — minimal canonical core facades (`std::core`, `std::io`, `std::env`, `std::process`, `std::net`, `std::http`, `std::tls`, `std::json`, `std::crypto`, `std::cap`, `std::taint`, `std::threading`, `std::ffi`) plus specialized pure-Axon vertical suites (`Photon-Core` Desktop UI, `linalg`/`dataframe`/`ml`/`ai_gguf`/`cuda`, `postgres`/`sqlite`/`redis`/`kv_acid`, `sec_test` Fuzzer/SAST/SARIF, `mcp` SDK).

| Resource | Link |
| :--- | :--- |
| **Hands-On Developer Course** | [`docs/LEARN_AXON_HUMAN.md`](docs/LEARN_AXON_HUMAN.md) |
| **Full Reference Textbooks (EN / VI)** | [`LEARN_AXON_EN.md`](LEARN_AXON_EN.md) · [`LEARN_AXON_VI.md`](LEARN_AXON_VI.md) |
| **Standard Library Architecture** | [`docs/STDLIB_ARCHITECTURE.md`](docs/STDLIB_ARCHITECTURE.md) |
| **AI Coding Agent Spec & Porting Engine** | [`AGENTS.md`](AGENTS.md) · [`AXON_LLM_SPEC.md`](AXON_LLM_SPEC.md) · [`.agents/skills/axon-anything/SKILL.md`](.agents/skills/axon-anything/SKILL.md) |
| **Strategic Roadmap (v2.0+)** | [`docs/WORLD_TOP_STRATEGY_ROADMAP.md`](docs/WORLD_TOP_STRATEGY_ROADMAP.md) |
| **Security Policy & Contributing** | [`SECURITY.md`](SECURITY.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) |

## License

MIT License — see [`LICENSE`](LICENSE).
