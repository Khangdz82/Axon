# Axon Self-Hosted Compiler (`compiler/`)

54 pure-Axon files (`112,448` LOC) organized into 9 layered subsystems with [`main.ax`](main.ax) as the CLI driver.

## Subsystem Map

| Directory | Files | LOC | Responsibility |
| :--- | :---: | :---: | :--- |
| [`main.ax`](main.ax) | 1 | 2,762 | CLI commands (`build`, `run`, `check`, `test`, `fmt`, `doc`, `lsp`, `mcp`, `verify-attest`), multi-segment module loader & driver |
| [`frontend/`](frontend/) | 8 | 13,019 | `ast.ax`, `diagnostics.ax`, `lexer.ax`, `parser.ax`, `syntax_v2.ax`, `polyglot_lower.ax`, `c_import.ax`, `comptime.ax` |
| [`sema/`](sema/) | 7 | 13,419 | `generics.ax`, `effects.ax`, `effect_lower.ax`, `perceus.ax` (types & 0-GC), `smt.ax`, `typestate.ax`, `pass_registry.ax` |
| [`middle/`](middle/) | 10 | 10,803 | `axir_opt.ax`, `mir.ax`, `mir_egraph.ax`, `mir_regalloc.ax`, `autodiff_{fwd,rev,gpu}.ax`, `async_sm.ax`, `multiversion.ax`, `pgo_bolt.ax` |
| [`codegen/`](codegen/) | 8 | 42,666 | `runtime.ax`, `calls.ax`, `x86_64.ax`, `arm64_rv64.ax`, `arm64_peephole.ax`, `mc_cfg.ax`, `mc_peephole.ax`, `mc_relax.ax` |
| [`backend/`](backend/) | 7 | 15,867 | `gpu_abi_gate.ax`, `gpu_tile.ax`, `gpu_metal_wgsl.ax`, `gpu_spirv.ax`, `gpu_wasm.ax`, `wasm_runtime.ax`, `wasm_selfhost.ax` |
| [`linker/`](linker/) | 3 | 2,625 | `pe.ax` (Win64 PE32+/SEH/CET/COFF), `unix_bare.ax` (ELF64 Static-PIE/Mach-O/Multiboot2), `debug_info.ax` (DWARF5/PDB) |
| [`jit/`](jit/) | 4 | 4,643 | `core.ax` (W^X RAM compiler), `dll_api.ax` (`axc_jit.dll`), `hot_swap.ax`, `merkle_cache.ax` |
| [`security/`](security/) | 2 | 1,898 | `supply_chain.ax` (Lockfile v2 & CycloneDX v1.5 SBOM), `attest.ax` (Ed25519 SLSA-4 capability attestation) |
| [`tooling/`](tooling/) | 4 | 4,746 | `axpm.ax`, `pkg_mcp.ax`, `lsp_doc.ax`, `span_patch.ax` |

## Verification & Bootstrap

```bash
# Static check (< 1s)
./bin/axc.exe check compiler/main.ax

# 3-stage deterministic bootstrap (must satisfy SHA256(s2) == SHA256(s3))
./bin/axc.exe build compiler/main.ax -O3 -o axc_s1.exe
./axc_s1.exe  build compiler/main.ax -O3 -o axc_s2.exe
./axc_s2.exe  build compiler/main.ax -O3 -o axc_s3.exe

# Auxiliary entry points
./axc_s3.exe build compiler/jit/dll_api.ax --shared -O3 -o bin/axc_jit.dll
./axc_s3.exe build compiler/backend/wasm_selfhost.ax --target wasm32-web --emit-js -o playground/axc_wasm/axc.wasm
```
