# MEMORY.md — Persistent Architecture, Compiler, `AxIR`, Perceus, Perf & Security Reference (`axc` v1.2.1)

> Canonical engineering memory bank for **Humans** and **AI Coding Agents** working on the Axon compiler (`compiler_ax/`), standard library (`std/`), `axon-anything` porting suite, and native applications.

---

## 1. Golden Project Invariants

1. **100% Pure Axon Self-Hosting:** Every compiler pass ([`compiler_ax/`](../../compiler_ax/) — **`35` files, `101,603` LOC**) and standard library module ([`std/`](../../std/) — **`218` files (`168` core + `50` `std/py`), `133,810` LOC**) is written in pure `.ax` with zero C/C++/Rust/LLVM/Python runtime or build dependencies and **zero build/run temp garbage** (`0` `.o`/`.obj`/`target/` or leaked `.axon_run_*` files).
2. **Deterministic 3-Stage Bootstrap Gate (`axc v1.2.1`):** Any edit to `compiler_ax/*.ax` MUST pass:
   ```powershell
   .\bin\axc.exe build compiler_ax/main.ax -O2 -o _s1.exe
   .\_s1.exe build compiler_ax/main.ax -O2 --verify-ir -o _s2.exe
   .\_s2.exe build compiler_ax/main.ax -O2 -o _s3.exe
   ```
   - Verified `SHA256(_s2.exe) == SHA256(_s3.exe) == DA0430B5B84735BEC36BD3995A83B5D3045D61D26CF96A8D675EB0048B4C3F2D` (`2,516,992` bytes `win-x64`, commit `6297450`).
   - Cross-compiled & JIT artifacts: `bin/axc_jit.dll` (`1,399,296` bytes), `bin/axc-linux-x64` (`2,509,752` bytes), `bin/axc-macos-arm64` (`5,324,864` bytes).
3. **Full Regression Gate:** [`tests/pass/*.ax`](../../tests/pass/) (`146` suites; `146/146` static check, `137/146` headless runtime gate) + [`tests/fail_compile/*.ax`](../../tests/fail_compile/) (`147` suites; `147/147` rejected) + `--shield` / `--simd=scalar` / `-O3` / `-Os` / `wasm32` WASI suites must pass before promoting changes.

---

## 2. Compiler Architecture (`compiler_ax/` — 31 Modules)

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

## 6. `std/` 148-Module Ecosystem & Symbol Namespace Rules

Because `load_and_merge_program_v7` merges imported modules into a single flat namespace, **new modules MUST use module-prefixed helper names** (`la_*`, `num_*`, `prob_*`, `bi_*`, `rat_*`, `df_*`, `stats_*`, `ml_*`, `os_auth_*`, `auth_*`, `redis_*`, `kv_*`, `dbp_*`, `lumina_*`, `s3d_*`, `svg_*`, `js_vm_*`, `tw_*`, `ui_aot_*`) to guarantee `0` symbol collisions when modules are imported together.

Key `v1.2.1` additions:
- **Math:** `linalg.ax`, `numeric.ax` (Reverse-Communication `BrentSolver`/`Rk4State`/`LbfgsState` + `Simplex`), `prob.ax`, `bigint.ax` (base-$10^9$ limbs).
- **Data Science:** `dataframe.ax` (CSV/JSONL/`AXDF` IPC), `stats.ax` (Welford/Quickselect/`OLS`/`Holt-Winters`), `ml.ax` (Flat-Arena `CartTree`/`RandomForest`/`GBDT`/`PCA`/`Lasso`/`KMeans++`/`DBSCAN`).
- **OS Auth & Security:** `os_auth.ax` (`std::ffi` Win32 `bcrypt`/`advapi32`/`crypt32` + Unix `libc` with graceful static fallback), `auth.ax` (RFC 9106 `Argon2id` `v=19`, `BLAKE2b`, `PBKDF2`, `HKDF`, `TOTP`, `PKCE`, `RBAC`).
- **Databases:** `redis.ax`, `kv_acid.ax`, `db_pool.ax`, plus `postgres.ax` (`SCRAM-SHA-256`) and `sqlite.ax` (`f64`/`blob`/`null`/`col_type`).
- **Web UI / Chromium-Lite Engine:** 14-module pure-Axon HTML5/CSS3/Tailwind/ES6+/Canvas2D/SVG/3D/Direct2D stack (`25,771` LOC — see Section 7).

---

## 7. Lumina v2 / Axon Chromium-Lite Web UI & 3D Engine (`25,771` LOC)

### 7.1 Module Map (14 Pure-Axon Modules)

| Module | LOC | Responsibility |
| :--- | ---: | :--- |
| `std/html.ax` | 2,255 | HTML5 parser, DOM tree (cap `32,768` nodes), `dom_parse_fragment_into` (CWE-79 sanitized), live `attr_buf` compaction, `<select>`/`<option>`/`radio`/`range`/`password`/`<ul>`/`<ol>`/`<li>`/`<br>`, inline `<svg>` capture |
| `std/css.ax` | 3,829 | W3C CSS3 selector specificity & combinators (` `, `>`, `+`, `~`, `:nth-child`, `::before`/`::after`), `calc`/`clamp`, `@keyframes`, `@font-face`, scoped `--var` (`:root` -> selector -> ancestor -> inline), `border-dashed`/`dotted`, `text-shadow`, `overflow-x`, `divide-*`, `dark:` theme gating, `css_transition_lerp_style`, **114-slot `StyleCache`** |
| `std/ui_tailwind.ax` | 1,169 | Full Tailwind utility engine: theme-true `dark:`, negative margins `-m-*`/`-mt-*`/`-ml-*`, `divide-y/x/dashed/dotted/<color>`, `group` + `group-hover:*`, generalized `hover:*`/`focus:*`/`active:*`, `flex-row-reverse`/`col-reverse`, `order-*`, `overflow-x-*` |
| `std/ui_layout.ax` | 1,364 | Block/Flex/Grid/Real `<table>` (`thead`/`tbody`/`tr`/`th`/`td`/`colspan`), flex `order` + `row-reverse`/`column-reverse` + mirror `justify-content`, `<br>` + rich inline flow/wrapping, unitless `line-height` & `letter-spacing` width calibration |
| `std/ui_js_vm.ax` | 3,851 | Pure-Axon ES6+ VM (`break`/`continue`/`switch` fallthrough, braceless `if`/`else`/`for`/`while`, up to 16-param + default + `...rest`, `{...obj}` spread/shorthand, `Array.{sort,slice,splice,find,some,every}`, `String.{replace,replaceAll,slice,indexOf,lastIndexOf}`), W3C `Element`/`classList`/`style`/`addEventListener` + `event` object, full Canvas2D Path & Text (`beginPath`/`moveTo`/`lineTo`/`arc`/`fill`/`stroke`/`fillText`) |
| `std/ui.ax` | 1,346 | `UiApp` lifecycle, `<script>` auto-run + `onclick`/`onchange` -> `JsVm` + event bubbling, `<select>`/`radio`/`range`/`password` interaction, `ui_scroll_x_at`/`ui_node_scroll_x`, O(1) `StyleCache` `ui_hit_test` (with `acc_scroll_x`/`acc_scroll_y`), `ui_set_dark_mode` |
| `std/gui.ax` | 3,864 | Win32 + Direct2D + DirectWrite GPU presenter (`PhotonD2D`), backdrop blur, 4-corner PathGeometry, dashed/dotted borders, `text-shadow` halo, custom `line-height`/`letter-spacing`, per-node smooth CSS transitions (`d2d.has_active_trans`), HTML5 controls + list markers, 16-slot COM bitmap LRU cache (`d2d.surf_count <= 16`) |
| `std/ui_3d.ax` / `std/ui_svg.ax` / `std/ui_aot.ax` | 2,944 | PBR 3D `<canvas>` engine (bloom, ground shadows, procedural textures, OBJ, picking), inline SVG path rasterizer, signed AOT bundle packer/verifier |
| `std/lumina.ax` / `std/photon.ax` / `std/ui_render.ax` / `std/ui_js.ax` | 5,149 | Unified desktop app shell (`lumina_app`, `lumina_step`, theme sync), software fallback renderer, legacy colon-DSL bridge |

### 7.2 Critical UI/Web Invariants (DO NOT BREAK)

1. **`StyleCache` Stride = `114` (`std/css.ax`):** Bitmask `bm` lives at slot `113`. Adding any field to `ComputedStyle` MUST update `style_cache_stride()`, `style_cache_new`, `style_cache_write`, `style_cache_read`, `style_cache_build`, and matching single-load queries.
2. **Margin Sentinel = `-999999` (`std/css.ax`):** Unset per-side margins (`mar_top/right/bottom/left`) MUST use `-999999` (NEVER `-1`) so negative margins (`-m-*`, `margin-top: -16px`) work natively.
3. **`line_height` Encoding (`std/css.ax`, `std/ui_layout.ax`, `std/gui.ax`):** `> 0` = explicit px; `< 0` = unitless permille (`-1500` = `1.5×`); `0` = default `1.45×`. Always resolve through `_layout_eff_line_height(fz, lh)`.
4. **`<option value>` & `selected` Ordering (`std/html.ax`):** For `<option>`, store `value` in `extra_attrs` (so inner text remains the visible label in `dom_get_text`). `dom_get_attr(..., "value")` checks `extra_attrs` BEFORE falling back to `dom_get_text`. `is_selected` (`"1"`) and `opt_val_l` MUST run AFTER `_dom_capture_extra_attrs` (otherwise boolean `selected` gets overwritten to `"true"`).
5. **Rich Inline Flow Guard (`std/ui_layout.ax`):** For `style.display == 0` blocks, `has_inline_flow` activates ONLY when inline/text/`<br>` children exist AND zero block/flex/grid/table siblings exist (prevents mixing `<h2>` + `<span>` horizontally).
6. **`JsVal` Tag Table (`std/ui_js_vm.ax`):** `0=undef`, `1=null`, `2=bool`, `3=num`, `4=str`, `5=arr`, `6=obj`, `7=fn`, `8=DOM Element`, `9=DOMTokenList`, `10=CSSStyleDeclaration`, `11=CanvasRenderingContext2D`.
7. **Zero-Leak JS Arena Watermark (`std/ui_js_vm.ax`):** Save `vm.val_count` BEFORE `_jvm_eval_args_to_slots` and restore after `js_vm_call_fn_slots` so 500+ frame `rAF` loops leak `0` slots.
8. **Theme-True `dark:` (`std/css.ax`, `std/lumina.ax`):** `Stylesheet.dark_mode` defaults to `true`; `lumina_app(..., theme_id=1)` (Daylight) and `ui_set_dark_mode(mut app, false)` disable `dark:*`; ancestor `.dark`/`.light` classes override per subtree.
9. **Win64 COM Float-Arg ABI (`std/gui.ax`):** `ffi_call0..8` pass integer registers (`RCX/RDX/R8/R9`); float stack args use `ffi_call_arr`. Dashed/dotted borders & custom `line-height`/`letter-spacing`/`text-shadow` render via Direct2D `FillRoundedRectangle` & DirectWrite `DrawText` (zero float-register ABI risk, 100% layout parity).
10. **Anti-Crash / Anti-OOM / Security Guardrails (CWE-79 / 125 / 400 / 787 / 1321):** Hard caps on DOM nodes (`32,768`), recursion depth (`64`), JS execution fuel (`50,000`), COM surface LRU (`16`), prototype pollution block (`__proto__`/`constructor`), `createElement('script')` returns `-1`, `innerHTML` strips `<script>`/`on*`, `el.style.*` blocks `javascript:`/`url(` CSS injection.

### 7.3 UI/Web Verification Suites (`57`–`65`)

- `57_lumina_web3d_ultimate_suite.ax` — Lumina v2 unified shell + 3D viewport + SVG + bento/tilt cards.
- `58_phase1_css_layout_gpu_audit.ax` — W3C CSS3 specificity/combinators/`::before`/`::after`/`calc`/`clamp`/Grid/Direct2D.
- `59_phase2_es6_js_vm_dom_canvas_audit.ax` — ES6+ VM, `for..of`, `JSON`, `try/catch`, timers/rAF, `ctx.*` Canvas2D, CWE-1321/400.
- `60_phase3_fonts_3d_tex_aot_full_suite.ax` — `@font-face`, 3D textures/OBJ/picking/bloom, AOT bundle pack/verify.
- `61_ultra_perf_fidelity_deep_sec_audit.ax` — Zero-leak 500-frame rAF, `StyleCache` speed, deep XSS/SSRF/DoS security audit.
- `62_anti_crash_oom_ultra_speed_suite.ax` — Live `attr_buf` compaction, 16-slot Direct2D COM bitmap LRU eviction, hostile depth/size stress.
- `63_pkg1_w3c_js_dom_canvas2d_suite.ax` — `<script>`+`onclick`, W3C `Element`/`classList`/`style`/`addEventListener`+`event`, `break`/`continue`/`switch`/N-param/`{...obj}`/`Array.*`/`String.*`, Canvas2D path/arc/`fillText` pixel check.
- `64_pkg2_css3_layout_table_gpu_suite.ax` — `border-dashed`/`dotted`, `text-shadow`, `line-height`/`letter-spacing`, smooth `transition` GPU, flex `order`+`row/col-reverse`, `overflow-x`+hit-test, real `<table>`+`colspan`, scoped `--var`.
- `65_pkg3_html5_controls_tailwind_full_suite.ax` — `<select>`/`password`/`radio`/`range`/`ul`/`ol`/`li`/`<br>` rich inline, theme-true `dark:`, `-m-*`, `divide-*`, `group-hover:*`, generalized `hover:*`, Daylight GPU present.

---

## 8. Critical Axon Syntax & Pitfalls (Never Forget!)

1. **Reserved Keywords:** NEVER name a variable `pass` (`tk_pass` -> `E0020`). Always use `and`, `or`, `not` (NEVER `&&`, `||`, `!`).
2. **Float Literals:** Write decimal floats (`0.000000000001` or `num_pow2_int(-40)`), NEVER scientific notation `1e-12` (`E0020`).
3. **Hex 64-bit Constants with Bit 63 Set:** Write `(0xbb67ae85 << 32) | 0x84caa73b` or negative signed `i64` rather than unsigned literals `>= 2^63` in expressions if MSB precision matters.
4. **If-Expressions:** `x := if cond { a } else { b }` requires `{ ... }` on BOTH branches; avoid deeply nested `if` expressions with differing branch types (`E0401`) — use `mut x := ...` + statement `if`/`else if`.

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
5. **Error Unions (`T ! i64`):** Unwrap with `v := call() or return`, `v := call() or return -1`, or `v := call() or fallback_expr` (NEVER `or { block }`).
6. **Wrapping vs `--shield` Arithmetic:** Use `+%`, `-%`, `*%`, and `ushr64` for hashes, PRNGs, Argon2id/BLAKE2b, SWAR bit-hacks, and modular wrap-around.
7. **Heap Strings from `StrVec`/`StrMap`:** When returning a slice backed by a mutable `StrVec` or `StrMap` (`svec_get`, `smap_get_str`) across mutations or moves, materialize an independent owned string via `"" + svec_get(...)`.
8. **Struct Construction, `move`, & Raw Intrinsics:** Use `=` for named fields (`Point(x = 1, y = 2)`), annotate `mut` and `move` explicitly, compute error strings BEFORE `ui_app_free(move app)` (`E0201`), and pass 2 args to `ptr_read_u8(base_ptr, offset)` inside `unsafe { ... }` (`E0503`/`E0404`).
9. **Code-Gen Scripting Pitfall:** When patching `.ax` via Python scripts, ALWAYS use raw string literals (`r"""..."""`) so Axon escapes (`\"`, `\n`, `\r`) are not unescaped into `E0010` lexer errors.

---

## 9. Standard Verification Commands

```powershell
# 1. Fast static JSON check (< 35 ms)
.\bin\axc.exe check --json path/to/file.ax

# 2. Comprehensive v1.2.1 core, security & UI/Web verification suites
.\bin\axc.exe run tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe run --shield tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe run --simd=scalar tests/pass/54_v1_2_ds_math_auth_db_ir.ax
.\bin\axc.exe run tests/pass/63_pkg1_w3c_js_dom_canvas2d_suite.ax
.\bin\axc.exe run tests/pass/64_pkg2_css3_layout_table_gpu_suite.ax
.\bin\axc.exe run tests/pass/65_pkg3_html5_controls_tailwind_full_suite.ax

# 3. `axon-anything` v1.2.1 porting harness (8-Stage Zero-Drift, 10x-Speedup Pipeline)
#    Workflow: ISOLATE -> ANALYZE -> RECORD -> BRIDGE -> PORT -> VERIFY -> LIFT -> SEAL
#    Refs: .agents/skills/axon-anything/{SKILL.md, references/{stdlib_map_143,parity_and_semantics,perf_10x_playbook}.md}
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- analyze <source_dir_or_file>
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- gate path/to/ported.ax
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- diff oracle.txt path/to/ported.ax
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- bench path/to/ported.ax
.\bin\axc.exe run .agents/skills/axon-anything/scripts/axon_anything.ax -- speedup "<legacy_cmd>" path/to/ported.ax 5

# 4. Full regression sweep (`verify_gate` + `Alive2-lite` + `AxSmith` + `--strict-seh`)
.\bin\axc.exe run tools/verify_gate.ax -- --axc=bin/axc.exe --strict-seh
.\bin\axc.exe run tools/alive_check.ax
.\bin\axc.exe run tools/axsmith_fuzz.ax -- --axc=bin/axc.exe --count=100
```

---

## Compiler v4.0 Optimization Invariants (`compiler_performance_optimization_plan`)

- **New compiler modules (`compiler_ax/`):** Added `mir_core.ax`, `mc_cfg.ax` (cross-BB Liveness DSE, Dom-based `AvailNN`, Chaitin-Briggs `1..16` `disp8` slot coloring, backward imm32 store fold), `mc_peephole.ax` (16-reg tracker, redundant reload/store DSE, intra-BB BCE, hot-slot `disp8` swap), and `mc_relax.ax` (`O(k log k)` sparse branch relaxation, cold trap islands, chunked Safe ICF).
- **`ph_flags` bit layout (`mc_peephole.ax` / `mc_cfg.ax`):** `1` = BB leader, `2` = fixup/reloc record, `4` = unrecorded raw short jump span, `8` = valid insn boundary (present on all insns — use mask `54` or `55`, never include `8`), `16` = rewritten, `32` = pre-existing `br_del`, `64` = LIVE rewrite (`br_mov_rr` / `br_mov_u32` / `br_mov_m64_imm32`, never treat bit `64` as deleted).
- **`PassMode::Indirect` (`pmode_indir() = 4`):** `scan_promo_vars_ax` tags indirect struct params with `ok = 3` and promotes only into callee-saved GPRs; `emit_direct_fn_call` snapshots mutable local struct/value args if a later argument can mutate them.
- **`op_or()` vs Error-Union Unwrap:** Always guard boolean `op_or()` short-circuiting with `is_definitely_bool_expr_ax(cg, vars, lhs)`.
- **Per-function `cg.state[fb + 140..149]`:** `140=rce_iv`, `141=rce_bsl`, `142=rce_k_bound`, `143=nonneg_iv_sl`, `144=safe_ovf`, `145=has_drops/has_secret` (disables DSE & coloring when `has_secret != 0`), `146=stub_rel`/`far_traps`, `147=epil_rel`, `148=iv_bound_sl`, `149=iv_bound_cls`.

---

## Security Hardening & Compiler Soundness Ledger (`roadmap/axon-world-top-strategy`, Phases 1–6)

- **Hardening Summary (`compiler_ax/` & `std/`):**
  1. **Phase 1 (`4affc6c`):** Closed `tensor_ptr` `E0503` unsafe gap, all 5 `axpm` `E0504` capability sandbox bypasses + `# caps = ["all"]` smuggling, LSP `didSave` host file read, `pkg_mcp` CMDi/path traversal, HTTP smuggling, Auth/HKDF/Argon2id/TOTP/RBAC/JWT/SSRF/DoS bugs (`tests/pass/58_security_hardening_v2_hostile.ax`).
  2. **Phase 2 (`06d3f20`):** Bounded `parser.ax` `match` arms (`1024`)/OR-patterns (`256`)/bindings (`64`), restricted all 12 `.ax`-only MCP tools via `mcp_is_safe_ax_path` + `axon_eval` length/control-char cap, added single-resolution DNS-rebinding SSRF guards (`tcp_connect_public`, `socket_create_connection_public`, `net_host_resolves_public`, `sock_host_resolves_public`), hardened `redis.ax`/`kv_acid.ax`/`postgres.ax`/`mysql.ax`/`sqlite.ax`, and eliminated remaining unchecked `ffi_alloc`/`mem_alloc_aligned` CWE-476 NULL derefs across `std/` (`tests/pass/59_security_phase2_hostile.ax`).
  3. **Phase 3 (`eee8385`):** Hardened `tls.ax` (NULL guards, WinHTTP TLS 1.2/1.3, 30s timeouts, `REDIRECT_POLICY_NEVER`), `grpc.ax` (`grpc_connect_public`, `:authority` validation, protobuf field-0 rejection, single-stream lock, response msg sanitization), `ws.ax` (reserved opcodes + overflow-safe length), `ai_serve.ax` (15s `SO_RCVTIMEO`/`SO_SNDTIMEO` anti-Slowloris + NUL/TE rejection), `csv.ax` (dynamic growth to 1M cells), `json_dom.ax` (serializer depth `<= 128`), `vllm.ax` (block leak fix) (`tests/pass/60_security_phase3_hostile.ax`).
  4. **Phase 4 (`5a60336`):** Added Linux `getrandom` & macOS `arc4random_buf` OS CSPRNG + zeroize to `uuid.ax` (`uuid_v4`/`uuid_v7`/MCP sessions), CSPRNG profile dirs + `ffi_cstr` NULL guards in `webview.ax`, `javascript:`/`vbscript:`/`data:text/html` `src` stripping in `html.ax`, `shutil.ax` NULL guard, `sec_oracle.ax` CSPRNG temp names (`tests/pass/61_security_phase4_hostile.ax`).
  5. **Phase 5 (`36777da`):** Fixed `-O2`/`-O3` miscompilation where `ir_opt.ax` folded `if const_bool` into `nk_block()` and `codegen_x86_64.ax` / `codegen_arm64_rv64.ax` dropped it; wired `nk_block()` across `emit_stmt_ax`, `emit_expr_ax`, `arm_emit_stmt`, `arm_emit_expr`, `sema_perceus.ax`, and `ir_opt.ax`; bounded `parse_enum_decl`, `generics.ax`, and `axpm_v2.ax` buffers (`tests/pass/62_security_phase5_compiler_hostile.ax`).
  6. **Phase 6 (`410bf42`):** Replaced shell-interpolated `terminal.sendText` with zero-shell `vscode.ProcessExecution` + `vscode.workspace.isTrusted` gating in `editors/vscode-axon/src/extension.ts`, added strict CSP + disabled `#code=` auto-execution in `playground/index.html`, guarded `--uninstall`/`-Uninstall` root/home deletion in `install.sh`/`install.ps1` and semver `-Version` in `tools/package_dist.ps1`.
- **Mandatory Engineering Rules:**
  - Any AST walker handling `nk_unsafe_block()` MUST also handle `nk_block()` (produced by `ir_opt.ax` dead-branch folding).
  - Cross-compilation uses space-separated `--target linux-x64` / `--target macos-arm64` (never `--target=...`).
  - Every raw allocation (`ffi_alloc`, `mem_alloc_aligned`, `ffi_cstr`, `ffi_wstr`, `ffi_bytes_to_ptr`) MUST check `== 0` and clean up partial allocations on failure.


---

## WebAssembly 2.0 & Browser Engine Invariants (`feat/wasm-2.0`)

- **Targets & Flags:** `wasm32` (WASI Preview1 + SIMD128 + Bulk-Memory + On-Demand WASI), `wasm32-web` (`--target wasm32-web` zero-WASI Browser/Edge + typed JS ABI), `--wasm-threads` / `--threads` (`SharedArrayBuffer` shared `env.memory` + `0xFE` atomics), and `--emit-js` (ESM `.mjs` + `.d.ts` sidecars).
- **WASM Backend Modules (`compiler_ax/backend_wasm_rt.ax`, `compiler_ax/backend_gpu_wasm.ax`, `std/wasm.ax`):** `wc.state[224..255]` (`wst_owned_bits()`) 2048-bit owned-local tracking prevents double-free/alias drop; `wasm_emit_block_val` also handles `nk_block()` from `ir_opt` constant-branch folding.
- **Browser Demo Security (`docs/wasm-demo/`):** `app.js` uses `textContent`/`replaceChildren` DOM builders only (0 `.innerHTML` XSS sinks); `tests/wasm/run_all_wasm_tests.mjs` covers WASI Preview1, `wasm32-web`, SIMD128, and `--wasm-threads`.
