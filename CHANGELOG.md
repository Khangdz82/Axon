# Changelog

All notable changes to the Axon programming language and toolchain are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.3] - 2026-12-05

### Added
- **Default `-O3` Hardened `AxMIR` + E-Graph + Linear-Scan RegAlloc v2 Pipeline (`compiler/middle/mir*.ax`, `compiler/codegen/mir_x86_64.ax`, `compiler/codegen/mir_arm64.ax`):**
  - Enabled `AxMIR` + E-Graph + RegAlloc v2 by default at `-O3` (silent unless `--mir-codegen` is explicitly passed; `-Os` stays compact).
  - Fixed-point loop liveness (`lchanged`, up to 16 passes) in `mir_regalloc.ax` for arbitrary 3+-deep nested loops, `O(1)` 4096-slot hash-table E-Graph with per-eclass constant tracking, algebraic identity `mop_copy` extraction across both x86-64 & AArch64 MIR backends, 16-byte loop-header alignment, and 4-cycle Granlund-Montgomery constant signed `div`/`mod` lowering (`tests/pass/opt_mir_egraph_nested_loops.ax`).
- **General x86-64 Optimizations — 12/12 Undefeated Sweep vs Rust `-O3 native` & C/C++20 (`compiler/codegen/x86_64/`):**
  - Constrained-before-unconstrained GPR coloring (`prefer_vol_first` in `reg_scan.ax`), 1-instruction memory-operand ALU fusion (`ADD`/`SUB pr, [br + ir*8]` in `stmt.ax`), general `while true` exit-block sinking, general non-faulting `PREFETCHT0` loop data prefetching, and 8× pure-ALU loop unrolling (`loops_opt.ax`).
  - Live `v1.2.3` results: **`fair_suite`** **`3.19x` / `2.57x`** GeoMean vs Rust (`5.57x` / `4.67x` vs C++20; even `-Os --strip` at `11.5 KB` beats Rust `-O3 native` at `1.56x` / `1.08x`), **`suite_hard`** **`2.20x`** vs Rust & **`2.86x`** vs C (`hashmap` cut `6.41 -> 3.48 ms`, `dijkstra` `0.84 -> 0.79 ms`, `arx` `6.03 ms` tie, `nbody` `1.92 ms`, `matmul64` `0.28 ms`, `knapsack` `0.51 ms`), and **`suite_30`** **30/30 wins** (`75.49 ms` vs `1,387.77 ms` = **`18.38x`** aggregate, **`8.93x`** GeoMean, `leaks: 0`).
- **True ARM64 Self-Hosting & Native Ad-Hoc Mach-O `LC_CODE_SIGNATURE` (`compiler/codegen/arm64.ax`, `compiler/codegen/arm64_rt.ax`, `compiler/linker/unix_bare.ax`):**
  - Added `compiler/codegen/arm64_rt.ax` (`1,073` LOC): 33 outlined dual-OS (`macos-arm64` Darwin BSD & `linux-arm64` ELF64) runtime helpers covering 8-class O(1) slab/`mmap` allocator, bounds-trapped `ByteBuf`/`IntBuf`, strings, `f"..."` formatting, `fs_read_file`/`fs_write_file`, and `CNTVCT_EL0`/`CNTFRQ_EL0` `clock_ns`.
  - Completed ARM64 AST lowering: struct constructors (positional & named), `ok`/`err` + `or return` with `mut` writeback, short-circuit `and`/`or`/`if`-expr, `break`/`continue`, `f"..."` interpolation, LL/SC `atomic_add_i64`/`atomic_cas_i64`, `BTI c` entry landing pad, and 16 MiB `LC_MAIN` stack.
  - Emitted native Apple XNU AMFI-compliant **`LC_CODE_SIGNATURE` (`0x1D`)** (`CS_SuperBlob` + `CS_CodeDirectory` v`0x20400`, `CS_ADHOC | CS_LINKER_SIGNED`, 4 KB SHA-256 page digests via shared `compiler/security/sha256.ax`) directly in `unix_bare.ax` — Apple Silicon binaries execute immediately with **zero external `codesign`**.
  - Upgraded `.github/workflows/ci-protect.yml` (`verify-macos-arm64`) to run `codesign -v`, full `fail_compile` gates, native unsigned-toolchain execution, and **3-Stage Deterministic Self-Hosting on Apple Silicon** (`SHA256(Stage2) == SHA256(Stage3)`).
- **Linux Zero-Libc Direct Kernel Syscall Capability Sandbox (`std/cap.ax`, `std/sandbox.ax`, `compiler/codegen/intrinsics_domain.ax`, `compiler/codegen/arm64.ax`):**
  - Added compiler intrinsics `sys_target_os()` (safe, `1=win-x64, 2=linux-x64, 3=macos-x64, 4=linux-arm64, 5=macos-arm64, 6=wasm32`) and `sys_linux_syscall6(nr, a1..a6)` (strictly `unsafe`-gated `E0503` + `exec|ffi` `E0504`, Linux-guarded `SYSCALL`/`SVC #0`, `-ENOSYS` on non-Linux).
  - Implemented zero-libc Linux `readlinkat`, atomic TOCTOU-free `openat2(437)` with `RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS` + iterative `O_NOFOLLOW` fallback for kernels `< 5.6`, `cap_enforce_kernel_sandbox`, and direct kernel `PR_SET_NO_NEW_PRIVS` + **Landlock ABI v1–v3** (`444`/`445`/`446`) process confinement (`tests/pass/sec_linux_syscall_sandbox.ax`, `tests/fail_compile/unsafe_linux_syscall_outside.ax`).

### Changed
- Standardized toolchain, compiler (`75` files, `120,001` LOC), stdlib (`229` modules, `142,806` LOC), test suite (`173` `pass`, `173` `fail_compile`), manifests, installers, and multi-OS binaries (`win-x64`, `linux-x64`, `macos-arm64`, `axc_jit.dll`, `axc.wasm`) to **`v1.2.3`**.

## [1.2.2] - 2026-12-05

### Added
- **Unified SSA MIR + Optimizer + RegAlloc v2 Backends (`--mir-codegen`):** Direct SSA MIR -> x86-64 (`compiler/codegen/mir_x86_64.ax`) and AArch64 (`compiler/codegen/mir_arm64.ax`) lowering with shared RPO-based `mir_opt.ax` (Mem2Reg, CopyProp, E-Graph, If-Conversion, SCCP/GVN, CFG Simplify, RPO-LICM, DCE) and `mir_regalloc.ax` v2 (`171/171 pass` + `172/172 fail_compile`).
- **Lumina v3.5 UI/UX Engine (`std/lumina.ax`, `std/css.ax`, `std/ui*.ax`, `std/gui.ax`):** Packed 48-slot `StyleCache` (-58% RAM), 58-slot bucketed CSS rule index, integer SWAR subpixel anti-aliasing, Direct2D 1.1 dual-layer shadows + Win11 Mica/Acrylic backdrop, true W3C elliptical arc SVG donut/bar/sparkline charts, 8 curated themes, keyboard-first navigation, 16+ XSS-safe widgets, `examples/ui/lumina_v3_studio.ax`, and `tests/pass/ui_lumina_v3_opt_suite.ax`.
- **Zero-CWD Temp & x86-64/ARM64 Speedups:** 100% in-RAM MCP/LSP checks (`mem_src`), OS-temp execution with CSPRNG nonces, lazy backend arenas, hardware `REP STOSB/Q` loop lowering, branchless `CMOVcc` early-return chains, VEX `[RBP+d]` slot pinning, and GPR `ptr_read_u8` fastpath + ARM64 parity.
- **Apex Security Suite (`sec/apex-security-suite`):** 8-track security hardening across compiler, linker, runtime & stdlib — Static-PIE ELF64 (`ET_DYN`), Intel CET (`ENDBR64` + PE `CETCOMPAT` + ELF `.note.gnu.property`), ARM64 `BTI`/`PAC`, `--shield` Zero-on-Free + Safe-Linking heap mangling, JIT constant blinding, SHA-256 Lockfile v2, CycloneDX v1.5 SBOM, pure-Axon `std::aead`, `std::sign`, `std::pqc`, `std::secret_mem`, `std::sandbox`, `std::ai_firewall`, and `std::sec_sym`.
- **Breakthrough Compiler Subsystems (`feat/axon-breakthrough-10-suite`):** Micro-SMT refinement types & proof elision (`E0701`–`E0704`), reverse-mode VJP/HVP autodiff (`E0706`–`E0707`), AxMIR E-Graph & linear-scan regalloc + ARM64 peephole, GPU Tile-IR + native Metal MSL 3.1 & WebGPU WGSL backends (`E0711`–`E0713`), algebraic effects & stackless async SM (`E0716`–`E0717`), Merkle incremental cache & hot-swap (`E0718`–`E0719`), DWARF 5 / Win64 CodeView-PDB (`-g`) & `std::time_travel`, affine typestates & `std::actor_mesh` (`E0720`–`E0723`), PGO/BOLT layout & `@multiversion` SIMD (`E0724`–`E0725`), self-hosted `axc.wasm` playground (`playground/axc_wasm/`), and Ed25519 SLSA-4 attestation (`E0726`–`E0727`).
- **Repository & Compiler Architecture Maps:** Added `docs/ARCHITECTURE.md`, `compiler/README.md`, `std/README.md`, `examples/README.md`, and `tests/README.md`.

### Changed
- Reorganized the flat `compiler_ax/` directory into **9 layered compiler subsystems** (`74` files, `117,596` LOC, max `<= 4,320` LOC/file) under `compiler/`, decomposing monolithic files (`x86_64.ax` 19.8k LOC -> 6 focused modules under `compiler/codegen/x86_64/`; plus splitting `gpu_wasm.ax`, `calls.ax`, `runtime.ax`, `arm64_rv64.ax`, `perceus.ax`, and `parser.ax`).
- Unified duplicated compiler SHA-256 implementations into `compiler/security/sha256.ax`, deduplicated shared primitives across `std/` (`229` modules, `142,491` LOC), randomized JIT `poly_seed` per slab reload, and removed ~1.1k LOC of dead legacy compiler code.
- Moved all 5 benchmark suites out of `examples/bench_*` into `benchmarks/` (`suite_30/`, `suite_hard/`, `suite_multilang/`, `vs_rust_30/`, `vs_rust_100/`) and grouped runnable `examples/` by domain (`basics/`, `ui/`, `systems/`, `integrations/`).
- Standardized all `343` compiler test files (`171` `tests/pass/*.ax`, `172` `tests/fail_compile/*.ax`) and `3` `tests/audit/*.py` scripts to collision-free domain-prefixed `snake_case`, and moved C FFI header fixtures into `tests/fixtures/`.
- Organized documentation into canonical top-level specs (`docs/*.md`), `docs/guides/`, `docs/specs/`, `docs/wasm-demo/`, and `docs/internal/`.
- Hardened multi-OS CI (`.github/workflows/ci-protect.yml`) with real Apple Silicon Mach-O build/execution, Win64 `--strict-seh` & `Alive2-lite` gates, and automated repository & architecture hygiene checks (`tools/check_repo_hygiene.py`).
- Added SLSA Build Provenance attestations and automated Homebrew/Scoop SHA-256 manifest rendering to `.github/workflows/release.yml`, and made legacy `.github/workflows/pages.yml` manual-only to avoid overwriting `deploy-wasm-demo.yml`.
- Unified toolchain, compiler banners, manifests, editors, packaging, and installers to version `1.2.2`.

### Security & Fixed
- **Compiler & MIR Hardening:** Closed CWE-427/377 `/tmp/axon.toml` hijack (`--temp-entry`), predictable temp-file nonces (OS CSPRNG + PID), unchecked temp writes, and POSIX `unlink` cleanup; wired `--shield` to ARM64 MIR backend; fixed E-Graph terminator-use constant mutation, mixed `i64`/`f64` & `f64 %=` lowering, `INT64_MAX` shift-merge overflow, RPO-based LICM, `mc_peephole` VEX null-check soundness, and `compiler/jit/core.ax` `mir_arena` ABI parity.
- **Lumina v3.5 & Stdlib Hardening:** Patched 114->48-slot `StyleCache` heap OOB read in `ui_hit_test`, `canvas_draw_rounded_border` ByteBuf header underflow, single-quote XSS in `lumina_skeleton`, JS injection in `lumina_segmented_control`, mixed-case CSS `url(`/`expression(`, `--shield` SVG chart overflow, Tailwind `border-[Npx]` fastpath collision, `overflow_x` layout-sig mask, `ord_buf`/`z_scratch` truncation, Win32 `CS_DBLCLKS`, `SignalGraph` cap, and `@no_alloc` on `std::algo`/`std::linq`.
- Eliminated `shell=True` subprocess invocations in `benchmarks/fair_suite/run_fair_benchmarks.py` (CWE-78).
- Fixed `install.sh`, `install.ps1`, `flake.nix`, `tools/package_dist.ps1`, and `.github/workflows/release.yml` to package `std/py/*.ax` recursively (and `bin/axc_jit.dll` on Windows) so installed toolchains include all 229 stdlib modules.

## [1.2.1] - 2026-11-29

### Added
- **Self-Hosted Multi-OS Compiler (`compiler/`, 35 files, 101,603 LOC):** Direct native code generation across 12 targets (`win-x64`, `linux-x64`, `linux-arm64`, `macos-arm64`, `macos-x64`, `wasm32`, `wasm32-web`, `unikernel-x64`, `freestanding-x64`, `freestanding-riscv64`, `spirv`, `ptx`) with zero LLVM/GCC/Clang/MSVC build dependencies.
- **Wave 1–4 `AxIR` & Machine-Code Optimizer:** `.rdata` RIP-relative jump tables, unpinned stack slots, zero-copy `mut` struct ABI, RVO, outliner, AVX2 GEMM register tiling, polyhedral L1D cache-strip tiling, symmetric pairwise vectorization, 10-class 64 KB O(1) slab freelist, and `REX.X=1` peephole register-cache preservation.
- **Standard Library (`std/`, 218 modules, 133,810 LOC):** 168 core `std/*.ax` modules (networking, TLS 1.2/1.3, PostgreSQL/MySQL/SQLite/Redis/ACID KV, gRPC, desktop Lumina/Photon UI, SecTest, concurrency/SIMD) plus 50 pure-Axon `std/py/*.ax` scientific/ML/serialization libraries.
- **Language & Tooling:** Axon Flow Syntax alongside classic syntax, algebraic `enum` + exhaustive `match`, compile-time LIFO `defer`, list comprehensions, inline lambdas, `@repr(std430)` + `dual_f32` autodiff, `@com_interface` Perceus ownership, `@frame_pure` + BLAKE2b frame cache, in-process W^X JIT (`bin/axc_jit.dll`), byte-span `axc hot-compile`, capability-sandboxed `axpm` (`E0504`), semantic `axc lsp`, and 18-tool `axc mcp`.
- **WebAssembly 2.0 Showcase (`docs/wasm-demo/`):** `wasm32-web` + `--emit-js` + `--wasm-threads` (`0xFD` SIMD128 & `0xFE` Atomics) interactive demo deployed via GitHub Pages.
- **Reproducible Benchmarks & CI:** Strict 9-language `benchmarks/fair_suite/` harness, `benchmarks/py50_bench/` parity suite, and 3-OS CI (`verify-axon` Linux + `spirv-val`, `verify-windows-3stage-bootstrap`, `verify-macos-arm64`).

### Security
- Verified 3-stage bit-identical self-hosted bootstrap (`SHA256(Stage0) == SHA256(Stage2) == SHA256(Stage3)`), `0` under-described Win64 SEH prologues across `1,559` `RUNTIME_FUNCTION`s, and `147/147` negative compile-time rejection gates (`E0001`–`E0605`).
- Hardened compiler, JIT, SPIR-V/std430 validator, COM vtable checks, AST span patching (reparse-point/NUL/UTF-8 guards), and stdlib network/SSRF/subprocess/path boundaries.
