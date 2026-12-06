# Vyn Breakthrough 10-Technology Upgrade Suite (`BT-01` .. `BT-10`)

> **Branch:** `feat/vyn-breakthrough-10-suite` (strictly isolated from `master`)  
> **Implementation:** 100% Pure Vyn (`.vyn`) compiler & standard library modules (plus standalone static browser playground in `playground/vync_wasm/`)  
> **Zero-Conflict Architecture:** All 10 upgrades live in dedicated `compiler/bt_*.vyn` and `std/*.vyn` modules wired via minimal surgical hooks and isolated extension state at `sym[47]` (`bt_registry.vyn`), with zero changes to `bin/*`, `README.md`, `AGENTS.md`, `docs/internal/MEMORY.md`, or `vyn.lock`.

---

## 1. Suite Overview

| ID | Breakthrough | Compiler / Stdlib Modules | Key Syntax / CLI / API | Error Codes |
|---|---|---|---|---|
| **BT-01** | Proof-Carrying Refinement Types & Difference-Logic Micro-SMT | `compiler/sema/smt.vyn`, `codegen_x86_64.vyn`, `codegen_calls.vyn` | `x: i64 where x != 0`, `@verified`, proof-carrying witness elision (`pw_in_bounds`, `pw_nonzero_div`, `pw_no_overflow`) | `E0701`–`E0704` |
| **BT-02** | Compile-Time Reverse-Mode Autodiff (VJP) + Exact HVP + Checkpointing | `compiler/middle/autodiff_rev.vyn` | `@adjoint`, `@checkpoint`, auto-synthesized `vjp_<fn>`, `hvp_<fn>` | `E0706`–`E0707` |
| **BT-03** | Unified `AxMIR` E-Graph Equality Saturation, Linear-Scan RegAlloc & ARM64 Peephole | `compiler/middle/mir_egraph.vyn`, `bt_mir_regalloc.vyn`, `bt_arm64_opt.vyn`, `codegen_arm64_rv64.vyn` | `--mir-egraph`, `--mir-codegen`, ARM64 `ADRP`/`MOV`/redundant-load elimination | `E0708`–`E0710` |
| **BT-04** | Polyhedral GPU Tile-IR + Native Apple Metal MSL 3.1 & WebGPU WGSL Backends | `compiler/backend/gpu_tile.vyn`, `bt_backend_metal_wgsl.vyn` | `@gpu`, `@gpu_tile(tx, ty)`, `--target metal`, `--target wgsl` | `E0711`–`E0713` |
| **BT-05** | Static Algebraic Effects + Zero-Alloc Stackless Async State Machines + Cross-OS Proactor | `compiler/sema/effect_lower.vyn`, `bt_async_sm.vyn`, `std/proactor.vyn` | `effect`, `perform`, `handle`/`resume`, `AxFrame_<fn>`, `proactor_*` (IOCP / `io_uring` / `kqueue`) | `E0716`–`E0717` |
| **BT-06** | Merkle Content-Addressed Incremental Cache & Atomic Hot-Code Swapping | `compiler/jit/merkle_cache.vyn`, `bt_hot_swap.vyn`, `std/hot_reload.vyn` | `--incremental`, `--cache-file <path>`, `@hot_swap`, `hot_register_slot` / `hot_swap_slot` (`unsafe fn`) | `E0718`–`E0719` |
| **BT-07** | Native DWARF 5 + Win64 CodeView-PDB + Deterministic Time-Travel Replay | `compiler/linker/debug_info.vyn`, `std/time_travel.vyn` | `-g` / `--debug` (emits `.pdb` / `.dwarf5` + `.map` + `.axdbg.json`), `tt_rec_*` / `tt_replay_*` | — |
| **BT-08** | Affine Protocol Typestates & Actor / Delta-CRDT Mesh | `compiler/sema/typestate.vyn`, `std/actor_mesh.vyn` | `@protocol`, `@transition(A -> B)`, `@terminal(State)`, `PNCounter`, `ORSet`, `actor_mesh_*` | `E0720`–`E0723` |
| **BT-09** | Zero-Tool PGO + BOLT-Lite Hot/Cold Code Layout & `@multiversion` Multi-ISA SIMD | `compiler/middle/pgo_bolt.vyn`, `bt_multiversion.vyn` | `--pgo-gen <file>`, `--pgo-use <file>`, `@multiversion(scalar, avx2, avx512, neon)` | `E0724`–`E0725` |
| **BT-10** | Self-Hosted `vync.wasm` Browser Compiler & SLSA-4 Ed25519 Capability Attestation | `compiler/backend/wasm_selfhost.vyn`, `bt_attest.vyn`, `playground/vync_wasm/*` | `--target wasm32-web --emit-js`, `--attest-key-file <path>`, `vync verify-attest <bin> <manifest.axatt> --pubkey <64-hex> [--max-caps <mask>]` | `E0726`–`E0727` |

---

## 2. Diagnostic Code Catalog (`E0701` – `E0727`)

- **`E0701`**: Refinement predicate (`where`) violated at call site (positional or named arg) or local binding.
- **`E0702`**: Unproven or zero divisor in `@verified` function or statically zero divisor.
- **`E0703`**: Statically proven negative or out-of-bounds buffer index (`idx < 0` or `idx >= len(b)`).
- **`E0704`**: Unsupported nonlinear refinement predicate under `@verified`.
- **`E0706` / `E0707`**: `@adjoint` purity violation (side-effecting call) or tainted input in reverse-mode AD.
- **`E0708`–`E0710`**: `AxMIR` e-graph / register allocation / lowering verification failure.
- **`E0711`–`E0713`**: Invalid `@gpu_tile` dimensions (<= 0), shared-memory tile overflow, or `@gpu_tile` on non-`@gpu` function.
- **`E0716` / `E0717`**: Unhandled algebraic effect (`perform` outside matching `handle`) or handler arm arity mismatch.
- **`E0718` / `E0719`**: `@hot_swap` ABI violation (e.g., `async fn` / incompatible signature) or corrupted/truncated `.vyncache` Merkle manifest (fail-closed).
- **`E0720`–`E0723`**: Protocol typestate invalid transition (`E0720`), use-after-terminal (`E0721`), unclosed linear obligation on exit (`E0722`), or loop-non-invariant typestate mutation (`E0723`).
- **`E0724`–`E0725`**: Invalid PGO profile or unsupported `@multiversion` ISA target list.
- **`E0726` / `E0727`**: Capability attestation policy exceeded (`--max-caps` / `VYN_ATTEST_MAX_CAPS`) or cryptographic Ed25519 signature / SHA-256 digest / strict RFC 8259 manifest verification failure.

---

## 3. Architectural & Security Hardening Highlights

Every module underwent independent fresh-context code review (`code-reviewer`) and security audit (`security-auditor`) prior to commit:

1. **Zero Metadata Slot Collisions (`bt_registry.vyn`):** Isolated `bt_ext` extension block anchored at `sym[47]` (avoiding `sym[45]` `@frame_pure` and `sym[46]` `ir_autodiff`); `nk_struct` representation bits shifted to `<< 56` matching `sema_perceus.vyn`.
2. **Sound Fail-Closed SMT (`bt_smt.vyn`):** Half-open `[lo, hi)` range semantics, interprocedural fail-closed buffer length preservation analysis (`smt_node_preserves_buf_param`), `mut`/`move` arg & branch havoc, block-scoped shadow isolation, named-argument `E0701` resolution, `i64::MIN/MAX` boundary guards.
3. **Production RFC 8032 Ed25519 + SLSA-4 (`bt_attest.vyn`):**
   - Pure-Vyn FIPS 180-4 SHA-256 / SHA-512 + 16-limb radix-$2^{16}$ $\mathbb{F}_{2^{255}-19}$ Ed25519 matching RFC 8032 Test Vectors 1 & 2 bit-for-bit.
   - Rejects small-order torsion keys/points ($8P = O$), non-canonical $Y \ge p$ or $S \ge L$, wipes secret key/nonce buffers (`bt_wipe_buf`/`bt_wipe_ibuf`), uses branchless hex decoding and constant-time comparison.
   - Fail-closed CLI: `--attest` refuses to sign without an explicit key (`--attest-key-file` / `--attest-key`); `verify-attest` requires an externally pinned `--pubkey` / `--pubkey-file`, rejects unknown CLI flags, and parses `.axatt` via a strict single-pass RFC 8259 flat-object parser rejecting duplicate keys, unknown keys, and payload/field mismatches.
4. **Browser Playground Hardening (`playground/vync_wasm/*` & `bt_wasm_selfhost.vyn`):**
   - Strict CSP (`style-src 'self'; form-action 'none'`), zero `.innerHTML`, Web Worker isolation with 5 s timeout & worker restart, 64 KB UTF-8 source cap, 256 KB stdout cap, linear-memory bounds validation, WASM 2.0 strict section-order/uniqueness + canonical u32 LEB128 validation.
   - Fixed WASM32 backend Perceus borrow bug (`backend_gpu_wasm.vyn`: `wasm_disown_ident_no_zero`) enabling full self-hosted `vync.wasm` compilation inside WebAssembly.
5. **Runtime & Stdlib Hardening:**
   - `std/hot_reload.vyn`: `hot_register_slot`, `hot_swap_slot`, and `hot_call_i64_*` marked `unsafe fn` with slot arity locking.
   - `std/proactor.vyn` + `codegen_calls.vyn`: branchless Win32 `GetQueuedCompletionStatus` failure detection (`test eax, eax; cmovz rax, -1`), explicit timeout & output-buffer bounds checks, `proactor_cancel_and_wake`.
   - `std/actor_mesh.vyn`: full-frame authenticated hash covering `magic || msg_type || plen || payload` with exact length validation & constant-time compare, `orset_merge` sequence clock advancement, wrapping-safe `pnc_value`.
   - `std/time_travel.vyn`: clean checkpoint skipping (`kind == 4`), strict event-kind & monotonic `seq_id` verification.

---

## 4. Verification Results

All checks executed on Stage-2 self-hosted compiler (`_bt_s2.exe`, built via 3-stage bootstrap on `feat/vyn-breakthrough-10-suite`):

| Check | Result | Details |
|---|---|---|
| **3-Stage Bit-Exact Bootstrap** | **PASS** | `SHA256(S2) == SHA256(S3) == EA4C2C2AD0E57A916ECD4D2D16EF4110A0CEF00DB9857D0D5367D2C1BD14A07A` (2,766,336 B, ~1.6 s/stage) |
| **MIR IR Verifier (`--verify-ir`)** | **PASS** | **2,690 functions**, **76,547 basic blocks**, **544,128 SSA insts** — **0 IR errors** |
| **BT Pass Suite (16 tests × 6 configs)** | **96/96 PASS** | `-O0`, `-O2`, `-O3`, `-Os`, `-O3 --shield`, `--simd=scalar` (`tests/pass/80..95_bt*.vyn`) |
| **BT Fail-Compile Suite (17 tests)** | **17/17 PASS** | Exact `E0701`–`E0727` JSON diagnostics (`tests/fail_compile/70..86_bt*.vyn`) |
| **Full `verify_gate.vyn --strict-seh`** | **0 regressions** | `pass=153/162` (153/153 non-Lumina; same 9 pre-existing headless Lumina failures as `master @ 6297450`), `fail_compile=164/164`, **0 SEH S1 errors** |
| **`tools/alive_check.vyn`** | **PASS** | `[ALIVE2-LITE] PASS hash=-8909866419306925689` |
| **`tools/vynsmith_fuzz.vyn --count=100`** | **100/100 PASS** | 100/100 differential programs matched across all 6 configs |
| **14-Target Cross-Compile Matrix** | **14/14 PASS** | `win-x64`, `linux-x64`, `linux-arm64`, `macos-arm64`, `macos-x64`, `wasm32`, `wasm32-web`, `unikernel-x64`, `freestanding-x64`, `freestanding-riscv64`, `spirv`, `ptx`, `metal`, `wgsl` |
| **Self-Hosted `vync.wasm` in Node.js** | **PASS** | 738,335 B `vync.wasm` checked valid + `E0702`, compiled 501 B inner `.wasm` -> ran `from_vync_wasm=42` (`rc=0`), emitted WGSL + Metal MSL |
| **SLSA-4 Adversarial + CLI Workflows** | **PASS** | Verified `--attest-key-file`, `verify-attest --pubkey`, 1-bit flip, wrong key, duplicate/unknown JSON key smuggling, `--incremental` (6/6 warm hit + 0-byte `E0719`), `-g` (PDB/DWARF5), `--pgo-gen/--pgo-use`, `--mir-egraph` |
