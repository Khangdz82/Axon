# Axon Repository & Compiler Architecture (`v1.2.1`)

## Top-Level Layout

```text
.
├── compiler/        # Self-hosted pure-Axon compiler (54 files, 112,448 LOC, 9 subsystems)
├── std/             # Pure-Axon standard library (229 modules: 179 core + 50 std/py, 140,182 LOC)
├── tests/           # Compiler & runtime verification (168 pass, 167 fail_compile, wasm, audit, fixtures)
├── benchmarks/      # Reproducible multi-language & ecosystem benchmark suites (7 suites)
├── examples/        # Runnable demos organized by domain (basics, ui, systems, integrations)
├── tools/           # Self-hosted verification gates (verify_gate, alive_check, check_repo_hygiene, packaging)
├── docs/            # Specifications, architecture, guides/, specs/, wasm-demo/, internal/
├── playground/      # Browser WASM playgrounds (index.html, axc_wasm/)
├── editors/         # VS Code extension & Tree-sitter grammar
├── packaging/       # Homebrew & Scoop manifests
└── bin/             # Multi-OS bootstrap compiler binaries & axc_jit.dll
```

## Compiler Pipeline (`compiler/`)

Compilation flows strictly left-to-right across 9 isolated subsystems driven by [`compiler/main.ax`](../compiler/main.ax):

```text
Source (.ax/.h)
  │
  ▼  1. compiler/frontend/     ast, diagnostics, lexer, parser, syntax_v2, polyglot_lower, c_import, comptime
  ▼  2. compiler/sema/         generics, effects, effect_lower, perceus (0-GC), smt, typestate, pass_registry
  ▼  3. compiler/middle/       axir_opt, mir, mir_egraph, mir_regalloc, autodiff_{fwd,rev,gpu}, async_sm, multiversion, pgo_bolt
  ▼  4. compiler/codegen/      runtime, calls, x86_64, arm64_rv64, arm64_peephole, mc_{cfg,peephole,relax}
  │     compiler/backend/      gpu_abi_gate, gpu_tile, gpu_metal_wgsl, gpu_spirv, gpu_wasm, wasm_runtime, wasm_selfhost
  ▼  5. compiler/linker/       pe (Win64 PE32+/COFF), unix_bare (ELF64 Static-PIE/Mach-O/Multiboot2), debug_info (DWARF5/PDB)
  │
  ├── compiler/jit/            core (W^X RAM JIT), dll_api (axc_jit.dll), hot_swap, merkle_cache
  ├── compiler/security/       supply_chain (Lock-v2, CycloneDX SBOM), attest (Ed25519 SLSA-4)
  └── compiler/tooling/        axpm (sandboxed pkg mgr), pkg_mcp (MCP server), lsp_doc (LSP/fmt/doc), span_patch
```

## Architectural Invariants

1. **Zero external build toolchains:** `compiler/main.ax` self-hosts directly to native machine code across 14 targets (`win-x64`, `linux-x64`, `linux-arm64`, `macos-arm64`, `macos-x64`, `wasm32`, `wasm32-web`, `unikernel-x64`, `freestanding-x64`, `freestanding-riscv64`, `spirv`, `ptx`, `metal`, `wgsl`).
2. **Deterministic 3-stage bootstrap:** Any change to `compiler/` must satisfy `SHA256(Stage2) == SHA256(Stage3)` plus `tools/verify_gate.ax --strict-seh` and `tools/alive_check.ax`.
3. **Stable public stdlib paths:** All `std/*.ax` and `std/py/*.ax` import paths (`use std::*`) remain backward-compatible; see [`std/README.md`](../std/README.md) for domain grouping.
4. **Domain-prefixed test naming:** Every test in `tests/pass/` and `tests/fail_compile/` uses collision-free `<domain>_<case>[_eNNNN].ax` naming; non-`.ax` fixtures live in `tests/fixtures/`.
5. **Automated enforcement:** `python tools/check_repo_hygiene.py` enforces link integrity, manifest/version parity, benchmark security (no `shell=True`), and directory invariants in CI.
