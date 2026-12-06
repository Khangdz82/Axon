# Vyn Self-Hosted Compiler (`compiler/`)

`75` pure-Vyn files (`120,001` LOC, every file `<= 4,329` LOC) organized into 9 layered subsystems with [`main.vyn`](main.vyn) as the CLI driver.

## Subsystem Map

| Directory | Files | LOC | Modules |
| :--- | :---: | :---: | :--- |
| [`main.vyn`](main.vyn) | 1 | 2,936 | CLI commands (`build`, `run`, `check`, `test`, `fmt`, `doc`, `lsp`, `mcp`, `verify-attest`), module loader & driver |
| [`frontend/`](frontend/) | 10 | 12,362 | `ast`, `diagnostics`, `lexer`, `parser_expr`, `parser_stmt`, `parser`, `syntax_v2`, `polyglot_lower`, `c_import`, `comptime` |
| [`sema/`](sema/) | 9 | 13,429 | `generics`, `effects`, `effect_lower`, `types`, `expr_check`, `perceus`, `smt`, `typestate`, `pass_registry` |
| [`middle/`](middle/) | 11 | 13,156 | `vynir_opt`, `mir`, `mir_opt`, `mir_egraph`, `mir_regalloc`, `autodiff_{fwd,rev,gpu}`, `async_sm`, `multiversion`, `pgo_bolt` |
| [`codegen/`](codegen/) | 21 | 48,148 | `x86_asm`, `runtime_core`, `runtime_ai_simd`, `intrinsics_domain`, `intrinsics_core`, `calls`, [`x86_64/`](codegen/x86_64/) (`reg_scan`, `expr`, `stmt`, `loops_simd`, `loops_opt`, `driver`), `mir_x86_64`, `mir_arm64`, `arm64`, `arm64_rt`, `arm64_peephole`, `rv64`, `mc_cfg`, `mc_peephole`, `mc_relax` |
| [`backend/`](backend/) | 9 | 15,893 | `gpu_abi_gate`, `gpu_tile`, `gpu_metal_wgsl`, `gpu_spirv`, `gpu_spirv_simd`, `gpu_ptx`, `wasm_runtime`, `wasm`, `wasm_selfhost` |
| [`linker/`](linker/) | 3 | 2,696 | `pe` (Win64 PE32+/SEH/CET/COFF), `unix_bare` (ELF64 Static-PIE/Mach-O + native `LC_CODE_SIGNATURE`/Multiboot2), `debug_info` (DWARF5/PDB) |
| [`jit/`](jit/) | 4 | 4,668 | `core` (W^X RAM compiler), `dll_api` (`vync_jit.dll`), `hot_swap`, `merkle_cache` |
| [`security/`](security/) | 3 | 1,907 | `sha256` (shared FIPS 180-4 SHA-256), `supply_chain` (Lockfile v2 & CycloneDX v1.5 SBOM), `attest` (Ed25519 SLSA-4 attestation) |
| [`tooling/`](tooling/) | 4 | 4,806 | `vynpm`, `pkg_mcp`, `lsp_doc`, `span_patch` |

## x86-64 Codegen Package (`compiler/codegen/x86_64/`)

| File | Responsibility |
| :--- | :--- |
| `reg_scan.vyn` | LValues, GPR/FPR promotion, AST pre-scan, 64-bit magic division & bounds analysis |
| `expr.vyn` | Integer/float/SIMD tree emitters, fused branches, COM/Perceus drops & `emit_expr_ax` |
| `stmt.vyn` | SoA `Table[T]` SIMD, CET-hardened jump tables, `emit_stmt_ax` & block emitters |
| `loops_simd.vyn` | AVX2/FMA3 auto-vectorizers (AXPY, DP-max, L2, N-body, for-range, Mandelbrot) |
| `loops_opt.vyn` | Safe RCE loops, packed 4x12/4x16 GEMM, blocked sieve, `emit_while_core_ax` & 4x unroller |
| `driver.vyn` | `compile_single_fn_ax`, `@extern_callback` trampolines, reachability DCE & `compile_module_x86_64_v7` |

## Verification & Bootstrap

```bash
# Static check (< 1s)
./bin/vync.exe check compiler/main.vyn

# 3-stage deterministic bootstrap (must satisfy SHA256(s2) == SHA256(s3))
./bin/vync.exe build compiler/main.vyn -Os -o vync_s1.exe
./vync_s1.exe  build compiler/main.vyn -Os -o vync_s2.exe
./vync_s2.exe  build compiler/main.vyn -Os -o vync_s3.exe

# Auxiliary entry points
./vync_s3.exe build compiler/jit/dll_api.vyn --shared -Os -o bin/vync_jit.dll
./vync_s3.exe build compiler/backend/wasm_selfhost.vyn --target wasm32-web --emit-js -o playground/vync_wasm/vync.wasm
```
