# MEMORY.md — Persistent Architecture, Compiler, `AxIR`, Perceus & Stdlib Reference (`axc` v1.2.0)

> Canonical engineering memory bank for **Humans** and **AI Coding Agents** working on the Axon compiler (`compiler_ax/`), standard library (`std/`), `axon-anything` porting suite, and native applications.

---

## 1. Golden Project Invariants

1. **100% Pure Axon Self-Hosting:** Every compiler pass ([`compiler_ax/`](compiler_ax/) — **`19` files, `43,219` LOC**) and standard library module ([`std/`](std/) — **`143` files, `81,151` LOC**) is written in pure `.ax` with zero C/C++/Rust/LLVM/Python runtime or build dependencies and **zero build/run temp garbage** (`0` `.o`/`.obj`/`target/` or leaked `.axon_run_*` files).
2. **Deterministic 3-Stage Bootstrap Gate:** Any edit to `compiler_ax/*.ax` MUST pass:
   ```powershell
   .\bin\axc.exe build compiler_ax/main.ax -o axc_s1.exe
   .\axc_s1.exe build compiler_ax/main.ax -o axc_s2.exe
   .\axc_s2.exe build compiler_ax/main.ax -o axc_s3.exe
   ```
   - Verified `SHA256(axc_s2.exe) == SHA256(axc_s3.exe) == D80317DD8B4C1B4F20C7A422263D9FABB3B2FC4F885145E7AACC870CDE208E3A` (`2,657,280` bytes `win-x64`).
   - Cross-compiled outputs: `bin/axc-linux-x64` (`2,610,728` bytes), `bin/axc-macos-arm64` (`1,491,008` bytes).
3. **Full Regression Gate:** **`85/85`** [`tests/pass/*.ax`](tests/pass/) + **`42/42`** [`tests/fail_compile/*.ax`](tests/fail_compile/) + `--shield` / `--simd=scalar` / `-O3` / `-Os` / `wasm32` WASI suites must pass before promoting changes.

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
| `codegen_calls.ax` | Intrinsics (`ptr_read_*`, `ptr_write_*`, `buf_*`, `ibuf_*`, `str_eq`), 16-arg Win64/SysV `c_call_v` FFI, SIMD `math3d`, AI tensor/pool intrinsics |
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
  - `0` = `-O0` (unoptimized fast debug)
  - `1` = `-O1`
  - `2` = `-O2` (default balanced production)
  - `3` = `-O3` (aggressive inlining + unrolling + AVX2/NEON/SIMD128)
  - `4` = `-Os` / `-Oz` (minimum binary size; disables loop unrolling in `codegen_x86_64.ax`)
- **5 `AxIR` Passes (`run_axir_passes` in `ir_opt.ax`, single reusable `IntBuf` arena):**
  1. `ir_build_callgraph`: Whole-program BFS reachability (`DCE-0`) + exact call-site counts + method-target flags.
  2. `ir_pass_auto_inline`: Call-frequency-weighted bottom-up cost-model auto-inliner (`ccnt > 24 -> cost <= 3`, `ccnt > 8 -> cost <= 6`, `ccnt > 3 -> cost <= 10`, single-caller `ccnt == 1 -> cost <= 26`).
  3. `ir_pass_sroa_block`: Scalar Replacement of Aggregates (`SRoA`) for non-escaping 1..4-field scalar structs (`Complex`, `Rational`, `Vec3`, `Pair`).
  4. `ir_fold_gvn_block`: Shield-safe constant folding, SSA constant propagation, strength reduction (`x ** 2 -> x * x`, exact power-of-2 float reciprocal `x / 2.0 -> x * 0.5`), dead-branch pruning, and dominance-sound `GVN`/`CSE`.
  5. `ir_pass_licm_block`: Trap-free Loop-Invariant Code Motion hoisting pure invariant locals out of `while`/`for`.
  - **Capacity Invariant:** `ir_collect_muts_stmt` uses `32768`-slot declaration/mut buffers (`16,384` locals) to safely handle giant compiler functions like `emit_expr_ax`.
- **`MagicDiv` & `RCE` (`codegen_x86_64.ax`):**
  - `magic64_signed_div` lowers signed 64-bit `/` and `%` by any positive constant `1..2^62` (`x / 10`, `x % 1000000007`) to 4-cycle `IMUL` + `SAR`.
  - `cg.state[cg_fpromo_base(cg) + 140..143]` holds `RCE` state (`rce_iv_slot`, `rce_buf_slot1`, `rce_buf_slot2`, `last_nonneg_iv_slot`, `state_need = f_cnt + 432`), stripping per-iteration bounds checks on read-only `ibuf_get`/`buf_get` inside `0..len` loops.

---

## 4. Memory Model: Perceus 0-GC + 8-Class Slab Allocator

- **Owned Linear Types:** `ByteBuf`, `IntBuf`, `Table[T]`, `MatF64`, `CsrMat`, `BigInt`, `DataFrame`, `KvStore`, and any `struct` containing an owned field (`DynIntVec`, `StrVec`, `DynMap`, `StrMap`, `IntDeque`, `BitSet`, `Graph`, `UiDoc`, `RandomForest`, `GbdtModel`).
- **Scope Exit & Loop Ban (`E0203`):** Every owned variable MUST be consumed via `move` (`buf_free(move b)`, `mat_free(move m)`, `df_free(move df)`) or returned. Moving an outer owned variable inside a `while`/`for` loop is rejected (`E0203`), and `&T` references cannot be stored in structs or returned (`E0101`/`E0102`).
- **8-Class Slab Allocator (`codegen_runtime.ax`):** `64 B`, `128 B`, `256 B`, `512 B`, `1 KB`, `2 KB`, `4 KB`, `64 KB` (`data_off_mt_active = 0x104` skips `LOCK` on single-threaded paths; double-free canary at `[RDX - 24]`). Raw `mem_alloc_aligned` callers requiring zeroed memory MUST call `mem_set(ptr, 0, bytes)`.

---

## 5. x86-64 Codegen & AVX2 Register Conventions

- **Promoted Local GPRs (`pr = 1..10`):** `RBX`, `R12`, `R13`, `R14`, `R15`, `RSI`, `RDI`, `R10`, `R11`, `R8`.
  - **`RAX`, `RCX`, `RDX`, `R9` are NEVER assigned to promoted locals.**
- **Promoted Local `f64` XMMs (`fr = 1..8`):** Assigned to callee-saved `XMM6..XMM13` (Win64). `XMM0..XMM5` (`YMM0..YMM5`) are caller-saved volatile on both Win64 and SysV. Any kernel touching `YMM6..YMM15` MUST save/restore them around the loop and emit `VZEROUPPER` (`C5 F8 77`).
- **Active Vectorizers & Fastpaths:** `try_emit_fast_rec_fn_ax` (`n <= 7`), `try_emit_avx2_u8_sum_while_ax` (`64 B/iter` `VPSADBW`), `try_emit_avx2_for_range_ax` (`8×i64`), `try_emit_avx2_f64_dot_sum_while_ax` (`8×f64` `VFMADD231PD` / `VADDPD`), `try_emit_avx2_mandel_while_ax` (`4×f64`), `h_ai_gemm_f32` (`4×16` AVX2+FMA3), `h_str_eq` (`VPCMPEQB`), plus ARM64 NEON (`2×i64`) and WASM SIMD128 (`i64x2.add`).

---

## 6. `std/` 115-Module Ecosystem & Symbol Namespace Rules

Because `load_and_merge_program_v7` merges imported modules into a single flat namespace, **new modules MUST use module-prefixed helper names** (`la_*`, `num_*`, `prob_*`, `bi_*`, `rat_*`, `df_*`, `stats_*`, `ml_*`, `os_auth_*`, `auth_*`, `redis_*`, `kv_*`, `dbp_*`) to guarantee `0` symbol collisions when all 115 modules are imported together.

Key `v1.2.0` additions:
- **Math:** `linalg.ax`, `numeric.ax` (Reverse-Communication `BrentSolver`/`Rk4State`/`LbfgsState` + `Simplex`), `prob.ax`, `bigint.ax` (base-$10^9$ limbs).
- **Data Science:** `dataframe.ax` (CSV/JSONL/`AXDF` IPC), `stats.ax` (Welford/Quickselect/`OLS`/`Holt-Winters`), `ml.ax` (Flat-Arena `CartTree`/`RandomForest`/`GBDT`/`PCA`/`Lasso`/`KMeans++`/`DBSCAN`).
- **OS Auth & Security:** `os_auth.ax` (`std::ffi` Win32 `bcrypt`/`advapi32`/`crypt32` + Unix `libc` with graceful static fallback), `auth.ax` (RFC 9106 `Argon2id` `v=19`, `BLAKE2b`, `PBKDF2`, `HKDF`, `TOTP`, `PKCE`, `RBAC`).
- **Databases:** `redis.ax`, `kv_acid.ax`, `db_pool.ax`, plus `postgres.ax` (`SCRAM-SHA-256`) and `sqlite.ax` (`f64`/`blob`/`null`/`col_type`).

---

## 7. Critical Axon Syntax & Pitfalls (Never Forget!)

1. **Reserved Keywords:** NEVER name a variable `pass` (`tk_pass` -> `E0020`). Always use `and`, `or`, `not` (NEVER `&&`, `||`, `!`).
2. **Float Literals:** Write decimal floats (`0.000000000001` or `num_pow2_int(-40)`), NEVER scientific notation `1e-12` (`E0020`).
3. **Hex 64-bit Constants with Bit 63 Set:** Write `(0xbb67ae85 << 32) | 0x84caa73b` or negative signed `i64` rather than unsigned literals `>= 2^63` in expressions if MSB precision matters.
4. **If-Expressions:** `x := if cond { a } else { b }` requires `{ ... }` on BOTH branches; for chained expressions, write `else { if c2 { b } else { d } }` or use statement `if ... else if ...`.
5. **Error Unions (`T ! i64`):** Unwrap with `v := call() or return`, `v := call() or return -1`, or `v := call() or fallback_expr` (NEVER `or { block }`).
6. **Wrapping vs `--shield` Arithmetic:** Use `+%`, `-%`, `*%`, and `ushr64` for hashes, PRNGs, Argon2id/BLAKE2b, and modular wrap-around.
7. **Heap Strings from `StrVec`/`StrMap`:** When returning a slice backed by a mutable `StrVec` or `StrMap` (`svec_get`, `smap_get_str`) across mutations or moves, materialize an independent owned string via `"" + svec_get(...)`.
8. **Struct Construction & Call Sites:** Use `=` for named fields (`Point(x = 1, y = 2)`), and annotate `mut` and `move` explicitly at call sites.

---

## 8. Standard Verification Commands

```powershell
# 1. Fast static JSON check (< 35 ms)
.\bin\axc.exe check --json path/to/file.ax

# 2. Comprehensive v1.2.0 suite across -O2, -O3, -Os, --shield, and --simd=scalar
.\bin\axc.exe run tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe run --shield tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe run --simd=scalar tests/pass/54_v1_2_ds_math_auth_db_ir.ax

# 3. `axon-anything` porting harness (Analyze + Gate + Size Matrix)
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- analyze std/ml.ax
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- gate tests/pass/54_v1_2_ds_math_auth_db_ir.ax

# 4. Full regression sweep (92 pass + 46 fail_compile)
Get-ChildItem tests\pass\*.ax | ForEach-Object { .\bin\axc.exe check $_.FullName }
Get-ChildItem tests\fail_compile\*.ax | ForEach-Object { .\bin\axc.exe check $_.FullName }
```

---

## 9. Security Hardening & Compiler Soundness Ledger (`roadmap/axon-world-top-strategy`, Phases 1–6)

- **Branch & Verification Baseline (22 `compiler_ax/` modules, 147 `std/` modules):**
  - 3-stage deterministic bootstrap: `SHA256(s1) == SHA256(s2) == SHA256(s3) == 04B1A834FE6488507B3C3E18B0DECD9EAE05BE98D9C31EB560094339F3E8ECE8`.
  - Verified multi-OS binaries: `bin/axc.exe` (`MZ`), `bin/axc-linux-x64` (`\x7fELF`), `bin/axc-macos-arm64` (`\xcf\xfa\xed\xfe`).
  - Gate matrix: `46/46` `tests/fail_compile`, `92/92` `tests/pass` static checks, `30/30` runtime security/fuzz/hostile suites (`58`..`62` verified with `--shield`), `6/6` MCP red-team tests, `0` `safe-anything` findings across `418` files.
- **Completed Hardening Commits:**
  1. **Phase 1 (`4affc6c`):** Closed `tensor_ptr` `E0503` unsafe gap, all 5 `axpm` `E0504` capability sandbox bypasses + `# caps = ["all"]` smuggling, LSP `didSave` host file read, `pkg_mcp` CMDi/path traversal, HTTP smuggling, Auth/HKDF/Argon2id/TOTP/RBAC/JWT/SSRF/DoS bugs (`tests/pass/58_security_hardening_v2_hostile.ax`).
  2. **Phase 2 (`06d3f20`):** Bounded `parser.ax` `match` arms (`1024`)/OR-patterns (`256`)/bindings (`64`), restricted all 12 `.ax`-only MCP tools via `mcp_is_safe_ax_path` + `axon_eval` length/control-char cap, added single-resolution DNS-rebinding SSRF guards (`tcp_connect_public`, `socket_create_connection_public`, `net_host_resolves_public`, `sock_host_resolves_public`), hardened `redis.ax`/`kv_acid.ax`/`postgres.ax`/`mysql.ax`/`sqlite.ax`, and eliminated all remaining unchecked `ffi_alloc`/`mem_alloc_aligned` CWE-476 NULL derefs across `std/` (`tests/pass/59_security_phase2_hostile.ax`).
  3. **Phase 3 (`eee8385`):** Hardened `tls.ax` (NULL guards, WinHTTP TLS 1.2/1.3, 30s timeouts, `REDIRECT_POLICY_NEVER`), `grpc.ax` (`grpc_connect_public`, `:authority` validation, protobuf field-0 rejection, single-stream lock, response msg sanitization), `ws.ax` (reserved opcodes + overflow-safe length), `ai_serve.ax` (15s `SO_RCVTIMEO`/`SO_SNDTIMEO` anti-Slowloris + NUL/TE rejection), `csv.ax` (dynamic growth to 1M cells), `json_dom.ax` (serializer depth `<= 128`), `vllm.ax` (block leak fix) (`tests/pass/60_security_phase3_hostile.ax`).
  4. **Phase 4 (`5a60336`):** Added Linux `getrandom` & macOS `arc4random_buf` OS CSPRNG + zeroize to `uuid.ax` (securing `uuid_v4`/`uuid_v7`/MCP sessions on all 3 OSes), CSPRNG profile dirs + `ffi_cstr` NULL guards in `webview.ax`, `javascript:`/`vbscript:`/`data:text/html` `src` stripping in `html.ax`, `shutil.ax` NULL guard, `sec_oracle.ax` CSPRNG temp names (`tests/pass/61_security_phase4_hostile.ax`).
  5. **Phase 5 (`36777da`):** Fixed critical `-O2`/`-O3` silent miscompilation where `ir_opt.ax` folded `if const_bool` into `nk_block()` and `codegen_x86_64.ax` / `codegen_arm64_rv64.ax` dropped it; wired `nk_block()` across `emit_stmt_ax`, `emit_expr_ax`, `arm_emit_stmt`, `arm_emit_expr`, `sema_perceus.ax`, and `ir_opt.ax`; bounded `parse_enum_decl`, `generics.ax`, and `axpm_v2.ax` buffers (`tests/pass/62_security_phase5_compiler_hostile.ax` verified `-O0`/`-O2`/`-O3`/`--shield`).
  6. **Phase 6 (`410bf42`):** Replaced shell-interpolated `terminal.sendText` with zero-shell `vscode.ProcessExecution` + `vscode.workspace.isTrusted` gating in `editors/vscode-axon/src/extension.ts`, added strict CSP + disabled `#code=` auto-execution in `playground/index.html`, guarded `--uninstall`/`-Uninstall` root/home deletion in `install.sh`/`install.ps1` and semver `-Version` in `tools/package_dist.ps1`.
- **Mandatory Engineering Rules Learned:**
  - Any AST walker handling `nk_unsafe_block()` MUST also handle `nk_block()` (produced by `ir_opt.ax` dead-branch folding).
  - Cross-compilation uses space-separated `--target linux-x64` / `--target macos-arm64` (NEVER `--target=...`); always verify ELF/Mach-O magic bytes.
  - Every raw allocation (`ffi_alloc`, `mem_alloc_aligned`, `ffi_cstr`, `ffi_wstr`, `ffi_bytes_to_ptr`) MUST check `== 0` and clean up partial allocations on failure.
  - Never bump compiler/package version numbers unless explicitly requested by the user.
