# MEMORY.md — Persistent Architecture, Compiler, `AxIR`, Perceus, Perf & Security Reference (`axc` v1.2.0)

> Canonical engineering memory bank for **Humans** and **AI Coding Agents** working on the Axon compiler (`compiler_ax/`), standard library (`std/`), `axon-anything` porting suite, and native applications.

---

## 1. Golden Project Invariants

1. **100% Pure Axon Self-Hosting:** Every compiler pass ([`compiler_ax/`](compiler_ax/) — **`19` files, `43,200` LOC**) and standard library module ([`std/`](std/) — **`143` files, `89,304` LOC**) is written in pure `.ax` with zero C/C++/Rust/LLVM/Python runtime or build dependencies and **zero build/run temp garbage** (`0` `.o`/`.obj`/`target/` or leaked `.axon_run_*` files).
2. **Deterministic 3-Stage Bootstrap Gate:** Any edit to `compiler_ax/*.ax` MUST pass:
   ```powershell
   .\bin\axc.exe build compiler_ax/main.ax -o axc_s1.exe
   .\axc_s1.exe build compiler_ax/main.ax -o axc_s2.exe
   .\axc_s2.exe build compiler_ax/main.ax -o axc_s3.exe
   ```
   - Verified `SHA256(axc_s2.exe) == SHA256(axc_s3.exe) == D80317DD8B4C1B4F20C7A422263D9FABB3B2FC4F885145E7AACC870CDE208E3A` (`2,657,280` bytes `win-x64`).
   - Cross-compiled outputs: `bin/axc-linux-x64` (`2,610,728` bytes), `bin/axc-macos-arm64` (`1,491,008` bytes).
3. **Full Regression Gate:** **`85/85`** [`tests/pass/*.ax`](tests/pass/) + **`42/42`** [`tests/fail_compile/*.ax`](tests/fail_compile/) + **`3/3`** WASM32 targets + `--shield` / `--simd=scalar` / `-O3` / `-Os` + `safe-anything` (`0` findings on `std/`) must pass before promoting changes.
4. **Branch Discipline:** `master` stays clean (`be3058a`); all stdlib hyper-optimization and security hardening lives on `perf/full-stdlib-hyper-opt`.

---

## 2. Compiler Architecture (`compiler_ax/` — 19 Modules)

| Module | Responsibility |
| :--- | :--- |
| `tokens_ast.ax` | Token IDs (`tk_*`), AST node kinds (`nk_*`, `100..165`), operator IDs (`op_*`, `aop_*`), type tags (`ty_*`), target IDs (`tgt_*`, `0..10`), `ushr64`/`popcnt64`/span packing |
| `lexer.ax` | Single-pass UTF-8 / indent-tolerant / brace-delimited tokenizer, f-string interpolation, hex/bin/oct/float/dec literals |
| `parser.ax` | Recursive-descent + Pratt precedence parser (max recursion depth `256` -> `E0020` guard) |
| `c_import.ax` | Built-in `.h` C header parser for `@cimport` zero-wrapper C struct/function binding |
| `generics.ax` | Zero-cost generic struct/function (`Box[T]`, `Option[T]`, `Pair[A,B]`) AST cloner & monomorphizer |
| `comptime.ax` | Compile-time constant evaluator, `comptime_assert` (`E0604`), and LUT synthesizer |
| `sema_perceus.ax` | Type checker, Perceus linear ownership (`E0201`–`E0204`), `&T` escape blocker (`E0101`–`E0102`), immutability (`E0301`) |
| `sema_effects.ax` | Capability attenuation (`E0501`), taint flow (`E0502`), strict `unsafe` boundary (`E0503`), `@no_alloc` (`E0601`), symbolic tensor shapes (`E0602`) |
| `ir_opt.ax` | **`AxIR` Mid-Level Optimizer (`-O0\|-O1\|-O2\|-O3\|-Os` in `sym[35]`):** BFS Call-Graph `DCE-0`, frequency-weighted bottom-up auto-inliner, `SRoA`, Shield-safe `ConstProp`/`GVN`/`CSE`, dead-branch pruning, and trap-free `LICM` |
| `diagnostics.ax` | Human & structured `--json` error formatter (`E0001..E0604`), static advisor (`axc advise`), source snippet renderer |
| `codegen_runtime.ax` | Multi-OS x86-64 emitters, runtime helpers (`h_alloc_mem`, `h_free_mem`, `h_str_eq`, `h_sec_trap` PIE stack backtrace, `h_shield_verify`), `.rdata` interning, `.data` layout |
| `codegen_calls.ax` | Intrinsics (`ptr_read_*`, `ptr_write_*`, `buf_*`, `buf_fill_u32` ERMS `REP STOSD`, `ibuf_*`, `str_eq`, `mem_parse_u64`), 16-arg Win64/SysV `c_call_v` FFI, SIMD `math3d`, AI `avx_gemm_f32`/`avx_gemv_*` intrinsics |
| `codegen_x86_64.ax` | Function prolog/epilog, GPR/XMM promotion, `MagicDiv` signed 64-bit `IMUL` lowering, `RCE` loop bounds elimination, SoA `Table[T]` & `8×i64` / `8×f64` AVX2+FMA3 (`VFMADD231PD`) / `64B VPSADBW` vectorizers, `-Os` unroll gate |
| `codegen_arm64_rv64.ax` | Native AArch64 (`linux-arm64`, `macos-arm64` + 128-bit `NEON` `ADD V0.2D` + helper/fn DCE) and `RV64GC` (`freestanding-riscv64` + DCE) backends |
| `backend_gpu_wasm.ax` | Direct WebAssembly (`wasm32` WASI + `0xFD SIMD128` `i64x2.add` vectorizer), Khronos `SPIR-V 1.6`, and NVIDIA `PTX 8.0` GPU emitters |
| `linker_pe.ax` | In-memory Win64 `PE32+` `.exe`/`.dll` + COFF `.obj`/`.lib` linker (unlimited `.idata` IAT, `.edata`, `.pdata` SEH, strict `W^X`) |
| `linker_unix_bare.ax` | Linux/FreeBSD `ELF64`, Apple `Mach-O 64` (16 KB page-aligned), and `Multiboot2` Unikernel linkers |
| `pkg_mcp.ax` | Package manager (`axon.toml`/`axon.lock`), `axc fmt`/`advise`/`lsp`, and MCP JSON-RPC server (`axon_check`, `axon_docs`, `axon_port_guide`, `axon_fix`, `axon_spec`, etc.) |
| `main.ax` | Top-level CLI driver (`check`, `run`, `build`, `test`, `mcp`, `repl`), `--` runtime arg forwarding, auto-cleaned `.axon_run_<tag>.exe`, `.map` symbol emitter |

---

## 3. `AxIR` Optimization Pipeline & Compiler State Layout

- **Optimization Flags (`sym[35]` via `opt_parse_flag`):**
  - `0` = `-O0` (unoptimized fast debug), `1` = `-O1`, `2` = `-O2` (default balanced production), `3` = `-O3` (aggressive inlining + unrolling + AVX2/NEON/SIMD128), `4` = `-Os` / `-Oz` (minimum binary size; disables loop unrolling in `codegen_x86_64.ax`).
- **5 `AxIR` Passes (`run_axir_passes` in `ir_opt.ax`, single reusable `IntBuf` arena):**
  1. `ir_build_callgraph`: Whole-program BFS reachability (`DCE-0`) + exact call-site counts + method-target flags.
  2. `ir_pass_auto_inline`: Call-frequency-weighted bottom-up cost-model auto-inliner (`ccnt > 24 -> cost <= 3`, `ccnt > 8 -> cost <= 6`, `ccnt > 3 -> cost <= 10`, single-caller `ccnt == 1 -> cost <= 26`).
  3. `ir_pass_sroa_block`: Scalar Replacement of Aggregates (`SRoA`) for non-escaping 1..4-field scalar structs (`Complex`, `Rational`, `Vec3`, `Pair`).
  4. `ir_fold_gvn_block`: Shield-safe constant folding, SSA constant propagation, strength reduction (`x ** 2 -> x * x`, exact power-of-2 float reciprocal `x / 2.0 -> x * 0.5`), dead-branch pruning, and dominance-sound `GVN`/`CSE`.
  5. `ir_pass_licm_block`: Trap-free Loop-Invariant Code Motion hoisting pure invariant locals out of `while`/`for`.
  - **Capacity Invariant:** `ir_collect_muts_stmt` uses `32768`-slot declaration/mut buffers (`16,384` locals) for giant compiler functions like `emit_expr_ax`.
- **`MagicDiv` & `RCE` (`codegen_x86_64.ax`):**
  - `magic64_signed_div` lowers signed 64-bit `/` and `%` by any positive constant `1..2^62` to 4-cycle `IMUL` + `SAR`.
  - `cg.state[cg_fpromo_base(cg) + 140..143]` holds `RCE` state (`state_need = f_cnt + 432`), stripping per-iteration bounds checks on read-only `ibuf_get`/`buf_get` inside `0..len` loops.

---

## 4. Memory Model: Perceus 0-GC + 8-Class Slab Allocator

- **Owned Linear Types:** `ByteBuf`, `IntBuf`, `Table[T]`, `MatF64`, `CsrMat`, `BigInt`, `DataFrame`, `KvStore`, and any `struct` containing an owned field (`DynIntVec`, `StrVec`, `DynMap`, `StrMap`, `IntDeque`, `BitSet`, `Graph`, `UiDoc`, `RandomForest`, `GbdtModel`, `Rng`).
- **Scope Exit & Loop Ban (`E0203`):** Every owned variable MUST be consumed via `move` (`buf_free(move b)`, `mat_free(move m)`, `df_free(move df)`) or returned. Moving an outer owned variable inside a `while`/`for` loop is rejected (`E0203`); `&T` references cannot be stored in structs or returned (`E0101`/`E0102`).
- **8-Class Slab Allocator (`codegen_runtime.ax`):** `64 B`, `128 B`, `256 B`, `512 B`, `1 KB`, `2 KB`, `4 KB`, `64 KB` (`data_off_mt_active = 0x104` skips `LOCK` on single-threaded paths; double-free canary at `[RDX - 24]`). Raw `mem_alloc_aligned` callers requiring zeroed memory MUST call `mem_set(ptr, 0, bytes)` AFTER checking `ptr != 0`.

---

## 5. x86-64 Codegen & AVX2 Register Conventions

- **Promoted Local GPRs (`pr = 1..10`):** `RBX`, `R12`, `R13`, `R14`, `R15`, `RSI`, `RDI`, `R10`, `R11`, `R8`.
  - **`RAX`, `RCX`, `RDX`, `R9` are NEVER assigned to promoted locals.**
- **Promoted Local `f64` XMMs (`fr = 1..8`):** Assigned to callee-saved `XMM6..XMM13` (Win64). `XMM0..XMM5` (`YMM0..YMM5`) are caller-saved volatile on both Win64 and SysV. Any kernel touching `YMM6..YMM15` MUST save/restore them around the loop and emit `VZEROUPPER` (`C5 F8 77`).
- **Active Vectorizers & Fastpaths:** `try_emit_fast_rec_fn_ax` (`n <= 7`), `try_emit_avx2_u8_sum_while_ax` (`64 B/iter` `VPSADBW`), `try_emit_avx2_for_range_ax` (`8×i64`), `try_emit_avx2_f64_dot_sum_while_ax` (`8×f64` `VFMADD231PD` / `VADDPD`), `try_emit_avx2_mandel_while_ax` (`4×f64`), `h_ai_gemm_f32` (`4×16` AVX2+FMA3), `h_str_eq` (`VPCMPEQB`), plus ARM64 NEON (`2×i64`) and WASM SIMD128 (`i64x2.add`).

---

## 6. `std/` 143-Module Ecosystem, Namespace & WASM32 Closure Rules

- **Flat Namespace Prefix Rule:** Because `load_and_merge_program_v7` merges imported modules into one flat namespace, all modules MUST use module-prefixed helper names (`la_*`, `num_*`, `prob_*`, `bi_*`, `rat_*`, `df_*`, `stats_*`, `ml_*`, `os_auth_*`, `auth_*`, `redis_*`, `kv_*`, `dbp_*`, etc.) to guarantee `0` symbol collisions across all 143 modules.
- **WASM32 Portable Closure (ZERO `unsafe`/`ptr_*`/`mem_*`/`avx_*`):**
  - `std/crypto.ax`, `std/encoding.ax`, `std/http.ax`, `std/json.ax`, `std/log.ax`, `std/math.ax`, `std/os.ax`, `std/path.ax`, `std/rand.ax`, `std/str.ax`, `std/test_kit.ax`, `std/time.ax`.
  - Any optimization in these modules MUST remain 100% safe, portable Axon (`buf_*`/`ibuf_*`/`str_byte`/pure arithmetic) and keep `tests/pass/27_wasm32_portable_suite.ax` compiling cleanly for `--target wasm32`.

---

## 7. Performance Engineering Playbook (5.60x Verified Stdlib Baseline)

Verified `-O3` median-of-5 Wave 1–8 benchmark aggregate on `perf/full-stdlib-hyper-opt` (`52c5359`): **`2,400,310 us -> 428,820 us` (`5.60x`)** with 100% bit-exact checksums (`W1 3.49x`, `W2 2.74x`, `W3 4.56x`, `W4 5.20x`, `W5 4.35x`, `W6 5.19x`, `W7 9.74x`, `W8 3.17x`).

1. **Preserve Compiler AVX2 Auto-Vectorization Patterns:** `codegen_x86_64.ax` lowers simple sequential `f64` AXPY loops (`cv := ptr_read_f64(pc, o1 + j); bv := ptr_read_f64(pb, o2 + j); ptr_write_f64(pc, o1 + j, cv + s * bv); j += 1`) into AVX2+FMA3 (`VFMADD231PD`). **NEVER manually unroll** these loops (`std/linalg.ax` `mat_mul` / `la_lu_factor_inplace`), or throughput drops ~3.8x back to scalar SSE2.
2. **Verified Zero-`IDIV` Magic Constants on `[0..10^9)`:**
   - `div10 = (x * 3435973837) >> 35`
   - `div100 = (x * 1374389535) >> 37`
   - `div10000 = (x * 1759218605) >> 44`
3. **Proven Pure-Axon Patterns in `std/`:**
   - **UI/Browser (`W7`, `9.74x`):** Precomputed subtree AABB `hit_meta: IntBuf` pruning (`ui.ax`); compiled CSS rule bytecode + 64-bit 2-bit class Bloom filter + compact `inh_rules` (`css.ax`); single-pass Tailwind bloom + 2nd-byte inherited filter (`ui_tailwind.ax`); flex child style cache (`ui_layout.ax`); inlined 64-bit SWAR 2-pixel alpha blend (`ui_render.ax`).
   - **Numerics/BigInt (`W4`, `5.20x`):** Base-$10^9$ CIOS Montgomery multiplication in `bi_pow_mod` & 12-base `bi_is_prime` (`bigint.ax`, `10.5x`); zero-`IDIV` FP64-reciprocal `pow_mod_i64` for `mod <= 3037000499` (`math.ax`, WASM32-portable); 64-bit packed quant GEMV (`quant.ax`).
   - **Core/Crypto/Net/AI (`W1/2/3/5/6`):** `IntBuf` state for `Rng` (`rand.ax`); 16-reg ring-schedule unrolled 64-round SHA-256 (`crypto.ax`); 8-byte SWAR CSV/hex scans (`csv.ax`, `str.ax`); `@no_alloc` cached `glob_match` (`glob.ax`); `mem_set(kp, 255, cap << 4)` `DynMap` init (`ds.ax`); packed `(rank << 24) | idx` single-slab BPE min-heap (`tiktoken.ax`); 4x fused copy+XOR WebSocket masking (`ws.ax`); inline zero-alloc RESP decoder (`redis.ax`); 4-buffer `SqlBuilder` (`db_pool.ax`).

---

## 8. Security Hardening Invariants (NEVER Regress)

1. **`std/http.ax` (CWE-444):** Require strict `\r\n\r\n` header termination (RFC 9112 §2.2), reject bare-LF/obs-fold/TE+CL/duplicate CL, validate header names (`_http_is_valid_hdr_name_span`), and enforce `cl_val >= 0 and cl_val <= n - body_start` before slicing body.
2. **`std/redis.ax` (CWE-190 / CWE-400):** Keep `_redis_parse_i64_checked`, `64 MB` bulk cap, `524,288` array cap, depth-`64` recursion limit, and bounded `_redis_recv_line`.
3. **`std/db_pool.ax` (CWE-89 / DoS):** Keep `_sqlb_cols_ok` SQL identifier validation in `sqlb_select` and auto-growing `SqlBuilder` buffers.
4. **`std/webview.ax` & `std/sec_oracle.ax` (CWE-78):** Preserve POSIX shell single-quote/newline/metacharacter injection guards.
5. **`std/memory.ax` (Fault Safety):** Keep `ReadProcessMemory` in `mem_scan_pattern` — never replace with raw pointer reads on arbitrary addresses.
6. **Raw Heap & Shift Safety (CWE-190 / CWE-476):** Always guard `mem_alloc_aligned(...) == 0` before `mem_set`/writes (`auth`, `compress`, `zlib`, `difflib`, `kv_acid`, `mysql`, `linalg`, `game2d`, `game3d`), cap dimension multiplications, and bound bit-shift counts (`semiconductor`, `iot`).
7. **Constant-Time Crypto:** Always preserve `ct_eq_str` and constant-time MAC/JWT/password verification paths.

---

## 9. Critical Axon Syntax & Pitfalls (Never Forget!)

1. **Reserved Keywords:** NEVER name a variable `pass` (`tk_pass` -> `E0020`). Always use `and`, `or`, `not` (NEVER `&&`, `||`, `!`).
2. **Float Literals:** Write decimal floats (`0.000000000001` or `num_pow2_int(-40)`), NEVER scientific notation `1e-12` (`E0020`).
3. **Hex 64-bit Constants with Bit 63 Set:** Write `(0xbb67ae85 << 32) | 0x84caa73b` or negative signed `i64` (e.g., `-9187201950435737472` for `0x8080808080808080`).
4. **If-Expressions:** `x := if cond { a } else { b }` requires `{ ... }` on BOTH branches and does NOT support inline `else if`; use `else { if c2 { b } else { d } }` or statement `if ... else if ...`.
5. **Error Unions (`T ! i64`):** Unwrap with `v := call() or return`, `v := call() or return -1`, or `v := call() or fallback_expr` (NEVER `or { block }`).
6. **Wrapping vs `--shield` Arithmetic:** Use `+%`, `-%`, `*%`, and `ushr64` for hashes, PRNGs, Argon2id/BLAKE2b, SWAR bit-hacks, and modular wrap-around.
7. **Heap Strings from `StrVec`/`StrMap`:** When returning a slice backed by a mutable `StrVec` or `StrMap` (`svec_get`, `smap_get_str`) across mutations or moves, materialize an independent owned string via `"" + svec_get(...)`.
8. **Struct Construction & Call Sites:** Use `=` for named fields (`Point(x = 1, y = 2)`), and annotate `mut` and `move` explicitly at call sites.
9. **Code-Gen Scripting Pitfall:** When patching `.ax` via Python scripts, ALWAYS use raw string literals (`r"""..."""`) so Axon escapes (`\"`, `\n`, `\r`) are not unescaped into `E0010` lexer errors.

---

## 10. Standard Verification Commands

```powershell
# 1. Fast static JSON check (< 35 ms)
.\bin\axc.exe check --json path/to/file.ax

# 2. Security & stress suites (-O3 and --shield)
.\bin\axc.exe run tests/pass/25_security_deep_audit.ax
.\bin\axc.exe run --shield tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe run --simd=scalar tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe build tests/pass/39_speed_stress_suite.ax -O3 -o $env:TEMP\stress39.exe; & $env:TEMP\stress39.exe

# 3. WASM32 cross-target portability checks (output outside repo!)
.\bin\axc.exe build tests/pass/24_wasm32_simd128_wasi.ax --target wasm32 -o $env:TEMP\t24.wasm
.\bin\axc.exe build tests/pass/27_wasm32_portable_suite.ax --target wasm32 -o $env:TEMP\t27.wasm
.\bin\axc.exe build tests/wasm/01_wasm32_dynamic_growth.ax --target wasm32 -o $env:TEMP\w01.wasm

# 4. Full regression sweep (85/85 pass + 42/42 fail_compile)
Get-ChildItem tests\pass\*.ax | ForEach-Object { .\bin\axc.exe run $_.FullName }
Get-ChildItem tests\fail_compile\*.ax | ForEach-Object { .\bin\axc.exe check $_.FullName }
```

> **Known Baseline Note:** `axc test tests/pass/37_security_hardening_audit.ax` fails `test_tls_crlf_injection_and_port_validation` (L75) when live network WinHTTP TLS 1.3 returns 200 (pre-existing on `master` `be3058a`); `axc run tests/pass/37_security_hardening_audit.ax` and all other `32/33` `@test` suites pass.
