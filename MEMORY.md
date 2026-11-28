# MEMORY.md — Persistent Architecture, Compiler, `AxIR`, Perceus & Stdlib Reference (`axc` v1.2.0)

> Canonical engineering memory bank for **Humans** and **AI Coding Agents** working on the Axon compiler (`compiler_ax/`), standard library (`std/`), `axon-anything` porting suite, and native applications.

---

## 1. Golden Project Invariants

1. **100% Pure Axon Self-Hosting:** Every compiler pass ([`compiler_ax/`](compiler_ax/) — **`22` files, `51,879` LOC**) and standard library module ([`std/`](std/) — **`143` files, `81,151` LOC**) is written in pure `.ax` with zero C/C++/Rust/LLVM/Python runtime or build dependencies and **zero build/run temp garbage** (`0` `.o`/`.obj`/`target/` or leaked `.axon_run_*` files).
2. **Deterministic 3-Stage Bootstrap Gate:** Any edit to `compiler_ax/*.ax` MUST pass:
   ```powershell
   .\bin\axc.exe build compiler_ax/main.ax -O2 -o axc_s1.exe
   .\axc_s1.exe build compiler_ax/main.ax -O2 --verify-ir -o axc_s2.exe
   .\axc_s2.exe build compiler_ax/main.ax -O2 -o axc_s3.exe
   ```
   - Verified v4.0 (`cafbd5c`): `SHA256(bin/axc.exe) == SHA256(axc_s2.exe) == SHA256(axc_s3.exe) == 2321A420BB0573AB001C5D4E725B3EFA0214AA49EC3D2F7986B72F940C8477CA` (`1,727,488` bytes `win-x64 -O2`; `1,642,496` bytes `-Os --strip`; `1,634,280` bytes `linux-x64 -Os --strip`).
3. **Full Regression & Soundness Gate:** `verify_gate.exe` (`98/99` pass + `43/43` fail_compile, `--strict-seh` = `0` under-described), `--verify-ir` (`0 IR errors`), `tools/alive_check.ax` (`7/7` modes bit-exact), `tools/axsmith_fuzz.ax` (`500/500` = `3,000` differential runs), `14/14` examples, and `4/4` cross-targets (`linux-x64`, `linux-arm64`, `macos-arm64`, `wasm32`).

---

## 2. Compiler Architecture (`compiler_ax/` — 22 Modules)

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
| `codegen_x86_64.ax` | Function prolog/epilog, GPR/XMM promotion, `PassMode::Indirect` const-ref struct ABI, recursive short-circuit cond threading, `MagicDiv`, expanded `RCE`/`BCE` (`i+k`, `ibuf_set`), interval `JO` elim (`max_vb`), 2-sided/expr `CMOVcc`, AVX2+FMA3 vectorizers |
| `mc_peephole.ax` | Single-pass x86-64 machine peephole: 16-reg value tracker, redundant reload/store DSE, `br_mov_rr`/`br_mov_u32`/`br_mov_m64_imm32`, intra-BB redundant BCE (`CMP [RCX], imm8; JBE` & `CMP RDX, [RCX]; JAE`), fallback hot-slot `disp8` swap |
| `mc_cfg.ax` | Zero-alloc machine-level CFG dataflow engine: Cross-BB Liveness DSE (`15A`), single-pass `GenNN`/`KillNN` pure-bitvector Dominator `AvailNN` (`15B`), `O(m log m)` Chaitin-Briggs `1..16` `disp8` slot coloring (`15C`), backward `RAX` store-imm32 fold (`15D`) |
| `mc_relax.ax` | `O(k log k)` sparse prefix-sum iterative branch relaxation (`mc_map_off_sparse`), sparse cold trap-island layout (`mc_isl_map_sparse`) with `< 2` far-trap short-circuit, and chunked Safe ICF (`mc_icf_try_fold`) |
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

# 4. Full regression sweep (verify_gate + Alive2-lite + AxSmith)
.\bin\axc.exe run tools/verify_gate.ax -- --axc=bin/axc.exe
.\bin\axc.exe run tools/alive_check.ax
.\bin\axc.exe run tools/axsmith_fuzz.ax -- --axc=bin/axc.exe --count=100
```

---

## 9. Hyper-Impossible v4.0 Optimization Memory (`compiler_performance_optimization_plan`)

> **Branch:** `compiler_performance_optimization_plan` (isolated from `master @ be3058a`).
> **Plan & Scoreboard:** [`docs/HYPER_IMPOSSIBLE_OPTIMIZATION_PLAN_V4.md`](docs/HYPER_IMPOSSIBLE_OPTIMIZATION_PLAN_V4.md).

### Verified v4.0 Benchmark Progression (Same 51,879 LOC `compiler_ax/main.ax` Source)

| Version | Self-Compile `-O2` (median) | Win64 `-O2` | Win64 `-Os --strip` | `bench_30` `-O3` Size | `bench_30` Runtime |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `master @ be3058a` | `843 ms` | `3,102,720 B` | `3,118,592 B` | `1,116,160 B` | `136 ms` (`leaks=0`) |
| `v2.0 (Phase 6)` | `540 ms` | `2,558,976 B` (`-17.5%`) | `2,513,408 B` (`-19.4%`) | — | — |
| `v3.0 (Phase 12)` | `606 ms` | `2,167,296 B` (`-30.1%`) | `2,085,888 B` (`-33.1%`) | `872,960 B` (`-21.8%`) | `130 ms` (`leaks=0`) |
| **`v4.0 (Phase 18)`** | **`591 ms`** (`571 ms` best, `1.43x`) | **`1,727,488 B` (`-44.32%`)** | **`1,642,496 B` (`-47.33%`)** | **`722,432 B` (`-35.28%`)** | **`121 ms`** (`30/30` bit-exact) |

### Critical Low-Level Compiler Invariants (Never Violate!)

1. **`ph_flags` Bit Layout (`mc_peephole.ax` / `mc_cfg.ax`):**
   - `1` = jump target (BB leader), `2` = inside `recs[0..orig_k)` or active RIP fixup, `4` = inside unrecorded raw short jump span, **`8` = valid instruction start boundary (set on EVERY insn — NEVER include `8` in "unprotected" masks; use `54 = 2|4|16|32` or `55 = 1|2|4|16|32`!)**, `16` = modified by Pass 1/2/CFG/4, `32` = pre-existing `br_del`, **`64` = LIVE non-empty rewrite (`br_mov_rr`, `br_mov_u32`, `br_mov_m64_imm32` — NEVER treat `(fl & 64) != 0` as deleted!)**.
2. **`PassMode::Indirect` (`tokens_ast.ax` / `codegen_x86_64.ax` / `codegen_calls.ax`):**
   - `pmode_indir() = 4` (never `3`, which is `pmode_isolated()`).
   - `scan_promo_vars_ax` uses distinct candidate tag `ok = 3` for indirect struct params (so `scan_infer_int_bool` never mis-infers struct copies as `i64`); promotes into callee-saved GPRs only.
   - `emit_direct_fn_call` snapshots mutable local struct/value args whenever a later arg can mutate them (preserving left-to-right eval order).
3. **Error-Union `op_or()` Overloading (`codegen_x86_64.ax`):**
   - `a or b` is BOTH boolean `or` AND `T ! i64` (`ty_tag == 13`) fallback unwrap. Always guard boolean `op_or()` short-circuiting with `is_definitely_bool_expr_ax(cg, vars, lhs)`.
4. **`cg.state[fb + 140..149]` Per-Function Codegen Slots (`codegen_x86_64.ax`):**
   - `140 = rce_iv`, `141 = rce_bsl`, `142 = rce_k_bound`, `143 = nonneg_iv_sl`, `144 = safe_ovf` (`> 0` AST node id, or `< 0` negated `iv_slot` for multi-inc bounded loops), `145 = has_drops/has_secret`, `146 = stub_rel` (reused as `far_traps` count after `mc_relax_fn` to short-circuit `mc_insert_trap_islands_fn`), `147 = epil_rel`, `148 = iv_bound_sl`, `149 = iv_bound_cls`.
5. **CFG `15D` & `@secret` Ordering (`mc_cfg.ax` / `mc_peephole.ax`):**
   - `has_secret != 0` disables all DSE and slot coloring (`@secret` zeroing never elided).
   - `15D` only runs when `colored_flag != 0 or max_slot <= 16` so `mc_peephole.ax` fallback frequency swap (e.g., `has_secret == 1` with `max_slot > 16`) uses Pass 4A after swap.
   - Do NOT fold `XOR EAX, EAX; MOV [RBP+d], RAX` (`6B/9B`) into `MOV QWORD [RBP+d], 0` (`8B/11B`) — it is 2B larger.
6. **v4.0 Commit Trail:** `fdc803e` (P13 Indirect ABI) -> `2896406` (P14 Short-circuit cond) -> `d0cc375` (P15 `mc_cfg.ax`) -> `d2e4a71` (P16 RCE/BCE/JO/CMOVcc) -> `3253b05` (P17 Sparse `O(k log k)` relax & speed) -> `cafbd5c` (P18 Certification & promoted `bin/axc.exe`).

