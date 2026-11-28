# Axon Programming Language (`.ax`) — Flow Syntax Edition (`v1.2.0`)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI Protect](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml/badge.svg)](https://github.com/Khangdz82/Axon/actions/workflows/ci-protect.yml)
[![Playground](https://img.shields.io/badge/Playground-WASM32_Live-orange.svg)](https://khangdz82.github.io/Axon/)
[![Compiler: Self-Hosted Pure Axon](https://img.shields.io/badge/compiler-100%25%20self--hosted%20Axon-blueviolet.svg)](compiler_ax/)
[![Stdlib: 143+ Modules](https://img.shields.io/badge/stdlib-143%2B%20modules-brightgreen.svg)](docs/STDLIB_FULL_REFERENCE.md)
[![Targets: 11 Native Backends](https://img.shields.io/badge/targets-11%20native%20%2B%20WASM%20%2B%20GPU-orange.svg)](#11-built-in-cross-compilation-targets)

**Axon** is a self-hosted, multi-OS native systems, web, desktop-GUI (`Lumina` / `Photon-Core`), and AI/data-science programming language built around **Axon Flow Syntax** — combining **as-easy-as-Python readability** with **`AxIR` Mid-Level Optimization (`-O0 | -O2 | -O3 | -Os`)**, **AVX2/FMA3/NEON/WASM-SIMD performance**, **zero-GC Perceus linear ownership**, and **fail-closed compile-time & runtime security (`E0501`–`E0503`, `--shield`, `std::sec_test`)**.

The entire compiler ([`compiler_ax/`](compiler_ax/)) compiles `.ax` source and `.h` C headers directly in memory into standalone executables, shared libraries, GPU kernels, and WASI WebAssembly modules across **11 hardware/OS targets** — with **zero** dependency on `LLVM`, `Clang`, `GCC`, `MSVC`, `link.exe`, `lld`, or external SDKs, and **zero build/run temp garbage**.

---

## 60-Second Taste of Axon Flow Syntax

Axon is **not** a Python clone and **not** C/Rust brace soup. It has its own crisp, readable identity — zero boilerplate, no indentation traps, and static native speed:

```axon
use std.{str, prelude}

const MAX_SCORE = 100
enum Priority { Low, Medium, High, Critical }
data Task(title: str, priority: Priority, minutes: int)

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
show "=== Axon Flow ==="

times := [45, 30, 25]                  // Owned list literal (Perceus auto-freed, 0-GC!)
var total = 0                          // Explicit mutability (`:=` fixed, `var` mutable)
for i in 0..len(times) => total += times[i]

avg := average(total, len(times)) or 0 // Error fallback without exceptions!
grade := when avg {                    // Pattern-matching `when` expression (ranges + multi-values)
    0..=20  => "Light"
    21..=45 => "Balanced"
    else    => "Heavy"
}

if 0 < avg <= 60 => show `Total={total}m | Avg={avg}m | Load={grade}`  // Chained math + backtick template
for n in 3 down 1 => show `T-{n}...`                                    // Inclusive countdown loop
```

### Why Axon Flow Is Even Easier to Learn Than Python

| Concept | Python | Rust / C++ | **Axon Flow** |
| :--- | :--- | :--- | :--- |
| **Hello World** | `print("Hi")` | `fn main() { println!("Hi"); }` | `show "Hi"` *(top-level script!)* |
| **Immutable vs Mutable** | Everything mutable (silent bugs) | `let x = 1; let mut y = 2;` | `x := 1` *(fixed)* / `var y = 2` *(mutable)* |
| **String Interpolation** | `f"Hi {name}"` | `format!("Hi {}", name)` | `` `Hi {name}` `` *(multi-line native, no `f` prefix)* |
| **1-Line Record / Struct** | `@dataclass class P: x: float; y: float` | `struct P { x: f64, y: f64 }` | `data P(x, y: float)` *(grouped types!)* |
| **1-Line Function** | `def sq(x): return x * x` | `fn sq(x: i64) -> i64 { x * x }` | `fn sq(x: int) => x * x` *(statically typed!)* |
| **Inclusive & Stepped Loops** | `range(1, 11)` *(off-by-one trap)* | `for i in (1..=10).step_by(2)` | `for i in 1..=10 step 2 => ...` / `10 down 1` |
| **Repeat N Times** | `for _ in range(5):` | `for _ in 0..5 { ... }` | `repeat 5 => show "go"` |
| **Multi-Branch Matching** | `match x: case ...` / `if/elif` | `match x { ... }` | `when x { 90..=100 => "A", else => "F" }` |
| **Flat Early Exit** | `if not ok: return -1` | `if !ok { return -1; }` | `guard ok else return -1` |
| **Error Handling** | `try/except` *(hidden jumps)* | `Result<T, E>` + `?` + `.unwrap_or()` | `parse(s) or 0` / `load() or return` |
| **Block Style** | Indentation-only *(fragile copy-paste)* | Braces `{ ... }` only | `{ ... }`, `=> stmt`, or `do ... end` *(zero indentation bugs!)* |
| **Parallel Swap** | `a, b = b, a` | `std::mem::swap(&mut a, &mut b)` | `a, b = b, a` |
| **Native Speed** | 1× *(interpreted)* | ~100× | **~270× faster than Python, 2.7× faster than `rustc -O`** |

> All classic Axon syntax (`fn`/`def`, `mut`, `let`, `struct`, `{ ... }`, `f"..."`, `use std::mod`, `i64`/`f64`) remains **100% supported** alongside Axon Flow Syntax.

---

## Quickstart & Installation

### 1. Run Immediately (Zero Setup)

```powershell
# Windows PowerShell (pre-built self-hosted binary included in bin/)
.\bin\axc.exe run examples/flow_syntax_showcase.ax

# Verify syntax, types, Perceus 0-GC, taint, @no_alloc & tensor shapes (< 1 ms)
.\bin\axc.exe check --json examples/flow_syntax_showcase.ax

# Run built-in @test unit tests (zero leftover temp files)
.\bin\axc.exe test tests/pass/75_axon_flow_easy_syntax.ax

# Build standalone native executable (-O2 default, -O3 max speed/SIMD, -Os smallest binary)
.\bin\axc.exe build examples/flow_syntax_showcase.ax -O3 --shield --emit-map -o app.exe
```

```bash
# Linux / macOS (or run ./install.sh / ./install.ps1 to add `axc` to PATH)
./bin/axc-linux-x64 run examples/flow_syntax_showcase.ax       # Linux x86_64
./bin/axc-macos-arm64 run examples/flow_syntax_showcase.ax     # Apple Silicon
```

### 2. CLI Commands (`axc`)

| Command | Description |
| :--- | :--- |
| `axc run <file.ax> [-- args...]` | Compile in memory and execute immediately (auto-cleans temp binary) |
| `axc check <file.ax> [--json]` | Sub-millisecond static verification (types, Perceus 0-GC, taint, unsafe, shapes) |
| `axc test <file.ax>` | Discover and run all `@test` functions with built-in `assert(...)` |
| `axc build <file.ax> [flags] -o <out>` | Build standalone binary (`-O0\|-O2\|-O3\|-Os`, `--target`, `--shared`, `--shield`, `--simd=...`, `--emit-gpu`, `--emit-map`) |
| `axc fmt <file.ax> [-w]` | Format `.ax` code cleanly (supports `{ ... }` and `do ... end`) |
| `axc init [name]` | Scaffold a new Axon project (`axon.toml` + `axon.lock`) |
| `axc repl` | Interactive read-eval-print loop |
| `axc lsp` | Start Language Server Protocol (JSON-RPC 2.0 stdio) |
| `axc mcp [--install]` | Start built-in AI MCP server or auto-register in IDEs |
| `axc targets` | List all 11 built-in native/WASM/GPU targets |

---

## Learning Guides & Documentation

| Track | Document | What It Covers |
| :--- | :--- | :--- |
| **Giáo Trình Tiếng Việt (Cơ Bản → Nâng Cao + Full Stdlib)** | [**`LEARN_AXON_VI.md`**](LEARN_AXON_VI.md) | Structured Vietnamese textbook from Flow Syntax to Perceus 0-GC, Generics, SIMD, `comptime`, FFI, Security, GPU, and stdlib |
| **Complete English Textbook (Zero → Expert + Full Stdlib)** | [**`LEARN_AXON_EN.md`**](LEARN_AXON_EN.md) | Full structured curriculum from basic Flow Syntax to advanced zero-GC systems, concurrency, `comptime`, FFI, security, and stdlib |
| **Full Stdlib Reference** | [**`docs/STDLIB_FULL_REFERENCE.md`**](docs/STDLIB_FULL_REFERENCE.md) | Verified catalog of `std/*.ax` modules, APIs, and recipes |
| **Quick 8-Module Human Crash Course** | [`docs/LEARN_AXON_HUMAN.md`](docs/LEARN_AXON_HUMAN.md) | Hands-on course from Day-1 syntax & Perceus 0-GC to Web/JWT/WS, SQLite, Native HTML/Tailwind GUI, and AI/GPU |
| **AI Coding Agents (Porting)** | [**`.agents/skills/axon-anything/SKILL.md`**](.agents/skills/axon-anything/SKILL.md) | Universal porting engine ([`axon_anything.ax`](.agents/skills/axon-anything/scripts/axon_anything.ax)) from Python/DS, Rust, C/C++, Go, Java, TS |
| **AI Agent Spec & Rules** | [`AGENTS.md`](AGENTS.md) / [`docs/AGENT_MASTER_GUIDE.md`](docs/AGENT_MASTER_GUIDE.md) / [`AXON_LLM_SPEC.md`](AXON_LLM_SPEC.md) | Workspace agent rules, full stdlib lookup matrix, `E0001`–`E0604` error dictionary, and compact LLM spec |
| **Architecture, Internals & Benchmarks** | [**`docs/internal/MEMORY.md`**](docs/internal/MEMORY.md) / [`docs/BENCHMARK_REPORT.md`](docs/BENCHMARK_REPORT.md) | `AxIR` optimization passes, Perceus slab allocator, Lumina architecture, and reproducible multi-language benchmarks |
| **Security Policy** | [`SECURITY.md`](SECURITY.md) / [`CONTRIBUTING.md`](CONTRIBUTING.md) | Vulnerability disclosure policy and contribution guide |

---

## Key Architecture Highlights

- **Self-Hosted Deterministic Toolchain:** Multi-stage deterministic self-hosting bootstrap verified, compiling itself in under a second with comprehensive runtime pass and fail-compile gates.
- **`AxIR` Mid-Level Optimizer (`-O0 | -O2 | -O3 | -Os`):** Low-RAM (`< 4 MB` arena) IR pipeline ([`compiler_ax/ir_opt.ax`](compiler_ax/ir_opt.ax)) — Call-Graph Reachability (`DCE-0`), bottom-up auto-inliner, **`SRoA`** (Scalar Replacement of value structs into registers), Shield-safe `ConstProp`/`GVN`/`CSE` + dead-branch elimination, and trap-free `LICM`.
- **Backend Auto-Vectorization & Hardware Codegen:** 64-bit `MagicDiv`, HotSpot C2-style Range-Check Elimination (`RCE`), **`8×f64` AVX2+FMA3**, **`8×i64` AVX2**, **ARM64 `128-bit NEON`**, and **WASM `0xFD SIMD128`**.
- **Perceus 0-GC Linear Ownership + 8-Class Lock-Free Slab Allocator:** Zero garbage collector, zero lifetime annotations (`0 'a`), Loop Self-FBIP memory reuse, single-thread zero-`LOCK` fast path (`200,000 × 4 KB` alloc/touch/free in **`1 ms`** vs Rust `10 ms`, Go `157 ms`, Java `150 ms`).
- **Axon Lumina Desktop UI (`< 8 MB` RAM, Zero Electron):** Unified zero-Chromium Direct2D HiDPI HTML5 + CSS3 + Tailwind CSS + ES6 JS desktop framework with 6 themes, O(1) FNV-1a DOM ID index, and O(1) StyleCache ([`std/lumina.ax`](std/lumina.ax), [`std/photon.ax`](std/photon.ax), [`std/ui.ax`](std/ui.ax), [`std/gui.ax`](std/gui.ax)) plus Edge/Chromium `--app=` WebView host ([`std/webview.ax`](std/webview.ax)).
- **Fail-Closed Security Built Into the Compiler:** Compile-time taint tracking (`tainted[str]` → `E0502`), capability attenuation (`std::cap` → `E0501`), strict `unsafe { ... }` boundary (`E0503`), `@no_alloc` (`E0601`), `@nan_guard`, polymorphic `--shield` binary protection, PIE stack backtraces on trap, and `std::sec_test` (greybox fuzzer, CmpLog, SAST v2, SARIF 2.1.0, Dudect).

---

## Complete Standard Library (`143+` Pure Axon Modules)

> Full per-module API reference: [**`docs/STDLIB_FULL_REFERENCE.md`**](docs/STDLIB_FULL_REFERENCE.md)

| # | Domain | Modules (`use std.{...}`) | Highlights |
| :-: | :--- | :--- | :--- |
| 1 | **Core, Strings & Text** | `prelude`, `str`, `fmt`, `regex`, `encoding`, `binary`, `difflib`, `uuid`, `time`, `datetime` | Fast string ops, number/hex/byte formatting, ReDoS-safe regex, Base64/Hex/UTF-8, unified diff, UUIDv4, civil/Unix time, stopwatches |
| 2 | **Containers, Algo & Graphs** | `ds`, `algo`, `graph`, `vec`, `collections`, `itertools`, `linq`, `ringbuf`, `cache`, `bench`, `test_kit` | `DynIntVec`/`StrVec`/`DynMap`/`StrMap`/`IntDeque`/`BitSet`, $O(N)$ LSD Radix Sort, Heap, DSU, BFS/Dijkstra/TopoSort, generics `Box[T]`/`Pair[A,B]`/`Option[T]`, LRU & BloomFilter |
| 3 | **OS, Filesystem, CLI & FFI** | `fs`, `os`, `sys`, `path`, `shutil`, `glob`, `tempfile`, `subprocess`, `cli`, `terminal`, `log`, `logging`, `ffi`, `memory`, `mem_guard` | Atomic file writes, symlink-safe `shutil`/`glob`, `O_NOFOLLOW` `tempfile`, zero-shell `subprocess`, ANSI terminal, 16-arg Win64/SysV C-ABI FFI, arenas & leak guard |
| 4 | **Math, Linear Algebra & Numerics** | `math`, `decimal`, `bigint`, `linalg`, `numeric`, `prob`, `rand` | Exact fixed-point `dec`, arbitrary-precision `BigInt`/`Rational`, dense `MatF64` (LU/Cholesky/QR/Eigen/SVD), sparse `CsrMat` (CG/BiCGSTAB), Radix-2 FFT, Gauss-Legendre, Spline, Brent, RK4, L-BFGS, Simplex LP, 8 probability distributions |
| 5 | **Data Science, ML & Formats** | `dataframe`, `stats`, `ml`, `numpy`, `sklearn`, `csv`, `json`, `json_dom`, `toml`, `configparser`, `data`, `compress`, `zlib` | Arrow-style columnar `DataFrame` (CSV/JSONL/AXDF IPC, `groupby_agg`, `join`), Welch t-test/ANOVA/KS/OLS/Holt-Winters, PCA/Ridge/Lasso/RF/GBDT/KMeans++/DBSCAN, SWAR JSON & DOM, TOML, INI, LZ & zlib/gzip |
| 6 | **Networking, Web, gRPC & MCP** | `net`, `socket`, `tls`, `http`, `requests`, `fetch`, `url`, `ws`, `web`, `grpc`, `mcp`, `mcp_python`, `async_io` | TCP/UDP, TLS 1.2/1.3 (WinHTTP Schannel + OpenSSL), HTTP/1.1, `requests` sessions, `fetch`/SSE, IPv6 SSRF guard, `:param` router, WebSockets, gRPC/HTTP2/Protobuf v3, JSON-RPC 2.0 MCP SDK & Python AST reader |
| 7 | **Databases & Storage** | `sqlite`, `postgres`, `mysql`, `redis`, `kv_acid`, `db_pool` | SQLite3, PostgreSQL Wire v3 + `SCRAM-SHA-256`, MySQL v10, Redis RESP2/3 + Pipeline, zero-DLL CRC32-WAL ACID KV store, SQLi-proof `SqlBuilder`, pool & migrations |
| 8 | **Auth, Crypto & Security Testing** | `crypto`, `auth`, `os_auth`, `secrets`, `jwt`, `cap`, `taint`, `shield`, `sec_test`, `sec_fuzz`, `sec_oracle`, `sec_sast`, `sec_corpus`, `sec_meta`, `sec_instr`, `sec_mutate` | SHA-256, `Argon2id`, `BLAKE2b`, `PBKDF2`, `HKDF`, `TOTP`, `PKCE`, `RBAC`, Win32 DPAPI & Credential Vault, HS256 JWT, greybox 64KB fuzzer + REDQUEEN CmpLog + SAST v2 + SARIF 2.1.0 + Dudect + mutation testing |
| 9 | **Concurrency & Distributed** | `threading`, `futures`, `sync`, `crdt` | Zero-GIL OS threads, `ThreadPool`/`Future`, `AtomicI64`/`SpinLock`/`RwLock`/channels, join-semilattice CRDTs (`GCounter4`, `LWWReg`) |
| 10 | **Desktop UI (`Lumina`) & WebView** | `lumina`, `photon`, `ui`, `gui`, `html`, `css`, `ui_tailwind`, `ui_layout`, `ui_render`, `ui_js`, `ui_js_vm`, `ui_signal`, `webview` | **Axon Lumina** Direct2D HiDPI HTML5/CSS3/Tailwind/ES6 JS desktop engine (`< 8 MB` RAM), reactive signal graph, Win32/SDL2 native windowing & Chromium WebView host |
| 11 | **AI, LLM, GPU & Agents** | `ai`, `ai_math`, `ai_nn`, `ai_autograd`, `ai_engine`, `ai_gguf`, `ai_quant`, `ai_lora`, `ai_local`, `ai_serve`, `ai_agent`, `ai_harness`, `ai_eval`, `agent_toolkit`, `cuda`, `npu`, `faiss`, `llama`, `vllm`, `transformers`, `torch`, `onnx`, `safetensors`, `tiktoken`, `quant` | Zero-`nvcc` PTX JIT CUDA, GGUF/Safetensors/ONNX loaders, Q4/Q8/BitNet/BNN AVX2 kernels, LoRA, PagedKvCache/vLLM, FAISS L2 search, BPE `tiktoken`, sandboxed AI agent harness & evals |
| 12 | **Games, Audio & Bare-Metal Hardware** | `game`, `game2d`, `game3d`, `game_ecs`, `game_physics`, `game_render`, `math3d`, `audio`, `kernel`, `ring_bridge`, `iot`, `semiconductor` | 2D/3D game engine, ECS, rigid-body physics, SIMD `vec3`/`vec4`/`quat`/`mat4`, WASAPI audio, Ring-0 kernel & MMIO primitives, IoT & semiconductor tools |

---

## Verified 10-Domain Benchmark Suite (Axon vs Rust, Go, Java, Node.js, Python)

Measured live (median of 3 trials, **10/10 bit-identical checksums**) on Windows x64 against `rustc -O`, `rustc -C opt-level=3 -C target-cpu=native`, `go1.26.4`, `OpenJDK 21`, `Node.js v24.15.0`, and `Python 3.11`:

| Domain | Workload | Axon | Rust (`-O`) | Rust (`-O3 native`) | Go 1.26 | Java 21 | Node v24 | Speedup vs Rust (`-O`) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **Cold Build** | Standalone native `.exe` compile | **`17 ms`** | `854 ms` | `524 ms` | `715 ms` | `641 ms` | — | **`50.2x` faster** (`30.8x` vs native) |
| **1. `alloc4k`** | `200,000 × 4 KB` hot-slot LIFO reuse (L1-cached) | **`1 ms`** | `10 ms` | `10 ms` | `157 ms` | `150 ms` | `410 ms` | **`10.0x` faster** *(see `B7` for cold DRAM)* |
| **2. `divmod50M`** | `50M` signed `i64` `/` & `%` pow2 | **`19 ms`** | `39 ms` | `17 ms` | `62 ms` | `76 ms` | `345 ms` | **`2.05x` faster** |
| **3. `streq5M`** | `5M × 64 B` heap-distinct `str_eq` | **`14 ms`** | `24 ms` | `26 ms` | `21 ms` | `20 ms` | `8 ms` | **`1.71x–1.86x` faster** |
| **4. `splitmix20M`** | `20M` SplitMix64 `i64` PRNG | **`18 ms`** | `15 ms` | `14 ms` | `28 ms` | `23 ms` | `956 ms` | `0.83x` (`1.56x` vs Go) |
| **5. `fib38`** | Recursive `fib(38) = 39,088,169` | **`11 ms`** | `104 ms` | `96 ms` | `184 ms` | `141 ms` | `434 ms` | **`9.45x` faster** (`8.73x` vs native) |
| **6. `sieve2M`** | Prime Sieve `2,000,000` (`148,933`) | **`3 ms`** | `3 ms` | `3 ms` | `4 ms` | `19 ms` | `31 ms` | **`1.00x` (tied)** |
| **7. `bytesum64M`** | `64 MB` unsigned byte stream sum | **`4 ms`** | `19 ms` | `7 ms` | `23 ms` | `30 ms` | `93 ms` | **`4.75x` faster** (`1.75x` vs native) |
| **8. `sort200K`** | Stdlib sort `200K` signed `i64` | **`4 ms`** | `3 ms` | `2 ms` | `13 ms` | `86 ms` | `22 ms` | `0.75x` (`3.25x` vs Go, `21.5x` vs Java) |
| **9. `qsort200K`** | Identical Lomuto QuickSort `200K` | **`13 ms`** | `12 ms` | `11 ms` | `13 ms` | `76 ms` | `20 ms` | `0.92x` (`5.85x` vs Java) |
| **10. `gemm512`** | `512 × 512` FP32 MatMul (`268.4M` FLOPs) | **`2 ms`** | `18 ms` | `10 ms` | `78 ms` | `167 ms` | `301 ms` | **`9.00x` faster** (`5.00x` vs native) |
| **Total Runtime** | **Sum of all 10 compute/mem domains** | **`88–91 ms`** | **`247 ms`** | **`196 ms`** | **`574 ms`** | **`774 ms`** | **`2,620 ms`** | **`2.71x` overall** (`6.3x` Go, `8.5x` Java, `28.8x` Node, `>270x` Python) |

---


## 11 Built-In Cross-Compilation Targets

| Category | Target Flag (`--target`) | Binary / Output Format | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **Desktop / Server** | `win-x64` *(default)* | Win64 `PE32+` (`.exe`, `--shared` `.dll`/`.pyd`) | Multi-DLL `.idata`, `.edata`, `.pdata` SEH, strict `W^X`, COFF `.obj`/`.lib`, `IOCP` |
| **Desktop / Server** | `linux-x64` | Linux x86_64 `ELF64` | Direct `SYSCALL` zero-CRT runtime, `.eh_frame`, `SSE2`/`AVX2`/`AVX-512` |
| **Desktop / Server** | `linux-arm64` | Linux AArch64 `ELF64` | Native ARM64 machine code + 128-bit `NEON` + DCE |
| **Desktop / Server** | `macos-arm64` | Apple Silicon `Mach-O 64` | 16 KB page-aligned `LC_MAIN` + `NEON` + DCE |
| **Desktop / Server** | `macos-x64` | Intel macOS `Mach-O 64` | Direct Darwin BSD `SYSCALL` |
| **Web / Edge** | `wasm32` | W3C WebAssembly (`.wasm`) | `wasi_snapshot_preview1`, `0xFD SIMD128`, dynamic `memory.grow`, 0 external SDK |
| **Bare-Metal** | `unikernel-x64` | `Multiboot2` (`0xE85250D6`) | Ring-0 bare-metal kernel image + `COM1 UART` |
| **Bare-Metal** | `freestanding-x64` | Zero-OS x86_64 `ELF64` | Embedded / bootloader bare-metal output |
| **Bare-Metal** | `freestanding-riscv64` | `RV64GC` `ELF64` (`EM_RISCV=243`) | Native RISC-V 64 machine code + Reachability DCE |
| **GPU (`--emit-gpu`)** | `spirv` | Khronos `SPIR-V 1.6` (`.spv`) | Direct compute kernels from `@gpu_kernel` / `@shader` |
| **GPU (`--emit-gpu`)** | `ptx` | NVIDIA `PTX 8.0` (`.ptx`) | Direct `sm_80` GPU kernels without `nvcc` |

---

## Project Layout

```text
├── bin/                   # Pre-built self-hosted binaries (axc.exe, axc-linux-x64, axc-macos-arm64)
├── compiler_ax/           # 19-module pure-Axon self-hosted compiler (45,134 lines)
├── std/                   # 143-module pure-Axon standard library (81,008 lines, 3,208 APIs)
├── examples/              # Runnable showcases (flow_syntax_showcase.ax, desktop UI, MCP, benchmarks)
├── tests/                 # 87 end-to-end pass suites + 42 compile-time rejection tests + WASM/audit
├── docs/                  # Full 143-module Stdlib Reference, guides, specs & benchmark reports
├── LEARN_AXON_VI.md       # Complete Vietnamese Textbook (Basic -> Advanced Syntax + Full 143 Libs)
├── LEARN_AXON_EN.md       # Complete English Textbook (Basic -> Advanced Syntax + Full 143 Libs)
└── README.md              # You are here
```

---

## License

This project is licensed under the **MIT License** — see [`LICENSE`](LICENSE) for details.
