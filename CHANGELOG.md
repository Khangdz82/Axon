# Changelog

All notable changes to the Axon programming language and toolchain are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
