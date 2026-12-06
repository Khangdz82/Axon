# MEMORY.md — Persistent Architecture, Compiler, `VynIR`/`VynMIR`, Perceus, Perf & Security Reference (`vync` v1.2.4)

> Canonical engineering memory bank for **Humans** and **AI Coding Agents** working on the Vyn compiler (`compiler/`), standard library (`std/`), `vyn-anything` porting suite, Lumina v4 UI, WebAssembly 3.0 Studio, and native applications.

---

## 1. Golden Project Invariants (`vync v1.2.4`)

1. **100% Pure Vyn Self-Hosting & Zero Legacy Brand Drift:**
   - Every compiler module ([`compiler/`](../../compiler/) — **`76` files, `126,488` LOC**, every file `<= 4,601` LOC, organized in **9 layered subsystems**) and standard library module ([`std/`](../../std/) — **`230` files: `180` core `std/*.vyn` [`135,567` LOC] + `50` `std/py/*.vyn` [`19,447` LOC] = `155,014` LOC**) is 100% pure `.vyn` with zero LLVM/GCC/Clang/MSVC/Python/Node runtime or build dependencies and **zero build/run temp garbage**.
   - **Zero Legacy Brand Lock:** Enforced permanently by `tools/check_repo_hygiene.py` (`check_no_legacy_brand`) — `0` legacy brand tokens across tracked filenames, source/docs, `bin/vync*`, and `docs/wasm-demo/dist/*`. Canonical repo URL: `https://github.com/Khangdz82/Vyn`, Live Studio: `https://khangdz82.github.io/Vyn/`.
2. **Deterministic 3-Stage Bootstrap Gate (`vync v1.2.4`):** Any edit to `compiler/**/*.vyn` MUST pass:
   ```powershell
   .\bin\vync.exe build compiler/main.vyn -Os -o _s1.exe
   .\_s1.exe build compiler/main.vyn -Os --verify-ir -o _s2.exe
   .\_s2.exe build compiler/main.vyn -Os -o _s3.exe
   ```
   - Verified `SHA256(_s2.exe) == SHA256(_s3.exe) == SHA256(bin/vync.exe) = 27F8CA5CE9331216368D85095DCF1916C972926B9C7D9EF4D95A824C8C1A0672` (`2,322,944` B `win-x64`, `2,027` units, `0 S1` across `2,064` Win64 SEH `RUNTIME_FUNCTION`s).
   - Cross-compiled & JIT artifacts:
     - `bin/vync-linux-x64`: `2,321,064` B (`SHA256=034753AFE3F8E978CE9135AC700D3DC6171BB1EB9FC9E899BBB5259C99CCACBD`)
     - `bin/vync-macos-arm64`: `2,790,752` B (`SHA256=8AF3FDFEAF9A6CD07695C0DA796F7818A894D5FAE476737E688069D23B038E56`)
     - `bin/vync_jit.dll`: `1,502,720` B (`SHA256=021DB1A8CF29375BD8FB284775FD4CAC7D6CD8F67973BB029D1D83F7958ABF5A`, `0 S1` across `1,378` SEH `RUNTIME_FUNCTION`s)
3. **Full Regression & Verification Gate:**
   - [`tests/pass/*.vyn`](../../tests/pass/): **`186 / 186`** pass (`vync check` + `verify_gate.vyn -- --all`).
   - [`tests/fail_compile/*.vyn`](../../tests/fail_compile/): **`185 / 185`** rejected (`0` unexpected pass).
   - [`tests/wasm/run_all_wasm_tests.mjs`](../../tests/wasm/run_all_wasm_tests.mjs): **`163 / 163`** WebAssembly 3.0 suites (`vync.wasm` `780,767` B + Relaxed SIMD + Tail Calls + WIT + SharedArrayBuffer threads + 157 portable stdlib/test suites).
   - Formal & differential gates: `tools/alive_check.vyn`, `tools/vynsmith_fuzz.vyn` (`20/20 × 6` configs), `--strict-seh`, `--shield`, `--simd=scalar`, `-O0`/`-O2`/`-O3`/`-Os`, `python tools/check_repo_hygiene.py`, `python tools/migrate_to_vyn.py --verify`.

---

## 2. Layered Compiler Architecture (`compiler/` — 76 Files, 9 Subsystems)

| Subsystem | Files | Key Modules & Responsibilities |
| :--- | ---: | :--- |
| **Root Driver** | 1 | `main.vyn` — CLI (`check`, `run`, `build`, `test`, `fmt`, `doc`, `lsp`, `repl`, `mcp`, `hot-compile`, `targets`, `init/add/remove/audit`), exact import-graph pre-sizer, `--` runtime arg forwarding, auto-cleaned temp `.exe`, `.map` emitter |
| **`frontend/`** | 10 | `ast.vyn` (lossless 32-bit `ty_wrap`/`ty_unwrap`), `lexer.vyn`, `parser.vyn` / `parser_expr.vyn` / `parser_stmt.vyn` (max depth `256` -> `E0020`, bounded `match` arms `1024`), `syntax_v2.vyn` (Flow syntax), `polyglot_lower.vyn`, `c_import.vyn`, `comptime.vyn` (`E0604`), `diagnostics.vyn` (`E0001..E0727`, `--json`) |
| **`sema/`** | 9 | `types.vyn`, `expr_check.vyn`, `generics.vyn`, `perceus.vyn` (`E0201`–`E0205`, `&T` escape `E0101`–`E0102`, `E0301`), `effects.vyn` (`E0501` caps, `E0502` taint, `E0503` unsafe, `E0504` pkg sandbox, `E0601` `@no_alloc`, `E0602` shapes), `effect_lower.vyn`, `smt.vyn`, `typestate.vyn`, `pass_registry.vyn` |
| **`middle/`** | 11 | `vynir_opt.vyn` (`DCE-0`, freq-weighted bottom-up inliner, `SRoA`, shield-safe `ConstProp`/`GVN`/`CSE`, dead-branch folding, trap-free `LICM`), `mir.vyn` (Flat-Arena CFG + Block-Arg SSA `VynMIR` + `--verify-ir`), `mir_opt.vyn`, `mir_egraph.vyn` (`4096`-slot E-Graph), `mir_regalloc.vyn` (Linear-Scan RegAlloc v2), `autodiff_{fwd,rev,gpu}.vyn`, `async_sm.vyn`, `multiversion.vyn`, `pgo_bolt.vyn` |
| **`codegen/`** | 20 | `x86_asm.vyn` (`data_off_slab_lock=0x200`, `data_off_mt_active=0x204`), `runtime_core.vyn` (15-class O(1) slab up to 2 MB + `--shield` Zero-on-Free + Safe-Linking + PIE stack backtrace), `runtime_ai_simd.vyn` (Dekker physical-core AI pool + 2D-sharded `KC=48` 2x-unrolled FMA3 GEMM + fast `h_buf_fill_u32`), `intrinsics_{core,domain}.vyn`, `calls.vyn`, `x86_64/{driver,expr,stmt,reg_scan,loops_opt,loops_simd}.vyn`, `mc_{cfg,peephole,relax}.vyn`, `mir_{x86_64,arm64}.vyn`, `arm64*.vyn`, `rv64.vyn` |
| **`backend/`** | 10 | `wasm.vyn` / `wasm_runtime.vyn` / `wasm_opt.vyn` / `wasm_selfhost.vyn` (WASM 3.0 `Relaxed SIMD`, `Tail Calls`, `0xFE` Atomics, `--emit-js`, `--emit-wit`, `vync.wasm`), `gpu_abi_gate.vyn` (`@repr(std430)`), `gpu_spirv*.vyn` (Vulkan 1.3), `gpu_ptx.vyn`, `gpu_metal_wgsl.vyn`, `gpu_tile.vyn` |
| **`linker/`** | 3 | `pe.vyn` (Win64 `PE32+` `.exe`/`.dll`/`.pyd`, `.idata`, `.edata`, `.pdata` SEH, strict `W^X`, `CETCOMPAT`), `unix_bare.vyn` (Linux Static-PIE `ELF64`, macOS `Mach-O 64` 16 KB aligned + native `LC_CODE_SIGNATURE` with `cd_id_len=5` `"vync\0"`, Multiboot2), `debug_info.vyn` (`DWARF5`/`PDB`) |
| **`jit/`** | 4 | `core.vyn` (15-class slab drain in `jit_wx_free_slab`, `W^X` JIT), `dll_api.vyn` (`bin/vync_jit.dll`), `hot_swap.vyn`, `merkle_cache.vyn` |
| **`security/`** | 3 | `sha256.vyn` (FIPS 180-4), `supply_chain.vyn` (Lockfile v2, CycloneDX v1.5 SBOM), `attest.vyn` (Ed25519 SLSA-4 attestation `E0726`–`E0727`) |
| **`tooling/`** | 4 | `vynpm.vyn` (`vyn.toml`/`vyn.lock`), `pkg_mcp.vyn` (18-tool JSON-RPC MCP server + `vync fmt`/`doc`/`advise`), `lsp_doc.vyn` (semantic LSP), `span_patch.vyn` (`vync hot-compile`) |

---

## 3. Optimization Pipeline, Memory Model & Wave 8 Speed Invariants

### 3.1 `VynIR` / `VynMIR` / Machine-Code Pipeline
- **Flags (`sym[35]`):** `0 = -O0`, `1 = -O1`, `2 = -O2`, `3 = -O3` (default hardened `VynMIR` + E-Graph + Linear-Scan RegAlloc v2 + AVX2/NEON/SIMD128 + polyhedral L1D tiling + GEMM microkernels), `4 = -Os` / `-Oz` (compact size, no loop unrolling).
- **`VynIR` (`vynir_opt.vyn`):** `DCE-0` BFS reachability -> frequency-weighted bottom-up inliner -> `SRoA` (1..4 scalar structs) -> Shield-safe `ConstProp`/`GVN`/`CSE`/dead-branch fold (`nk_block()`) -> trap-free `LICM`. Capacity invariant: `ir_collect_muts_stmt` uses `32768`-slot tables.
- **`mc_peephole.vyn` & `mc_cfg.vyn` `ph_flags` bits:** `1`=BB leader, `2`=fixup/reloc, `4`=raw short jump span, `8`=valid insn boundary (never include `8` in hazard mask — use `54`/`55`), `16`=rewritten, `32`=pre-existing `br_del`, `64`=LIVE rewrite (`br_mov_*`, never treat bit `64` as deleted).
- **Per-function `cg.state[fb + 140..149]`:** `140=rce_iv`, `141=rce_bsl`, `142=rce_k_bound`, `143=nonneg_iv_sl`, `144=safe_ovf`, `145=has_drops/has_secret` (disables DSE & coloring when `has_secret != 0`), `146=stub_rel`/`far_traps`, `147=epil_rel`, `148=iv_bound_sl`, `149=iv_bound_cls`.

### 3.2 Memory Model: Perceus 0-GC + 15-Class 2 MB O(1) Slab Allocator
- **Owned Linear Types:** `ByteBuf`, `IntBuf`, `Table[T]`, `MatF64`, `CsrMat`, `BigInt`, `DataFrame`, `KvStore`, and any `struct` holding an owned field (`DynIntVec`, `StrVec`, `DynMap`, `StrMap`, `IntDeque`, `BitSet`, `Graph`, `UiDoc`, `RandomForest`, `GbdtModel`, `Rng`). Must be moved/freed on every exit path; outer moves inside loops fail `E0203`; `&T` cannot escape (`E0101`/`E0102`).
- **15-Class O(1) Slab Freelist (`x86_asm.vyn`, `runtime_core.vyn`, `jit/core.vyn`):**
  - Classes `0..14`: `64 B`, `128 B`, `256 B`, `512 B`, `1 KB`, `2 KB`, `4 KB`, `8 KB`, `16 KB`, `32 KB`, `64 KB`, `128 KB`, `256 KB`, `512 KB`, `2 MB`.
  - Adaptive cache cap: `64` entries for classes `<= 64 KB`, `2` entries for `128 KB..2 MB` (prevents RSS bloat while eliminating `VirtualAlloc`/`HeapAlloc` syscalls in `conv2d` im2col scratch buffers).
  - `.data` offsets: `data_off_slab_lock = 0x200`, `data_off_mt_active = 0x204` (skips `LOCK` when single-threaded). Preserves `--shield` Zero-on-Free, Safe-Linking XOR obf, and double-free/UAF canary traps (`[RDX - 24]`).
  - `jit_wx_free_slab` in `compiler/jit/core.vyn` drains all 15 classes cleanly.

### 3.3 x86-64 Register & Wave 8 Speed Invariants (58/58 Sweep)
- **Promoted GPRs (`pr = 1..10`):** `RBX`, `R12`, `R13`, `R14`, `R15`, `RSI`, `RDI`, `R10`, `R11`, `R8` (`RAX`, `RCX`, `RDX`, `R9` NEVER promoted).
- **Promoted `f64` XMMs (`fr = 1..8`):** Win64 callee-saved `XMM6..XMM13`. `YMM0..YMM5` are caller-saved volatile on Win64 & SysV; any kernel touching `YMM6..YMM15` MUST save/restore and emit `VZEROUPPER` (`C5 F8 77`).
- **Wave 8 Verified Hot-Path Kernels (`compiler/` + `std/`):**
  1. **16-wide 4-Accumulator AVX2+FMA3 `f64` Vectorizer (`loops_opt.vyn`):** Uses volatile `YMM0..YMM5` (`4×4 f64/iter`) with zero callee-save spills -> cuts `math.fsum` / `f64` dot-sum latency nearly in half (`1.95 ms -> 1.02 ms`).
  2. **Dekker-Safe Physical-Core AI Thread Pool (`runtime_ai_simd.vyn`):** Sizes workers to physical cores (`threads >> 1` when `> 4`) + adaptive `4096 PAUSE` spin-wait before OS wake -> eliminates SMT/OS convoy spikes.
  3. **Smart 2D-Sharded `KC=48` 2x-Unrolled AVX2+FMA3 GEMM (`runtime_ai_simd.vyn`) + Slab-Backed `im2col` (`std/py/torch_nn.vyn`):** `buf_new` 64B-aligned scratch hits the 2 MB slab -> `torch.nn.functional.conv2d` drops `7.82 ms -> 1.88 ms` (**beating multi-threaded Intel oneDNN C++ JIT `2.16 ms`!**).
  4. **64-bit Short-Span `h_buf_fill_u32` (`runtime_ai_simd.vyn`):** Avoids `REP STOSD` startup penalty on short UI/tile spans (`B21` `0.41 ms -> 0.20 ms`).
  5. **Zero-Scan CSS Theme SSC (`std/css.vyn`) + AVX2 `str_find_byte` Quote-Jump HTML Parser (`std/html.vyn`):** Single `mem_set` SSC init + top-down `_css_node_dark_state` + AVX2 tag-end scan -> `B11` HTML5 DOM+CSS+Flexbox drops `8.09 ms -> 5.16 ms` (**beating C MSVC `6.24 ms`, achieving 30/30 on `suite_30`!**).
  6. **True-Leaf DDA Raycaster (`std/game2d.vyn`):** `g2_raycast_grid_dda` keeps cold OOB path inlined with zero call spills.
  7. **DO NOT Manually Unroll AXPY (`std/linalg.vyn`):** Keep canonical sequential `j += 1` `f64` loops so `loops_opt.vyn` auto-vectorizes to FMA3 (`VFMADD231PD`).

---

## 4. Live Verified `v1.2.4` Benchmarks (Intel i5-10400F, Windows 10 x64)

| Suite | Result | Headline Speedup | Notes |
| :--- | :--- | :--- | :--- |
| **`fair_suite`** (9 langs, `n=7`) | **6/6 vs C++20**, **5/6 vs Rust** (`splitmix` 0.99x) | **`6.01x` / `5.04x`** vs C++20 · **`3.06x` / `2.47x`** vs Rust | `-O3` `22.5 KB` (`17.5 ms` build); `-Os --strip` `12.0 KB` (`1.52x`/`1.06x` vs Rust `-O3`) |
| **`suite_hard`** (7 langs, `n=5`) | **6/6 vs C & Rust** | **`3.16x`** vs C · **`2.63x`** vs Rust | `19.5 KB`, `6 ms` build; `nbody` `1.95 ms`, `matmul64` `0.27 ms`, `hashmap` `3.22 ms` |
| **`suite_30`** (vs C MSVC) | **`30 / 30` SWEEP** | **`20.50x`** aggregate · **`9.92x`** GeoMean | `70.69 ms` vs `1,449.07 ms`; `B11` `5.16 ms` vs `6.24 ms` (`1.21x`); `leaks = 0` |
| **`py50_bench`** (vs Python 3.11) | **`16 / 16` SWEEP** | **`24.27x`** GeoMean · **`26.91x`** Median · **`2,429.4x`** Peak | Beats all 10 compiled C/C++/Cython/oneDNN extensions incl. `conv2d` (`1.88 ms` vs `2.16 ms`, `EXACT`) |

Full tables & JSON links: [`benchmarks/BENCHMARK_REPORT.md`](../../benchmarks/BENCHMARK_REPORT.md) · [`docs/specs/PY50_BENCHMARK_REPORT.md`](../specs/PY50_BENCHMARK_REPORT.md).

---

## 5. `std/` 230-Module Ecosystem & Symbol Namespace Rules

Because module merging uses a flat namespace, **every new module MUST prefix helpers** (`la_*`, `num_*`, `prob_*`, `bi_*`, `rat_*`, `df_*`, `stats_*`, `ml_*`, `os_auth_*`, `auth_*`, `redis_*`, `kv_*`, `dbp_*`, `lumina_*`, `s3d_*`, `svg_*`, `js_vm_*`, `tw_*`, `ui_aot_*`, `sec_*`, `swm_*`, `bt_*`, `ry_*`).

### Critical Lumina v4 / Chromium-Lite Web UI Invariants (`std/lumina.vyn`, `std/css.vyn`, `std/html.vyn`, `std/ui_*.vyn`, `std/gui.vyn`)
1. **`StyleCache` Stride = `114` (`std/css.vyn`):** Bitmask `bm` lives at slot `113`. Adding any `ComputedStyle` field MUST update all `style_cache_*` functions.
2. **Margin Sentinel = `-999999` (`std/css.vyn`):** Never `-1` (preserves negative margins `-m-*`).
3. **`line_height` Encoding:** `> 0` = px, `< 0` = unitless permille (`-1500` = `1.5×`), `0` = `1.45×`. Always resolve via `_layout_eff_line_height(fz, lh)`.
4. **`<option value>` & `selected` (`std/html.vyn`):** Store `value` in `extra_attrs`; `is_selected`/`opt_val_l` MUST run AFTER `_dom_capture_extra_attrs`.
5. **Inline Invoke Prefix (`std/ui_js.vyn`):** `"vyn.invoke("` = `11` bytes, `"window.vynInvoke("` = `17` bytes.
6. **Zero-Leak JS Arena Watermark (`std/ui_js_vm.vyn`):** Save `vm.val_count` BEFORE `_jvm_eval_args_to_slots` and restore after `js_vm_call_fn_slots` (`0` leaks over 500+ rAF frames).
7. **Lumina v4 Pit-of-Success & `lumina_verify`:** Build desktop apps with `lumina_workspace`, `"cmd:arg"` shorthand, `lumina_switch_view`, `lumina_switch_theme`, `lumina_toast`, `lumina_modal_*`, `lumina_table`, 12 WCAG-AA themes, 66 Lucide icons, and MUST pass **`lumina_verify`** (7 viewports `390..1920px` × 22 detectors incl. `E_DUPLICATE_ID`, `E_BAD_EVENT_HANDLER`).
8. **Anti-Crash / XSS Caps:** DOM `32,768` nodes, recursion `64`, JS fuel `50,000`, Direct2D COM surface LRU `16`, blocks `__proto__`/`constructor`/`createElement('script')`/`javascript:`/`vbscript:`/`data:text/html`.

---

## 6. WebAssembly 3.0 & Browser Engine Invariants (`compiler/backend/wasm*.vyn`, `docs/wasm-demo/`)

- **Targets & Flags:** `wasm32` (WASI Preview1 + SIMD128 + Bulk-Memory), `wasm32-web` (zero-WASI Browser/Edge + typed JS ABI), `--wasm-3` (`Relaxed SIMD` + `0x12`/`0x13` Tail Calls), `--wasm-threads` (`SharedArrayBuffer` shared `env.memory` + `0xFE` atomics), `--emit-js` (`.mjs` + `.d.ts`), `--emit-wit` (W3C Component Model `.wit`).
- **Self-Hosted Browser Compiler (`docs/wasm-demo/dist/`):** `vync.wasm` (`780,767` B), `vyn_studio.wasm` (`21,950` B), `vyn_studio_os.wasm` (`21,353` B), `vyn_studio_scalar.wasm` (`20,321` B), `vyn_threads.wasm` (`2,666` B) + `.mjs`/`.d.ts`/`.wit` — **13/13 artifacts verified `0` legacy brand bytes**, rebuilt via `docs/wasm-demo/build.ps1`.
- **Owned-Local Tracking:** `wc.state[224..255]` (`wst_owned_bits()`) 2048-bit mask prevents double-free/alias drop; `wasm_emit_block_val` handles `nk_block()` from `vynir_opt` dead-branch folding.
- **Browser Demo Security:** `docs/wasm-demo/app.js` uses `textContent`/`replaceChildren` only (`0` `.innerHTML` XSS sinks); `playground/index.html` enforces strict CSP with `#code=` auto-exec disabled.

---

## 7. Security Hardening & Compiler Soundness Ledger (NEVER Regress)

1. **Compiler & AST Soundness:**
   - Any AST walker handling `nk_unsafe_block()` MUST also handle `nk_block()` (emitted by `vynir_opt.vyn` dead-branch folding).
   - Guard boolean `op_or()` short-circuiting with `is_definitely_bool_expr_ax(cg, vars, lhs)`.
   - `PassMode::Indirect` (`pmode_indir() = 4`): promote indirect struct params only to callee-saved GPRs; snapshot mutable args in `emit_direct_fn_call`.
   - `compiler/linker/unix_bare.vyn`: Mach-O ad-hoc `LC_CODE_SIGNATURE` CodeDirectory uses `cd_id_len = 5` for `"vync\0"`.
   - `compiler/backend/gpu_spirv_simd.vyn`: always derive default kernel name length dynamically via `str_len("vyn_gpu_kernel")` (never hardcode byte length).
   - Cross-compile uses space-separated `--target linux-x64` / `--target macos-arm64` (never `--target=...`).
2. **Stdlib Security Guards:**
   - `std/http.vyn` (CWE-444): strict `\r\n\r\n`, reject bare-LF/obs-fold/TE+CL/duplicate CL, validate header names and `0 <= cl_val <= n - body_start`.
   - `std/redis.vyn` (CWE-190/400): `_redis_parse_i64_checked`, `64 MB` bulk cap, `524,288` array cap, depth `64`.
   - `std/db_pool.vyn` (CWE-89): `_sqlb_cols_ok` identifier check + auto-growing `SqlBuilder`.
   - `std/net.vyn` / `std/socket.vyn` / `std/tls.vyn` / `std/grpc.vyn`: single-resolution DNS-rebinding SSRF guards (`*_public`), WinHTTP TLS 1.2/1.3, 30s timeouts, `REDIRECT_POLICY_NEVER`, `ai_serve.vyn` 15s anti-Slowloris timeouts.
   - `std/uuid.vyn` / `std/os_auth.vyn` / `std/webview.vyn` / `std/sec_oracle.vyn`: OS CSPRNG (`BCryptGenRandom`/`getrandom`/`arc4random_buf`) + zeroize + POSIX shell metacharacter guards.
   - **Raw Allocation Null Checks (CWE-476):** Every `ffi_alloc`/`mem_alloc_aligned`/`ffi_cstr`/`ffi_wstr` MUST check `== 0` before writing and free partial allocs on failure.
   - **Constant-Time Crypto:** Always preserve `ct_eq_str` and constant-time MAC/JWT/Argon2id/TOTP comparisons.
   - **IDE & Installer Hardening:** `editors/vscode-vyn` uses zero-shell `vscode.ProcessExecution` + `workspace.isTrusted`; `install.sh`/`install.ps1` guard root/home deletion and verify `SHA256SUMS.txt`.

---

## 8. Critical Vyn Syntax & Agent Pitfalls

1. **Boolean & Reserved Keywords:** Use `and`, `or`, `not` (NEVER `&&`, `||`, `!`). NEVER name an identifier `pass` (`E0020`).
2. **Float Literals:** Decimal only (`0.000000000001` or `num_pow2_int(-40)`), NEVER scientific notation `1e-12` (`E0020`).
3. **Error Unions (`T ! i64`):** Unwrap via `or return`, `or return -1`, or `or fallback_expr` (NEVER `or { block }`).
4. **Wrapping Math (`--shield`):** Use `+%`, `-%`, `*%`, `ushr64` for hashes/PRNGs/SWAR/bit-hacks.
5. **Owned Slices from `StrVec`/`StrMap`:** Materialize independent strings via `"" + svec_get(...)` across mutations/moves.
6. **Struct & Raw Intrinsics:** Named args use `=` (`Point(x = 1, y = 2)`); pass `mut`/`move` explicitly; compute error strings BEFORE `*_free(move x)` (`E0201`); `ptr_read_u8(base, off)` takes 2 args inside `unsafe { ... }` (`E0503`).
7. **Python Patching Pitfall:** Use raw strings (`r"""..."""`) when generating `.vyn` escapes so `\"`/`\n`/`\r` aren't corrupted into `E0010`.

---

## 9. Standard Verification Commands

```powershell
# 1. Fast static JSON check (< 35 ms)
.\bin\vync.exe check --json path/to/file.vyn

# 2. Full regression, SEH, formal, fuzz & WASM gates
.\bin\vync.exe run tools/verify_gate.vyn -- --all
.\bin\vync.exe run tools/verify_gate.vyn -- --audit-seh=bin/vync.exe --strict-seh
.\bin\vync.exe run tools/alive_check.vyn
.\bin\vync.exe run tools/vynsmith_fuzz.vyn -- --vync=bin/vync.exe --count=20
node tests/wasm/run_all_wasm_tests.mjs

# 3. Repo hygiene, zero-legacy-brand & .vyn migration locks
python tools/check_repo_hygiene.py
python tools/migrate_to_vyn.py --verify

# 4. `vyn-anything` v1.2.4 porting harness
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- analyze <source_dir_or_file>
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- gate path/to/ported.vyn
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- speedup "<legacy_cmd>" path/to/ported.vyn 5
```
