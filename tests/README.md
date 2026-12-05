# Axon Test Suite (`tests/`)

Automated verification suites for the self-hosted compiler, standard library, security invariants, WebAssembly backend, and stress/fuzz audits.

## Directory Layout

| Directory | Count | Contract |
| :--- | :---: | :--- |
| [`pass/`](pass/) | 173 | Valid `.ax` programs verified with `axc check`, `axc test`, or `axc run` |
| [`fail_compile/`](fail_compile/) | 173 | Negative compile-time gates — every file MUST fail `axc check` with a non-zero exit code (`E0001`–`E0727`) |
| [`wasm/`](wasm/) | 8 | WebAssembly 2.0 + SIMD128 + W3C Threads + WASI runtime suite (`node tests/wasm/run_all_wasm_tests.mjs`) |
| [`audit/`](audit/) | 3 | Parser stress fuzzer, MCP JSON-RPC fuzzer, and Perceus memory-leak soak harness |
| [`fixtures/`](fixtures/) | 1 | Non-`.ax` test fixtures (`c_demo_header.h` for `@cImport` / JIT FFI tests) |

## Naming Convention

All test files in `pass/` and `fail_compile/` use collision-free **domain-prefixed `snake_case`**:

- Positive tests: `<domain>_<feature>.ax` (e.g. `core_error_union_or.ax`, `gpu_std430_abi_gate.ax`, `sec_attest_ed25519.ax`)
- Negative tests: `<domain>_<case>[_eNNNN].ax` (e.g. `perceus_ref_in_struct.ax`, `smt_refinement_violated_e0701.ax`, `com_slot_collision_e0616.ax`)
- Standard domain prefixes: `ai`, `async`, `autodiff`, `codegen`, `com`, `core`, `ffi`, `frame_arena`, `frame_pure`, `game`, `gpu`, `jit`, `perceus`, `pgo`, `py50`, `sec`, `sema`, `smt`, `stdlib`, `systems`, `tooling`, `typestate`, `ui`, `wasm`.
- Never place non-`.ax` fixture files inside `pass/` or `fail_compile/` (use `tests/fixtures/`).

## Running Tests

```bash
# Full positive & negative regression gate + Win64 SEH unwind audit
./bin/axc.exe run tools/verify_gate.ax -- --audit-seh=bin/axc.exe --strict-seh

# Single test file
./bin/axc.exe test tests/pass/core_pythonic_named_fstr.ax
```
