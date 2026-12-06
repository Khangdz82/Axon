# Vyn Test Suite (`tests/`)

Automated verification suites for the self-hosted compiler, standard library, security invariants, WebAssembly backend, and stress/fuzz audits.

## Directory Layout

| Directory | Count | Contract |
| :--- | :---: | :--- |
| [`pass/`](pass/) | 173 | Valid `.vyn` programs verified with `vync check`, `vync test`, or `vync run` |
| [`fail_compile/`](fail_compile/) | 173 | Negative compile-time gates — every file MUST fail `vync check` with a non-zero exit code (`E0001`–`E0727`) |
| [`wasm/`](wasm/) | 8 | WebAssembly 2.0 + SIMD128 + W3C Threads + WASI runtime suite (`node tests/wasm/run_all_wasm_tests.mjs`) |
| [`audit/`](audit/) | 3 | Parser stress fuzzer, MCP JSON-RPC fuzzer, and Perceus memory-leak soak harness |
| [`fixtures/`](fixtures/) | 1 | Non-`.vyn` test fixtures (`c_demo_header.h` for `@cImport` / JIT FFI tests) |

## Naming Convention

All test files in `pass/` and `fail_compile/` use collision-free **domain-prefixed `snake_case`**:

- Positive tests: `<domain>_<feature>.vyn` (e.g. `core_error_union_or.vyn`, `gpu_std430_abi_gate.vyn`, `sec_attest_ed25519.vyn`)
- Negative tests: `<domain>_<case>[_eNNNN].vyn` (e.g. `perceus_ref_in_struct.vyn`, `smt_refinement_violated_e0701.vyn`, `com_slot_collision_e0616.vyn`)
- Standard domain prefixes: `ai`, `async`, `autodiff`, `codegen`, `com`, `core`, `ffi`, `frame_arena`, `frame_pure`, `game`, `gpu`, `jit`, `perceus`, `pgo`, `py50`, `sec`, `sema`, `smt`, `stdlib`, `systems`, `tooling`, `typestate`, `ui`, `wasm`.
- Never place non-`.vyn` fixture files inside `pass/` or `fail_compile/` (use `tests/fixtures/`).

## Running Tests

```bash
# Full positive & negative regression gate + Win64 SEH unwind audit
./bin/vync.exe run tools/verify_gate.vyn -- --audit-seh=bin/vync.exe --strict-seh

# Single test file
./bin/vync.exe test tests/pass/core_pythonic_named_fstr.vyn
```
