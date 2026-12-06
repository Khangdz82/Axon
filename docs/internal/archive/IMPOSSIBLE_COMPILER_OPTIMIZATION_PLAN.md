# Vyn `vync` v2.0 — Impossible Compiler Optimization Master Plan

> **Branch tách biệt hoàn toàn:** `compiler_performance_optimization_plan` (worktree độc lập từ `master @ be3058a`, hoàn toàn tách rời khỏi `master` và `vyn_extreme_performance_optimization`).  
> **Mục tiêu cốt lõi (4 Trụ cột):**
> 1. **Compile Speed & Runtime Performance:** Giảm thời gian biên dịch tự thân (`vync` 43.2K LOC) từ `754 ms` xuống `< 180 ms` (1T) / `< 110 ms` (MT); tăng tốc runtime **2x–8x** trên các workload tổng quát (`B4` SPSC, `B5` SHA-256, `B6` HashMap, `B7` Alloc Churn, `B9` HTTP+JSON) mà giữ nguyên lợi thế AVX2/GEMM/CUDA.
> 2. **Độ chuẩn xác đầu ra & Giảm lỗi tuyệt đối (Zero-Miscompilation):** Loại bỏ toàn bộ bug soundness/ABI đã phát hiện (Win64 SEH `UNWIND_INFO`, AArch64 `>= 8` params, Perceus mutable aliasing, `-Os` bloat bug, pass-ordering DCE bug), chuyển sang IR **Zero-UB** + `mir_verify()` + Differential Fuzzing (`VynSmith`) kiểu Alive2/Csmith.
> 3. **Dung lượng Binary thấp nhất có thể — 0% ảnh hưởng App:** Giảm dung lượng `vync.exe` từ `2,657,280 B` xuống **`~1.15–1.35 MB` (`-O2`)** và **`~0.85–1.05 MB` (`-Os --strip`)** (giảm **50%–68%**), giảm app stdlib thực tế **45%–62%**, bảo toàn **100%** hành vi app, W^X strict, `@shield`, Perceus 0-GC, bounds-trap và stack backtrace.
> 4. **Tính ổn định & Khả năng bảo trì dài hạn:** Thay thế dần ~3,500 LOC AST-pattern-matcher dễ vỡ trong `codegen_x86_64.vyn` bằng kiến trúc **Flat-Arena CFG + Block-Argument SSA (`AxMIR`)** thống nhất cho cả `x86-64`, `AArch64`, `RISC-V 64` và `WASM32`, vẫn giữ **100% Pure Vyn self-hosted, 0 LLVM/C/Rust dependencies, 0 file rác `.o`/`.obj`**.

---

## 0. Tóm tắt KPI & Baseline thực đo (`vync v1.2.0` @ `be3058a`)

Tất cả số liệu baseline dưới đây được đo trực tiếp bằng `bin/vync.exe` trên branch `compiler_performance_optimization_plan` (Windows x64, `i5-10400F 6C/12T`) và đối chiếu với [docs/BENCHMARK_REPORT.md](BENCHMARK_REPORT_V1_0.md):

| Hạng mục | Baseline thực đo (`v1.2.0`) | Mục tiêu sau Phase 1–2 (Quick Wins) | Mục tiêu sau Phase 3–6 (Full `AxMIR` v2.0) |
| :--- | ---: | ---: | ---: |
| **Self-compile `vync` (`-O2`, 43.2K LOC)** | `754 ms` (`250 ms` front/sema + `85 ms` IR + `419 ms` cg/link) | `320–400 ms` (**~2.0x**) | `140–210 ms` 1T / **`85–120 ms` MT (6x–8x)** |
| **Cold build app nhỏ (`hello.vyn`)** | `1–2 ms` (`1,536 B` PE / `936 B` ELF / `387 B` WASM) | `<= 1.5 ms` | **`<= 1.5 ms`** (`1,536 B` PE / `<= 768 B` ELF / `<= 320 B` WASM) |
| **`vync.exe` size (`-O2`)** | `2,657,280 B` (`2.53 MiB`) | `~2.20–2.35 MB` (-12–17%) | **`~1.15–1.35 MB` (-49% đến -57%)** |
| **`vync.exe` size (`-Os` / `-Oz --strip`)** | **`2,669,568 B`** *(BUG: lớn hơn `-O2` +12 KB & `-O0` +27 KB!)* | `~1.95–2.10 MB` (-21–27%) | **`~0.85–1.05 MB` (-60% đến -68%)** |
| **App stdlib (`code_mode_mcp_server.vyn`)** | `337,920 B` (`-O2`) / `329,216 B` (`-Os`) | `~270–290 KB` | **`~135–175 KB` (-48% đến -60%)** |
| **App stdlib (`54_v1_2_ds_math_auth_db_ir.vyn`)** | `448,512 B` (`-O2`) / `413,696 B` (`-Os`) | `~340–370 KB` | **`~175–220 KB` (-50% đến -61%)** |
| **Runtime `B4` SPSC RingBuffer (10M)** | `87.06 ms` (Rust `10.75 ms`) | `45–60 ms` | **`11–18 ms` (5x–8x faster)** |
| **Runtime `B5` SHA-256 Bulk (4 MB)** | `39.66 ms` (Rust `15.59 ms`) | `28–32 ms` | **`14–19 ms` (2.1x–2.8x faster)** |
| **Runtime `B6` Open-Addr HashMap (5M)** | `271.41 ms` (C++ `45.11 ms`) | `140–180 ms` | **`45–65 ms` (4.2x–6.0x faster)** |
| **Runtime `B7` 4KB Alloc Churn (500K)** | `94.67 ms` (C++ `24.75 ms`) | `55–70 ms` | **`22–32 ms` (3.0x–4.3x faster)** |
| **Runtime `B9` HTTP/1.1 + JSON (100K)** | `149.43 ms` / `416 MB` RSS (Java `21.64 ms`) | `80–110 ms` | **`22–38 ms` / `< 16 MB` RSS (4x–6.8x)** |
| **Soundness / ABI / Determinism** | 5 bug nghiêm trọng đã xác minh (SEH, ARM64, Alias, `-Os`, DCE) | **0/5 bug mở** | **0 miscompile trên 100K differential tests + `SHA256(s2)==SHA256(s3)`** |

---

## Phần I — Giải phẫu chuyên sâu Điểm nghẽn & Lỗi Compiler: Rust, Java, Go, C/C++

Thay vì sao chép mù quáng một hệ thống nặng nề (như nhúng LLVM gây chậm biên dịch 27x–100x), ta phân tích chính xác **tại sao các compiler hàng đầu thế giới chậm, phình dung lượng, hoặc sinh lỗi ngầm (miscompilation)** — từ đó rút ra ma trận **Học cái gì / Tránh tuyệt đối cái gì** cho Vyn.

### 1. Rust (`rustc` + MIR + Polonius + LLVM)

| Vấn đề / Điểm nghẽn thực tế trong Rust | Cơ chế gốc rễ | Bài học áp dụng trực tiếp cho Vyn (`compiler/`) |
| :--- | :--- | :--- |
| **Monomorphization Explosion** | Mỗi kiểu generic `Vec<T>`, `HashMap<K,V>` nhân bản toàn bộ thân hàm + LLVM IR xuyên suốt các CGU -> 60%–80% thời gian biên dịch bị đốt ở backend LLVM và phình binary. | **HỌC & CẢI TIẾN:** Trong `generics.vyn`, áp dụng **Shape/Layout Polymorphization** (kiểu 8-byte layout giống nhau như `i64`/`u64`/`ptr` dùng chung thân máy, chỉ stencil theo layout) + **Safe ICF** ở linker để gộp các bản monomorphization giống hệt nhau. |
| **LLVM Pipeline Latency (`431 ms` vs `15.9 ms` của `vync`)** | `rustc` phát sinh lượng LLVM IR khổng lồ với vô số `alloca`/copy trung gian trước SROA, ép LLVM chạy hàng chục pass dọn dẹp tốn thời gian. | **TRÁNH:** Tuyệt đối **KHÔNG** phụ thuộc LLVM. Giữ backend tự host biên dịch trực tiếp ra machine code, dùng **Flat-Arena SSA `AxMIR`** với ~10 pass $O(N)$ phẫu thuật chuẩn xác (kiểu Cranelift / Go SSA / QBE). |
| **Lỗi Soundness: `noalias` & Drop Elaboration & Stacked Borrows** | `rustc` từng phải tắt `noalias` của LLVM nhiều năm do LLVM miscompile con trỏ `restrict`; xử lý move từng phần qua nhánh `if/else` gây leak/double-free nếu kiểm tra trên AST từ vựng thay vì CFG; aliasing `(&mut x, &mut x)` phá vỡ mọi giả định tối ưu. | **HỌC:** (1) Chuyển phân tích Perceus move/drop lên **CFG (`AxMIR`)** với drop-flag/liveness chính xác; (2) Bổ sung **Exclusivity Checker (`E0205`)** cấm truyền `foo(mut x, mut x)` hoặc `foo(mut x, &x)` trong `sema_perceus.vyn`; (3) Dùng **Interned `Symbol(u32)`** (`rustc_span::Symbol`) để so sánh định danh trong **1 chu kỳ CPU (`cmp reg, reg`)** thay vì so sánh từng byte! |
| **Binary Size Overhead từ Unwind/Formatting** | `.eh_frame`/landing pads tại mọi điểm có thể panic + `core::fmt` + chuỗi panic rải khắp binary (`167 KB` cho 1 hàm nhỏ). | **GIỮ LỢI THẾ VYN:** Giữ cơ chế trap-on-fault (`h_sec_trap`) không cần unwind landing pad cho trap; nén bảng symbol backtrace bằng delta+LEB128 và bổ sung `--strip` / `--backtrace=compact\|full\|none`. |

### 2. Java (HotSpot C1/C2, GraalVM Compiler, Graal Native Image AOT)

| Vấn đề / Điểm nghẽn thực tế trong Java | Cơ chế gốc rễ | Bài học áp dụng trực tiếp cho Vyn (`compiler/`) |
| :--- | :--- | :--- |
| **Sea-of-Nodes IR Bugs (HotSpot C2 & Graal)** | Trong Sea-of-Nodes, node tính toán "trôi nổi" không gắn cố định vào Basic Block. Rất nhiều lỗi miscompilation khét tiếng của C2 đến từ **Range-Check Elimination (RCE) bị tràn số `i + stride`**, **anti-dependency scheduling hoist load vượt qua store/trap**, và strip-mining. Chính V8 TurboFan đã phải **bỏ Sea-of-Nodes sang Turboshaft CFG-SSA** (2023–2025) để tăng tốc độ biên dịch và giảm lỗi. | **TRÁNH SEA-OF-NODES:** Sử dụng **Structured CFG + Block-Argument SSA** (như Cranelift / MLIR / V8 Turboshaft / Swift SIL). Dễ verify dominance trong 1 pass $O(N)$, không cần Phi-node phức tạp, không có lỗi floating-node scheduling. |
| **Warmup Latency & RAM RSS Khổng lồ (`39–951 MB`)** | JIT cần lưu bytecode, profile counters, code cache đa tầng, và metadata cho deoptimization. | **GIỮ AOT 100% (`3 MB` RSS)**, nhưng **HỌC 3 kỹ thuật đỉnh nhất của HotSpot C2 & Graal áp dụng hoàn toàn tĩnh (AOT):** |
| **Connection-Graph Escape Analysis -> Stack Alloc & Scalar Replacement** | Lý do lớn nhất Java C2 thắng Vyn **6.9x** ở `B9` HTTP+JSON (`21.64 ms` vs `149.43 ms`): đối tượng sống ngắn không thoát khỏi hàm/callee sau inline được cấp phát trên stack hoặc tách thành thanh ghi (**0 heap alloc, 0 syscall**). | **HỌC:** Thêm **AOT Escape Analysis** trên `AxMIR`: nếu `ByteBuf`/`IntBuf`/struct cục bộ không thoát ra ngoài hàm (sau inlining) và có kích thước cận trên biết trước -> cấp phát trực tiếp trên **stack frame** hoặc tách thành scalar registers (**0 `HeapAlloc`/`HeapFree`**). |
| **O(1) Bump-Pointer `ResourceArea` Arenas (C2)** | Toàn bộ bộ nhớ tạm trong quá trình biên dịch 1 hàm được reset về 0 chỉ bằng 1 phép gán con trỏ, tránh phân mảnh heap. | **HỌC TRIỆT ĐỂ:** Đã áp dụng một phần ở `ir_opt.vyn`, nhưng `sema_perceus.vyn` và `codegen_x86_64.vyn` vẫn đang gây **526 MB+ heap churn** khi tự biên dịch! Phải chuyển toàn bộ sang reusable arena. |
| **Closed-World Reachability & Devirtualization (Graal Native Image)** | Khi biên dịch toàn bộ chương trình AOT, compiler biết chính xác tập mọi struct thực thi mỗi `interface`. | **HỌC:** Với mọi `interface` chỉ có 1 concrete implementor sống (hoặc tập nhỏ `<= 2`), **devirtualize 100%** thành lời gọi trực tiếp (có thể inline!) và loại bỏ toàn bộ vtable/method chết. |

### 3. Go (`cmd/compile` + `cmd/link`)

| Vấn đề / Điểm nghẽn thực tế trong Go | Cơ chế gốc rễ | Bài học áp dụng trực tiếp cho Vyn (`compiler/`) |
| :--- | :--- | :--- |
| **Binary Size Phình To (`1.63 MB` cho Hello/HTTP)** | (1) Runtime GC + goroutine scheduler + netpoller luôn được nhúng; (2) **`reflect.Value.MethodByName`** phá hủy toàn bộ Whole-Program DCE vì linker không dám xóa bất kỳ exported method nào; (3) `pclntab` không nén cho stack trace. | **TRÁNH:** Tuyệt đối giữ mô hình không-runtime-reflection của Vyn; giữ Whole-Program DCE triệt để (chạy **lặp sau constant-fold + inline**); nén bảng symbol backtrace và cho phép `--strip`. |
| **Escape Analysis Bảo Thủ & Thiếu Vectorization** | Go dễ đẩy biến lên heap khi gặp interface/slice động (`B7` `334 ms`) và thiếu tối ưu SIMD (`B1b` `411 ms` vs Vyn `15.6 ms`). | **GIỮ LỢI THẾ VYN:** Giữ Perceus 0-GC + SIMD AVX2/NEON/WASM128, đồng thời kết hợp Escape Analysis chính xác hơn dựa trên quyền sở hữu tuyến tính Perceus. |
| **Clean Multi-Target SSA (`cmd/compile/internal/ssa`)** | Một IR SSA duy nhất với bảng luật hạ bậc (rewrite rules) sạch sẽ xuống `amd64`, `arm64`, `riscv64`, `wasm`. | **HỌC:** Thống nhất `x86-64`, `AArch64`, `RISC-V 64`, `WASM32` dưới cùng 1 tầng **`AxMIR`** -> **chữa dứt điểm bug AArch64 bỏ rơi tham số `>= 8` & multi-slot struct (`codegen_arm64_rv64.vyn:893`)** và mang mọi tối ưu lên tất cả kiến trúc cùng lúc! |
| **Register ABI (Go 1.17+) & Stack-Slot Coloring (`stackalloc.go`)** | Chuyển từ stack ABI sang Register ABI tăng tốc 5%–15% & giảm 2% kích thước binary; `stackalloc.go` tô màu tái sử dụng stack slot theo liveness để thu nhỏ stack frame. | **HỌC:** (1) Thay **Fast-ABI 6-slot cliff** bằng **Hybrid Register + Stack-Overflow ABI** (`8 GPR + 8 XMM` vào, `RAX:RDX:R8:R9` trả struct `<= 4` words); (2) Triển khai **Liveness Stack-Slot Coloring + Hot-First Slot Sorting** để nén slot nóng vào dải `disp8` (`[RBP-8..-128]`). |
| **Biên dịch hàm song song (`-c N`) & PGO nhẹ** | Sau khi parse/typecheck xong, mỗi hàm hạ SSA + codegen hoàn toàn độc lập trên các nhân CPU -> tăng tốc compile tuyến tính theo số core. | **HỌC:** Parallel per-function `AxMIR` + codegen với **merge order cố định theo `fidx`** để giữ **100% deterministic `SHA256(s2) == SHA256(s3)`**! |

### 4. C / C++ (`Clang/LLVM`, `GCC`, `MSVC`, `LLD`, `BOLT`, `Alive2`)

| Vấn đề / Điểm nghẽn thực tế trong C/C++ | Cơ chế gốc rễ | Bài học áp dụng trực tiếp cho Vyn (`compiler/`) |
| :--- | :--- | :--- |
| **Thảm họa Undefined Behavior (UB) & Alive2 Miscompilations** | Khai thác UB (signed overflow, strict aliasing, poison/undef, infinite loop) từng khiến GCC/Clang **xóa kiểm tra bảo mật** (`x + 100 < x`), **xóa lệnh `memset(secret, 0)`** bằng Dead Store Elimination, hoặc hoist phép chia gây `SIGFPE`. Công cụ **Alive2** (PLDI 2021) đã phát hiện hàng trăm bug soundness trong LLVM `InstCombine`/`GVN`/`LICM` (chủ yếu liên quan đến `INT64_MIN / -1`, `poison`, NaN/`-0.0`). | **HỌC TUYỆT ĐỐI CHO ĐỘ CHUẨN XÁC:** (1) `AxMIR` có **ngữ nghĩa xác định 100% (Zero-UB)**: phân tách rõ `add.wrap` vs `add.trap` (`--shield`), phép chia/mod giữ đúng guard `divisor != 0` & `INT64_MIN / -1`, FP tuân IEEE-754 trừ khi gắn `@fast_math`, đánh dấu **`volatile_zero` barrier** cấm DSE xóa `emit_wipe_secrets_ax`; (2) Xây **Translation Validator + Differential Fuzzer (`VynSmith`)** kiểm chứng mọi quy tắc biến đổi. |
| **Header Reparsing & Disk `.obj` Bottleneck (`1,602 ms` MSVC)** | Biên dịch lại hàng MB header ở mỗi `.cpp`, ghi file `.obj` xuống đĩa rồi linker đọc lại. | **GIỮ LỢI THẾ VYN:** Giữ đồ thị module in-memory duy nhất, **0 file `.o`/`.obj`**, nâng cấp bảng tra cứu từ $O(N)$ lên $O(1)$ hash + lex/parse song song theo file. |
| **Linear-Scan / SSA Register Allocation + Peephole + Branch Relaxation** | Giữ trung gian biểu thức & biến cục bộ trong thanh ghi, rematerialize hằng số, rút gọn jump `rel32` (5–6B) -> `rel8` (2B), bỏ frame pointer cho hàm lá, shrink-wrapping và Tail-Call Optimization (TCO). | **HỌC TRỌNG TÂM:** Đây là nguồn tăng tốc **2x–6x** và giảm **~50% dung lượng `.text`** trực tiếp lớn nhất cho Vyn! |
| **Linker Binary Minimization (`LLD` Safe ICF, Tail-Merge Strings, Cold Outlining)** | Gộp các hàm có machine code + relocations giống hệt nhau (Safe ICF), gộp hậu tố chuỗi `.rdata` (`"error"` dùng chung đuôi của `"parse error"`), tách nhánh lạnh (`trap`/`panic`) ra ngoài hot path, outlining epilogue dùng chung ở `-Os`/`-Oz`. | **HỌC TRỌNG TÂM CHO BINARY SIZE:** Giảm tối đa dung lượng đầu ra với **0% ảnh hưởng logic và 0% suy giảm hiệu năng hot path** (thậm chí cải thiện I-cache hit rate!). |

### Ma trận Tổng hợp Quyết định Kiến trúc ("Học vs Tránh")

| Thành phần | Lấy từ hệ sinh thái | Lý do chọn cho Vyn (`vync` v2.0) | Thứ kiên quyết LOẠI BỎ |
| :--- | :--- | :--- | :--- |
| **Interning & Symbol Table** | Rust (`rustc_span::Symbol`) | So sánh $O(1)$ integer thay cho byte-by-byte string scan | Dynamic runtime reflection (Go) |
| **Mid-Level IR** | Cranelift / MLIR / Go SSA / V8 Turboshaft | Flat-Arena CFG + Block-Argument SSA: $O(N)$, dễ verify, 0 lỗi scheduling | Sea-of-Nodes (HotSpot C2) & LLVM IR bloat |
| **Memory & Escape Opt** | Java C2 (Escape Analysis + `ResourceArea`) + Perceus (Reuse Tokens) | Triệt tiêu heap churn cả lúc compile lẫn runtime (`B7`, `B9`) | Stop-the-world GC / JIT RSS |
| **Ownership & Soundness** | Rust MIR (Exclusivity + CFG Drop Elaboration) + C/C++ Alive2 | 0 aliasing corruption, 0 UB miscompilation, 0 SEH crash | Khai thác UB kiểu C/C++ |
| **Backend & ABI** | Go (Unified Multi-Target SSA + Register ABI + Slot Coloring + Parallel Fn) + C/C++ (SSA RA + Branch Relax + Peephole + TCO + Shrink-Wrap) | Xóa 832 KB `[rbp+disp]` spill tax, chữa bug ARM64, giữ compile `< 150 ms` | Hardcoded AST benchmark templates (3,500 LOC) |
| **Linker & Size Opt** | LLD (Safe ICF + String Tail-Merge + Cold Outlining + Exact Deduplicated SEH) | Giảm 50%–68% dung lượng binary, **0% ảnh hưởng app**, giữ W^X strict | Hy sinh W^X hoặc nhúng runtime nặng |

---

## Phần II — Khám nghiệm Pháp y (Forensic Audit) `compiler/` (`v1.2.0`)

Kết quả khám nghiệm trực tiếp toàn bộ **19 file (`43,200` LOC)** trong `compiler/` và phân tích byte-level các file thực thi do `bin/vync.exe` biên dịch ra:

### 1. Phân rã Thời gian Biên dịch Thực đo (`compiler/main.vyn`, 43.2K LOC)

| Giai đoạn | Thời gian thực đo | Tỷ lệ | Nguyên nhân nghẽn đã xác minh trong mã nguồn |
| :--- | ---: | ---: | :--- |
| **Frontend + Sema + Perceus** (`vync check`) | `250 ms` | **33.2%** | `pool_intern_str` (`tokens_ast.vyn:413`) không deduplicate -> `pool_str_eq2` chạy byte-by-byte khắp nơi; `has_decl_named` $O(N^2)$ (`main.vyn:44`); `find_struct_method_idx` $O(F)$ (`sema_perceus.vyn:82`); `local_find` $O(L)$ tuyến tính (`sema_perceus.vyn:700`); cấp phát `ibuf_new` tại mọi câu lệnh `if`/`while`/`for` (`sema_perceus.vyn:2451, 2519, 2554, 2601`). |
| **Mid-Level `ir_opt.vyn`** (`-O2` minus `-O0`) | `85 ms` | **11.3%** | Cấp phát/giải phóng `ibuf_new(3)` x2 tại **mỗi biểu thức nhị phân** (`ir_opt.vyn:1402-1403, 1536-1537`); cấp phát **512 KB** (`ibuf_new(32768)` x2) tại **mỗi vòng lặp `while`** trong LICM (`ir_opt.vyn:1755-1756`); tra cứu `ir_namelist_has` tuyến tính bằng string (`ir_opt.vyn:1009`). |
| **Codegen + Linker** (`-O0` minus `check`) | `419 ms` | **55.6%** | **526 MB heap churn** trong `compile_single_fn_ax` (`codegen_x86_64.vyn:10364-10366`: cấp phát `672 KB` cho `vars`/`drops`/`breaks` ở mỗi hàm x 764 hàm!); `cg_var_find` quét tuyến tính theo string tại mọi tham chiếu biến (`codegen_calls.vyn:88`); `scan_promo_vars_ax` $O(C^2)$ (`codegen_x86_64.vyn:1577-1600`); copy `.rdata` và PE section **từng byte một** (`codegen_x86_64.vyn:11241`, `linker_pe.vyn:497`); biên dịch đơn luồng. |
| **Tổng cộng (`-O2`)** | **`754 ms`** | **100%** | Tốc độ hiện tại chỉ ~57K LOC/s (mục tiêu trực tiếp máy native phải đạt **250K–500K LOC/s**). |

### 2. Phân rã Dung lượng Byte-Level (`vync_o2.exe` = `2,657,280 B`, 764 hàm)

Phân tích trực tiếp PE header, `.map` và opcode x86-64 trong `.text` (`2,585,600 B`) & `.rdata` (`70,884 B`):

| Nguồn phình dung lượng đã đo trực tiếp | Số lượng đo được | Dung lượng chiếm dụng / lãng phí | Nguyên nhân gốc trong `compiler/` |
| :--- | ---: | ---: | :--- |
| **`mov rax, [rbp+disp32]` (7B) + `mov [rbp+disp32], rax` (7B)** | `47,601` + `46,510` = **`94,111` lệnh** | **`658,777 B` (25.5% `.text`)** | `cg_alloc_slots` (`codegen_calls.vyn:76`) tăng đơn điệu không bao giờ tái sử dụng slot tạm/scope; bộ cấp phát thanh ghi `scan_promo_vars_ax` (`codegen_x86_64.vyn:1518`) chỉ promote biến có `weight > 16`, đẩy hầu hết biến cục bộ xuống stack vượt mốc `-128`! |
| **`mov rax, [rbp+disp8]` (4B) + `mov [rbp+disp8], rax` (4B)** | `35,412` + `7,999` = **`43,411` lệnh** | **`173,644 B` (6.7% `.text`)** | Tổng lưu lượng load/store `[rbp+disp]` chỉ riêng qua `RAX` đã là **`832,421 B` (32.2% toàn bộ `.text`)**! |
| **Nhánh nhảy 32-bit chưa relax (`0F 80..8F` 6B + `E9` 5B)** | `49,479` `Jcc` + `5,671` `JMP` = **`55,150` lệnh** | **`325,229 B`** (tiết kiệm thực ~**130–160 KB**) | Codegen phát cứng `rel32` cho mọi `if`/`while`/`break`/trap mà không có pass **Branch Relaxation** thu về `rel8` (2B). |
| **Chênh lệch bất thường `x86-64` vs `ARM64`** | `2,610,936 B` (`linux-x64`) vs `1,491,008 B` (`macos-arm64`) | **x86-64 phình 1.75x hơn RISC 4-byte cố định!** | Bằng chứng không thể chối cãi về mật độ mã x86-64 kém (bình thường CISC x86-64 phải *nhỏ hơn* ARM64 20–30%). |
| **Hàm khổng lồ do không có bảng dispatch / AST codegen phình** | Top 3 hàm: `try_emit_v7_domain_intrinsic` (`129 KB`), `emit_stmt_ax` (`127 KB`), `try_emit_intrinsic` (`80 KB`) | **`336 KB`** chỉ cho 3 hàm! | Monotonic stack frame lớn + chuỗi `if/else if` dài + inline không kiểm soát ở `-Os`. |
| **Hàm dead single-caller sau inline chưa bị xóa** | `764` hàm phát ra giống hệt nhau ở `-O0`, `-O2`, `-O3`, `-Os` | **~40–90 KB** (tùy app) | `mark_reachable_fns_ax` chạy trước khi inline/dead-branch xóa call site -> hàm chỉ gọi 1 lần đã được inline vẫn bị phát code độc lập vào `.text`! |
| **Prologue rác (`__chkstk` 6B NOP, `sub rsp, imm32` 7B, min frame 96B, `mc_align16`, `ENDBR64`)** | `854`x `__chkstk` NOP, `768`x `sub rsp, imm32`, `782`x `ENDBR64`, `764`x `align16` | **~22–35 KB** | `codegen_x86_64.vyn:10591-10607, 11050`: hàm lá 2 dòng vẫn tốn khung stack tối thiểu `96 B`, `7B sub rsp + 6B NOP`, `4B ENDBR64` dù không bị gọi gián tiếp. |
| **Bảng symbol backtrace `.rdata` không nén & thiếu `--strip`** | `764` entries x 16B + full ASCII names + `pdata` `9,168 B` | **`~40 KB`** trong `70.9 KB` `.rdata` | `codegen_x86_64.vyn:11122-11149`: nhúng toàn bộ tên hàm nguyên bản không nén và không có tùy chọn `--strip` / `--backtrace=compact\|none`. |

### 3. Danh mục Đầy đủ các Bug Soundness / Độ chuẩn xác & Điểm nghẽn Đã Xác Minh

| Mã | Mức độ | Vị trí chính xác (`file:line`) | Mô tả lỗi / điểm nghẽn đã chứng minh | Tác động |
| :--- | :---: | :--- | :--- | :--- |
| **S1** | **CRITICAL** | `compiler/linker/pe.vyn:412-425, 530-537` | **Win64 SEH `UNWIND_INFO` sai chuẩn ABI:** Mọi hàm trong `.pdata` dùng chung 1 `UNWIND_INFO` cứng chỉ khai báo `PUSH RBP; MOV RBP, RSP`, hoàn toàn bỏ qua `SUB RSP, frame` và các thanh ghi callee-saved (`RBX, RSI, RDI, R12..R15, XMM6..XMM13`) được lưu ở prologue. | Làm hỏng stack unwinding khi xảy ra Windows SEH exception, crash/sai callstack trong WinDbg, ETW và sampling profilers. |
| **S2** | **CRITICAL** | `compiler/codegen/arm64.vyn:893-902` | **AArch64 miscompilation:** `while pi < p_cnt and pi < 8` âm thầm **bỏ rơi tham số thứ 9 trở đi**, chỉ cấp `1` slot cho mỗi tham số (làm hỏng `str`/`ByteBuf`/struct 2+ slot!), thiếu Perceus drops và runtime helper parity. | Mọi hàm >8 tham số hoặc truyền struct/string nhiều slot bị sinh mã sai âm thầm trên Linux/macOS ARM64. |
| **S3** | **HIGH** | `compiler/sema/perceus.vyn:800-885` + `codegen_x86_64.vyn:3732` | **Thiếu kiểm tra Aliasing cho `mut` (`E0205`):** Cho phép gọi `foo(mut x, mut x)` hoặc `foo(mut x, &x)`. Codegen sao chép 2 tham số vào 2 slot riêng rồi writeback tuần tự lúc thoát hàm -> **mất dữ liệu cập nhật âm thầm (silent lost-update corruption)**. | Vi phạm nguyên lý soundness cốt lõi của hệ thống ownership; gây bug cực khó gỡ trong code ứng dụng. |
| **S4** | **HIGH** | `compiler/middle/vynir_opt.vyn:476-526, 1855, 1875` | **Bug `-Os` phình binary lớn hơn cả `-O2` và `-O0`:** `-Os` (`opt_level == 4`) thiếu nhánh giới hạn `eff_budget` theo tần suất gọi `ccnt > 24` (trong khi `-O2` chặn về `3`, `-Os` vẫn giữ `4`!) và tắt SRoA/LICM (`opt_level >= 2 and opt_level <= 3`). | Thực đo: `vync_os.exe` (`2,669,568 B`) > `vync_o2.exe` (`2,657,280 B`, **+12.3 KB**) > `vync_o0.exe` (`2,642,432 B`, **+27.1 KB**)! |
| **S5** | **HIGH** | `compiler/middle/vynir_opt.vyn:1824` + `codegen_x86_64.vyn:10976` | **Pass-Ordering DCE Bug:** Reachability DCE chỉ chạy **trước** constant folding, dead-branch pruning và auto-inlining, không chạy lại sau đó. | Hàm single-caller đã inline hoàn toàn và hàm chỉ nằm trong nhánh chết `if false` vẫn bị phát code vào binary. |
| **S6** | **MEDIUM** | `compiler/sema/perceus.vyn:2443-2509` + `codegen_x86_64.vyn:10503-10589` | **Conditional move & Frame-zeroing overhead:** `emit_perceus_drops_ax` dựa vào null-check nên bắt buộc `rep stosq` xóa toàn bộ stack frame ở mọi hàm có khả năng drop (hoặc vá `JMP +17 + NOP sled` khi `drops == 0`), và không có drop-flag tối thiểu hóa trên CFG. | Tốn chi phí runtime ở mọi hàm gọi + phình code prologue. |
| **P1** | **CRITICAL** | `compiler/middle/vynir_opt.vyn` + `codegen_x86_64.vyn` | **`VynIR` không phải SSA IR thực thụ:** Đột biến trực tiếp AST; codegen duyệt AST 1 pass + ~3,500 LOC template nhận dạng pattern cho từng benchmark cụ thể. | Mọi code thực tế không khớp template bị chậm 2.5x–8x (`B4`, `B5`, `B6`, `B9`) và tăng chi phí bảo trì (như nhánh `vyn_extreme_performance_optimization` đã phình `vync.exe` thêm +103 KB lên `2.76 MB`). |
| **P2** | **CRITICAL** | `compiler/codegen/calls.vyn:76-86` + `codegen_x86_64.vyn:1476-1660` | **Monotonic Stack Allocator + Weak RegAlloc:** Không tái sử dụng stack slot, không giữ temporary/local bình thường trong GPR/XMM, `min_gpr_w = 16`, vẫn cấp stack shadow slot cho biến đã promote (`L10377`). | **832 KB (32.2% `.text`)** là load/store `[rbp+disp]`; nghẽn nặng trên `B5` SHA-256 và `B6` HashMap. |
| **P3** | **HIGH** | `compiler/codegen/calls.vyn:3784-3953` | **Inliner từ chối `mut`/`&T`/`move` & spill arg:** Chặn hoàn toàn việc inline `spsc_try_push(mut q, v)`, `dvec_push(mut v, x)`, `sha256_update(mut ctx, ...)`; mỗi site inline còn spill hằng/reg xuống stack mới và cấp phát 4 `IntBuf`. | Nguyên nhân trực tiếp khiến `B4` SPSC chậm **8.1x** so với Rust và `B6` HashMap chậm **6.0x** so với C++. |
| **P4** | **HIGH** | `compiler/codegen/x86_64/:10368-10445` | **Fast-ABI 6-slot Cliff:** Hàm có `> 6` scalar slot hoặc struct trả về `> 2` slot rơi xuống cơ chế truyền buffer gián tiếp (`arg_buf`/`ret_buf`) copy 2 lần qua stack. | Chi phí gọi hàm tăng vọt trên API nhiều tham số hoặc trả về struct/Result/Option lớn. |
| **P5** | **HIGH** | `compiler/frontend/ast.vyn:413` + `main.vyn:44` + `sema_perceus.vyn:82, 700` | **Không Intern String + Tra cứu $O(N)$/$O(N^2)$:** `pool_intern_str` chỉ append trùng lặp; mọi bảng tên dùng so sánh chuỗi từng byte. | Đốt phần lớn `250 ms` frontend+sema và làm chậm `cg_var_find` trong codegen. |
| **P6** | **HIGH** | `codegen_x86_64.vyn:10364`, `ir_opt.vyn:1402, 1755`, `sema_perceus.vyn:2451`, `linker_pe.vyn:497` | **Heap Churn & Byte-by-Byte Copy:** `526 MB` alloc/free trong `compile_single_fn_ax`; `512 KB`/vòng `while` trong LICM; copy binary đầu ra 2.6 MB từng byte một. | Chiếm ~35%–45% thời gian biên dịch không cần thiết. |
| **P7** | **HIGH** | `compiler/codegen/runtime_core.vyn:728-810` | **Không có Escape Analysis / Perceus Reuse / Thread-Local Slab Magazine:** Mọi `buf_new` nhỏ vẫn gọi trực tiếp `h_alloc_mem_raw` (`HeapAlloc`/`mmap`) mà không stack-alloc hay tái sử dụng bộ nhớ vừa giải phóng. | `B7` chậm **3.8x** C++; `B9` chậm **6.9x** Java C2 và tốn `416 MB` RSS. |

---

## Phần III — Kiến trúc Đích "Impossible Compiler" (`Vyn v2.0`)

### 1. Sơ đồ Đường ống Mới (`Vyn v2.0 Pipeline`)

```mermaid
flowchart TD
    A["Source Files (.vyn)"] --> B["Parallel Lex + Parse + SymbolId(u32) Interner"]
    B --> C["Sema + Typecheck + Exclusivity (E0205) + Taint/Cap/Unsafe"]
    C --> D["Single-Pass AST -> AxMIR (Flat-Arena CFG + Block-Arg SSA, Zero-UB)"]
    D --> V1["mir_verify() Gate #1 (SSA, Dominance, Types, Effects)"]
    V1 --> E["Surgical SSA Passes (O(N), Reusable ResourceArea)"]
    E --> E1["1. Closed-World Devirt + SCCP + Dead-Branch Prune"]
    E1 --> E2["2. Cost-Aware SSA Inliner (ho tro mut / &T / move / single-caller)"]
    E2 --> E3["3. Connection-Graph Escape Analysis + SRoA + Stack Alloc"]
    E3 --> E4["4. GVN/CSE + CopyProp + DSE (bao ve volatile_zero) + LICM/IVSR/Sound-RCE"]
    E4 --> E5["5. CFG Perceus Drop Elaboration + Perceus Reuse Tokens"]
    E5 --> E6["6. Post-Inline Iterative Whole-Program DCE"]
    E6 --> V2["mir_verify() Gate #2 (Zero-UB Invariant Check)"]
    V2 --> F["Parallel Per-Function LIR Backend (Deterministic fidx Order)"]
    F --> F1["SSA Linear-Scan/Tree-Scan RA + Coalescing + Remat"]
    F1 --> F2["Stack-Slot Coloring + Hot-First disp8 Sorting + Hybrid 8-GPR/8-XMM ABI"]
    F2 --> F3["Shrink-Wrapping + Leaf Frame Omission + Tail-Call Opt (TCO)"]
    F3 --> F4["Machine Peephole + Iterative Branch Relaxation (rel32 -> rel8)"]
    F4 --> G["Unified Emitters: x86-64 | AArch64 | RV64 | WASM32 | SPIR-V/PTX"]
    G --> H["Zero-Bloat Native Linker (PE32+ / ELF64 / Mach-O 64)"]
    H --> H1["Safe ICF + String Tail-Merge + Exact Deduplicated Win64 SEH"]
    H1 --> H2["Delta+LEB128 Compact Symtab / --strip + Strict W^X (0 .o files)"]
```

### 2. Thiết kế `AxMIR` (Flat-Arena CFG + Block-Argument SSA, Zero-UB)

Thiết kế tuân thủ 100% ràng buộc Pure Vyn (lưu trữ phẳng trong `IntBuf` tái sử dụng theo từng hàm kiểu HotSpot C2 `ResourceArea`, **0 cấp phát object nhỏ**, **0 con trỏ đệ quy phức tạp**):

- **Data Layout Phẳng (Cache-Friendly, kiểu Go SSA + Cranelift):**
  - `mir_insts: IntBuf` — **6 words / instruction (`48 B`)**: `[op_flags, ty, arg0, arg1, arg2_or_aux, span_or_vreg]`.
    - `op_flags`: `[opcode:8 | effect_bits:4 | trap_mode:2 | flags:18]`.
    - Mọi kết quả SSA Value chính là chỉ số nguyên `vid = inst_idx` (`u32`) — không cần bảng ánh xạ ngược!
  - `mir_blocks: IntBuf` — **8 words / Basic Block**: `[inst_start, inst_cnt, pred_off, pred_cnt, succ0, succ1, param_off, param_cnt]`.
    - **Block Arguments thay cho Phi-Nodes** (Cranelift / MLIR / Swift SIL): nhánh nhảy `br bb_target(v1, v2)` truyền giá trị trực tiếp vào tham số của block đích -> loại bỏ hoàn toàn các lỗi critical-edge / phi-lost-copy khi hạ thanh ghi!
  - `mir_args: IntBuf` — danh sách phẳng cho call args / block args / switch targets.
- **Zero-UB Formal Semantics Contract (Độ chuẩn xác tuyệt đối):**
  1. **Arithmetic Separation:** `add.wrap`/`sub.wrap`/`mul.wrap` (2's complement chính xác) tách bạch với `add.trap`/`sub.trap`/`mul.trap` (`--shield`). Không bao giờ giả định signed overflow là UB để xóa nhánh kiểm tra.
  2. **Division & Shift Guards:** `sdiv`/`srem` chỉ được hoist trong LICM khi chứng minh được `rhs != 0` và `(lhs != INT64_MIN || rhs != -1)`. Shift luôn giữ đúng ngữ nghĩa phạm vi bit.
  3. **Memory & Security Barriers:** Mọi lệnh có side-effect mang `effect_bits` (`READ_MEM`, `WRITE_MEM`, `TRAP`, `IO`, `VOLATILE_ZERO`). `VOLATILE_ZERO` (dùng cho `emit_wipe_secrets_ax` và `@whitebox`) là rào chắn tuyệt đối — **DSE/DCE bị cấm xóa dưới mọi cấp `-O`**.
  4. **IEEE-754 Strictness:** Không tự ý tái kết hợp `(a + b) + c` hoặc thay `x * 0.0 -> 0.0` (sai với `NaN`/`Inf`/`-0.0`) trừ khi hàm gắn rõ `@fast_math`.
  5. **Mandatory `mir_verify()`:** Kiểm tra mọi bất biến sau xây dựng SSA và sau tập pass tối ưu (trong chế độ `--verify-ir` / CI / test suite): (a) mọi `vid` đều dominate mọi điểm sử dụng; (b) kiểu toán hạng khớp chính xác; (c) mọi block kết thúc bằng đúng 1 terminator (`ret`/`br`/`br_if`/`switch`/`trap`/`tailcall`); (d) số lượng block arguments khớp tại mọi cạnh CFG; (e) không tồn tại `use` sau `move`/`drop`.

---

## Phần IV — Lộ trình Thực thi 7 Giai đoạn (An toàn Tuyệt đối, Tăng tiến, Có Gate Chặn)

Mỗi giai đoạn được thiết kế để **tự đứng vững, tự kiểm chứng và có thể đo lường ngay lập tức** — không có kiểu "đập đi xây lại 6 tháng mới chạy được" (tránh rủi ro gãy bootstrap).

### Quy tắc Branching & Cô lập Tuyệt đối

```text
master (protected, untouched)
 └── compiler_performance_optimization_plan   <-- Branch tích hợp độc lập hoàn toàn (chứa Plan này)
      ├── opt/p0-verify-harness               <-- Phase 0: Telemetry, VynSmith fuzzer, CI gates
      ├── opt/p1-soundness-quickwins          <-- Phase 1: Sửa S1/S3/S4/S5/P6 (ngay lập tức -50% compile time & fix -Os/SEH)
      ├── opt/p2-interning-frontend           <-- Phase 2: SymbolId(u32), O(1) lookup, fast lexer
      ├── opt/p3-axmir-ssa-opt                <-- Phase 3: AxMIR CFG+SSA, mir_verify, Escape/Inline-mut/Perceus-Reuse
      ├── opt/p4-regalloc-abi-multitarget     <-- Phase 4: SSA RA, Slot Coloring, Hybrid ABI, Unified ARM64/RV64/WASM (fix S2)
      ├── opt/p5-peephole-relax-size-linker   <-- Phase 5: Branch Relax, Peephole, Safe ICF, Tail-Merge, Compact Symtab, MT Codegen
      └── opt/p6-diff-fuzz-release-gate       <-- Phase 6: 100K VynSmith Fuzzing, Alive2-lite check, 3-stage bootstrap & full benchmark
```

**Luật Promotion (Bắt buộc trước mỗi lần merge từ `opt/p*` vào `compiler_performance_optimization_plan`):**
1. **3-Stage Deterministic Bootstrap:** `SHA256(vync_s2.exe) == SHA256(vync_s3.exe)` (bit-for-bit identical).
2. **Full Regression Suite:** `85/85` `tests/pass/*.vyn` + `42/42` `tests/fail_compile/*.vyn` pass dưới TẤT CẢ các chế độ: `-O0`, `-O2`, `-O3`, `-Os`, `--shield`, `--simd=scalar`, `--target wasm32`, `--target linux-x64`, `--target linux-arm64`.
3. **Zero Temp Garbage:** `0` file `.o`/`.obj`/`.vyn_run_*` bị rò rỉ ra thư mục làm việc.
4. **Zero Regressions:** Không tăng dung lượng ở `-Os`, không giảm tốc độ runtime >2% trên bất kỳ benchmark `B1–B16` nào, không tăng RSS.

---

### Phase 0: Hạ tầng Đo đạc, Differential Fuzzing (`VynSmith`) & Regression Gate (Tuần 1)

**Mục tiêu:** Đảm bảo mọi tối ưu ở Phase 1–6 đều được chứng minh bằng số liệu và được bảo vệ khỏi miscompilation ngầm trước khi viết 1 dòng tối ưu nào.

1. **Built-in Compiler Telemetry (`compiler/main.vyn`):**
   - Thêm cờ `--timings` in breakdown chính xác đến microsecond: `lex | parse | merge | generics | comptime | sema | mir_build | mir_opt | regalloc | emit | link | total`.
   - Thêm cờ `--emit-size-report` (học `cargo-bloat`): in top 30 hàm lớn nhất, kích thước từng section (`.text`, `.rdata`, `.pdata`, `symtab`, `runtime helpers`), tỷ lệ `disp32/disp8`, số lệnh `rel32`.
2. **Differential Compiler Fuzzer (`tools/vynsmith_fuzz.vyn` — viết bằng 100% Pure Vyn):**
   - Sinh ngẫu nhiên chương trình Vyn hợp lệ (biểu thức số học có/không overflow, nhánh lồng nhau, vòng lặp `while`/`for`, `break`/`continue`, struct/SRoA, `mut`/`&T`/`move`, mảng `ByteBuf`/`IntBuf`, đệ quy, hàm nhiều tham số `1..14`, `f64` biên `NaN/-0.0/Inf`, `INT64_MIN`).
   - Biên dịch cùng 1 chương trình qua ma trận: `(-O0, -O2, -O3, -Os, --shield, --simd=scalar)` và đối chiếu **100% exit code + stdout hash**. Mọi sai khác -> tự động thu nhỏ bằng `ddmin` (tái sử dụng `std::sec_test` có sẵn!) và lưu vào `tests/regressions/`.
3. **Win64 SEH & Cross-Target Validation Tests:**
   - Thêm bài test tự động kiểm tra PE `.pdata`/`.xdata` `UNWIND_INFO` khớp chính xác prologue thực tế (đọc cấu trúc PE bằng Pure Vyn).
   - Thêm bài test hàm 10–14 tham số + trả về struct 3–4 fields cho cả `x86-64`, `AArch64`, `WASM32`.

---

### Phase 1: Sửa Bug Độ chuẩn xác Ngay Lập Tức & Quick Wins Không Rủi Ro (Tuần 1–2)

**Mục tiêu:** Chữa ngay 4 bug nghiêm trọng (**S1, S3, S4, S5**) và xóa toàn bộ điểm nghẽn heap churn / copy ngớ ngẩn (**P6**), cắt gần **~50% thời gian biên dịch** ngay trước khi xây `AxMIR`.

1. **Fix S1 — Exact Deduplicated Win64 SEH `UNWIND_INFO` (`compiler/linker/pe.vyn` + `codegen_x86_64.vyn`):**
   - Thay `UNWIND_INFO` cứng duy nhất (`linker_pe.vyn:412-425`) bằng **bảng `UNWIND_INFO` deduplicated theo chữ ký prologue** `(saved_gpr_mask, saved_xmm_mask, frame_size_bucket, has_fp)`.
   - Ghi đủ các `UNWIND_CODE` chuẩn Microsoft x64 ABI (`UWOP_PUSH_NONVOL`, `UWOP_ALLOC_SMALL`/`UWOP_ALLOC_LARGE`, `UWOP_SET_FPREG`, `UWOP_SAVE_XMM128`).
   - Vì nhiều hàm dùng chung chữ ký prologue, tổng kích thước `.xdata` chỉ `< 600 B` nhưng **100% chuẩn Windows SEH/ETW/WinDbg**.
2. **Fix S3 — Mutable Aliasing Exclusivity (`E0205`) (`compiler/sema/perceus.vyn`):**
   - Trong `verify_fn_call_sig` (`sema_perceus.vyn:800-885`), kiểm tra cặp đối số cùng trỏ về 1 root local variable `rlb`: nếu có `>= 2` đối số cùng root và ít nhất 1 đối số là `pmode_mut()` -> báo lỗi biên dịch **`E0205`** (mutable aliasing violation). Chấm dứt hoàn toàn lỗi mất dữ liệu writeback âm thầm!
3. **Fix S4 — Sửa Bug `-Os` (`compiler/middle/vynir_opt.vyn`):**
   - Sửa `ir_pass_auto_inline` (`ir_opt.vyn:476-526`): ở `-Os` (`opt_level == 4`), đặt `eff_budget = 2` nếu `ccnt > 4`, `eff_budget = 0` nếu `ccnt > 12` (chỉ inline single-caller hoặc hàm 1–2 lệnh nhỏ hơn chính lệnh `CALL` 5B!).
   - Bật **SRoA** và **dead-branch pruning** cho `-Os` (`opt_level >= 2`, bao gồm `4`), vì SRoA loại bỏ hoàn toàn lệnh đọc/ghi struct trên stack -> **vừa nhanh hơn vừa nhỏ hơn**!
4. **Fix S5 — Iterative Post-Inline / Post-Fold Whole-Program DCE (`ir_opt.vyn` + `codegen_x86_64.vyn`):**
   - Tách dead-branch pruning chạy TRƯỚC/SAU inline, sau đó chạy lại `mark_reachable_fns_ax` (chỉ coi hàm được inline **thực sự bị thay thế tại mọi call site** là chết -> xóa hẳn khỏi danh sách phát mã!).
   - Đồng thời kiểm tra khi `try_emit_inline_call_ax` thành công 100% call sites của hàm `fidx` -> đánh dấu `fidx` không cần phát thân độc lập (nếu không phải `main`/`@export`/address-taken).
5. **Fix P6 — Triệt tiêu 526 MB+ Compiler Heap Churn & Byte-by-Byte Copies:**
   - `codegen_x86_64.vyn:10364`: Đưa `vars`, `drops`, `breaks` vào `CodegenCtx` làm reusable buffers -> `ibuf_truncate(..., 0)` đầu mỗi hàm (**xóa 526 MB heap churn**).
   - `ir_opt.vyn:1402, 1536, 1755`: Dùng slice trong `arena` có sẵn thay cho `ibuf_new(3)` mỗi binop và `ibuf_new(32768)` x2 mỗi vòng `while`.
   - `sema_perceus.vyn:2451, 2519, 2554, 2601`: Dùng 1 stack `move_snaps: IntBuf` theo kiểu push/truncate thay vì `ibuf_new` ở mỗi `if`/`while`/`for`.
   - `linker_pe.vyn:494-500` & `codegen_x86_64.vyn:11241`: Thay vòng `while` copy từng byte bằng bulk `buf_push_buf` / `mem_copy` (tốc độ copy 2.6 MB từ ~15 ms -> `< 0.3 ms`).
   - Dọn rác prologue ngay: chỉ phát `ENDBR64` trên `main`, `@export`, và hàm address-taken (`-3 KB`); chỉ phát `__chkstk` khi `aligned_frame >= 4096` (không vá 6B NOP, dùng `sub rsp, imm8` 4B khi `frame <= 127` -> `-8 KB`); tắt `mc_align16` cho hàm lạnh ở `-Os` (`-5.7 KB`); giảm floor frame tối thiểu từ `96 B` xuống `0 B` cho hàm lá không gọi con và `32 B` shadow space tối thiểu cho Win64 non-leaf.

**Kết quả dự kiến ngay sau Phase 1:** `vync` tự biên dịch giảm từ `754 ms` -> **`~380–440 ms`**, `vync_os.exe` nhỏ hơn `vync_o2.exe` ít nhất **120–200 KB**, 0 bug S1/S3/S4/S5!

---

### Phase 2: `SymbolId(u32)` Interning, Bảng Hash $O(1)$ & Frontend Nhanh (Tuần 2–3)

**Mục tiêu:** Đưa thời gian Frontend + Sema (`vync check compiler/main.vyn`) từ `250 ms` xuống **`< 85 ms`** (**~3x nhanh hơn**).

1. **True String Interner (`SymbolId: u32`) trong `compiler/frontend/ast.vyn`:**
   - Thay `pool_intern_str` append mù quáng bằng bảng băm mở địa chỉ (open-addressed FNV-1a, load factor `<= 0.5`, lưu `[sym_id -> (soff, slen, hash)]`).
   - Mọi token định danh (`tk_ident`) trong `lexer.vyn` nhận ngay `sym_id: u32` duy nhất!
   - Toàn bộ so sánh tên biến/hàm/struct/field trong `sema_perceus.vyn`, `generics.vyn`, `ir_opt.vyn`, `codegen_*.vyn` chuyển từ `pool_str_eq2(...)` (vòng lặp byte) thành **`id1 == id2` (1 lệnh `CMP`)**!
2. **Thay mọi tra cứu $O(N)$ / $O(N^2)$ bằng $O(1)$ Hash Index:**
   - `main.vyn:44` `has_decl_named` & `is_rel_mod_loaded`: đổi sang HashSet trên `SymbolId`.
   - `sema_perceus.vyn:82` `find_struct_method_idx`: đổi từ quét $O(F)$ toàn bộ hàm sang HashMap `(struct_idx, method_sym_id) -> fidx`.
   - `sema_perceus.vyn:700` `local_find` & `codegen_calls.vyn:88` `cg_var_find`: đổi sang bảng tra cứu `sym_id -> stack_of_bindings` (mảng kích thước `max_sym_id` tái sử dụng O(1) push/pop khi vào/ra block — chuẩn kỹ thuật của Clang/GCC/rustc, tra cứu biến cục bộ đúng **$O(1)$** thay vì duyệt mảng tuyến tính!).
3. **Tối ưu Lexer (`compiler/frontend/lexer.vyn`):**
   - `classify_keyword`: chuyển sang bảng hash hoàn hảo (perfect hash) trên `(len, first_byte, last_byte)` hoặc 64-bit packed SWAR key (mọi keyword dài `<= 8` byte nhét gọn vào 1 thanh ghi `i64` -> so sánh 1 lệnh duy nhất!).
   - Quét khoảng trắng / comment / chuỗi bằng vòng lặp 8-byte SWAR.
4. **Module Parse Cache (Optional In-Memory / Content-Hash):**
   - Giữ kiến trúc **0 file rác trong thư mục dự án**; trong chế độ `vync mcp` (persistent server) và `vync watch`/`test`, cache AST các module `std/*.vyn` theo FNV-1a content hash trong RAM -> `vync check` lặp lại giảm từ `250 ms` xuống **`< 5 ms`**!

---

### Phase 3: Xây dựng `AxMIR` (Flat-Arena CFG + Block-Argument SSA) & Tập Pass Tối ưu Cốt lõi (Tuần 3–6)

**Mục tiêu:** Thay thế nền tảng đột biến AST cũ bằng Mid-Level SSA IR chuẩn công nghiệp — giải quyết tận gốc **P1, P3, P7** và tăng tốc **2x–7x** các bài toán tổng quát (`B4`, `B5`, `B6`, `B9`).

1. **Module mới `compiler/middle/mir.vyn` + `compiler/mir_lower.vyn` (~1,800 LOC):**
   - Xây dựng SSA trực tiếp 1 pass từ AST theo thuật toán **Braun et al. (CC 2013: "Simple and Efficient Construction of Static Single Assignment Form")** — **không cần tính dominator tree hay dominance frontier trước**, tự động chèn và tối giản Block Arguments!
   - Gắn ngay `mir_verify()` kiểm tra 100% tính đúng đắn SSA, kiểu dữ liệu, dominance và Zero-UB invariants.
2. **Module mới `compiler/mir_opt.vyn` — 8 Pass Phẫu thuật $O(N)$ (học tinh hoa Go SSA + Java C2 + Rust MIR + Clang):**
   - **Pass 1 — Closed-World Devirtualization (từ Graal Native Image):** Mọi lời gọi phương thức trên `interface` có đúng 1 concrete struct implementor sống được chuyển thành `call_direct` tĩnh; interface có `2` implementors dùng inline 1-branch guarded devirt.
   - **Pass 2 — Sparse Conditional Constant Propagation (SCCP — Wegman & Zadeck):** Kết hợp lan truyền hằng + cắt nhánh chết đồng thời trên đồ thị SSA (xử lý được hằng xuyên qua vòng lặp và block arguments, mạnh hơn nhiều lần so với gập cục bộ trên AST).
   - **Pass 3 — Cost-Aware SSA Inliner hỗ trợ `mut`, `&T`, và `move` (Fix P3):**
     - Hoạt động ở tầng `AxMIR` nên tham số `mut` chỉ là truyền con trỏ/SSA value bình thường, **không bị giới hạn `pmode_val()`** như AST inliner cũ!
     - Tự động inline `spsc_try_push(mut q, v)`, `dvec_push(mut v, x)`, `sha256_compress`, `buf_get`/`ibuf_get` trong vòng lặp nóng!
     - **Cost model tách bạch rõ theo `-O`:**
       - `-O0`: tắt auto-inline (chỉ inline `@inline(always)`).
       - `-O2`: inline single-caller (`cost <= 40`), hot loop callee (`cost <= 22`), multi-site nhỏ (`cost <= 12`, giảm dần theo `call_cnt`).
       - `-O3`: tăng ngân sách hot-loop lên `48`, cho phép inline xuyên 3 tầng.
       - `-Os`/`-Oz`: chỉ inline khi `estimated_inlined_bytes <= callsite_overhead_bytes` (hoặc single-caller **chắc chắn bị xóa thân gốc bởi Post-Inline DCE** -> tổng dung lượng binary **giảm ròng**, không bao giờ tăng!).
   - **Pass 4 — Connection-Graph Escape Analysis + SRoA + Stack Allocation (từ Java HotSpot C2 — Fix P7):**
     - Phân tích đồ thị kết nối trong hàm (sau inlining):
       - **NoEscape Struct:** Tách hoàn toàn các trường thành SSA scalar values (SRoA toàn diện, kể cả struct có trường lồng nhau hoặc tham số `mut` sau khi inline).
       - **NoEscape Fixed-Cap `ByteBuf`/`IntBuf` (`cap <= 4096`):** Chuyển đổi `h_buf_new(cap)` + `buf_free` thành **`stack_alloc`** trực tiếp trên stack frame (0 `HeapAlloc`, 0 `HeapFree`, 0 syscall!). Đây là chìa khóa kéo `B9` HTTP+JSON từ `149 ms / 416 MB RSS` xuống **`~25 ms / < 16 MB RSS`**!
   - **Pass 5 — GVN / CSE + Algebraic Simplification + Copy Propagation + DSE:**
     - Dominator-scoped hash table cho GVN $O(1)$ (không cấp phát `ibuf_new(3)`!).
     - Strength reduction chuẩn Zero-UB (nhân hằng -> `LEA`/`SHL`, chia/mod hằng dương hoặc unsigned -> Hacker's Delight magic multiply, `x & (2^k - 1)`).
     - Dead Store Elimination bảo vệ tuyệt đối `VOLATILE_ZERO` (`emit_wipe_secrets_ax`) và các side-effect IO/atomic.
   - **Pass 6 — General Loop Optimizer (LICM + Induction Variable Strength Reduction + Sound Range-Check Elimination):**
     - Phát hiện natural loops từ CFG back-edges.
     - LICM tổng quát: chỉ hoist biểu thức **trap-free** (hoặc đảm bảo chạy >= 1 lần với guard trước vòng lặp), tuyệt đối không hoist `sdiv`/`load` vượt qua nhánh điều kiện không an toàn (tránh lỗi C2/Alive2!).
     - **Sound RCE (Range-Check Elimination):** Chứng minh cận chỉ số `0 <= i < buf.len` với biến đếm đơn điệu không tràn (có pre-loop check `end <= buf.len` khi `end` là loop-invariant) -> loại bỏ bounds check bên trong thân vòng lặp mà vẫn **trap chính xác 100%** khi vi phạm biên!
   - **Pass 7 — CFG-Based Perceus Drop Elaboration + Perceus Reuse Tokens:**
     - Chèn `drop` chính xác trên từng nhánh CFG thay vì zero toàn bộ frame bằng `rep stosq` ở prologue!
     - **Perceus Reuse Specialization:** Khi một đường đi thực thi có `drop(buf_a)` rồi ngay sau đó `alloc(buf_b)` cùng lớp kích thước mà không bị alias -> phát lệnh `reuse_inplace(buf_a)` tái sử dụng vùng nhớ trực tiếp (**0 allocator lock, 0 syscall**) — biến Perceus từ "chỉ giải phóng 0-GC" thành **tối ưu cấp phát nhanh ngang arena thủ công**!
   - **Pass 8 — Post-Inline Iterative Whole-Program DCE:**
     - Chạy lại reachability từ `main`/`@export`/`@test` trên `AxMIR` đã tối ưu -> loại bỏ 100% hàm single-caller đã inline, nhánh chết, vtable method không dùng, struct metadata và runtime helper dư thừa.

---

### Phase 4: Unified LIR, SSA Register Allocator, Stack-Slot Coloring, Hybrid ABI & Multi-Target Parity (Tuần 6–9)

**Mục tiêu:** Đập tan điểm nghẽn **832 KB `[rbp+disp]` spill tax (P2)**, xóa bỏ **Fast-ABI 6-slot cliff (P4)**, và **chữa dứt điểm bug AArch64 (S2)** bằng 1 backend LIR thống nhất.

1. **SSA Linear-Scan / Tree-Scan Register Allocator (`compiler/lir_regalloc.vyn`):**
   - Tính Live Intervals chính xác theo số thứ tự lệnh trong RPO (Reverse Post-Order), mở rộng vòng đời qua loop back-edges (thuật toán **Wimmer & Mössenböck 2010** dùng trong HotSpot C1 & Cranelift!).
   - **Toàn bộ tập thanh ghi khả dụng:**
     - `x86-64`: 14 GPRs (`RAX, RCX, RDX, RBX, RSI, RDI, R8..R15`; `RSP` stack, `RBP` chỉ dùng khi cần frame pointer!) + 16 XMM/YMM (`XMM0..15`).
     - `AArch64`: 26 GPRs (`X0..X28` trừ `X18` platform reg trên macOS/Win) + 32 SIMD/FP (`V0..V31`).
   - **Register Coalescing:** Hợp nhất thanh ghi nguồn/đích cho copy và Block Arguments khi live ranges không giao nhau -> xóa hàng chục nghìn lệnh `mov reg, reg`.
   - **Rematerialization:** Hằng số nguyên/float nhỏ, địa chỉ `.rdata`, địa chỉ stack slot được tính lại trực tiếp thay vì spill xuống stack!
   - **Tác động dự kiến:** Cắt **65%–75%** tổng số lần truy cập stack `[rbp+disp]` -> giải phóng **~500–650 KB `.text`** trên `vync.exe` và đưa `B5` SHA-256 (8 biến trạng thái `a..h` nằm gọn trong GPR!) tiệm cận tốc độ Rust/C++ (`14–19 ms`)!
2. **Stack-Slot Coloring + Hot-First `disp8` Sorting (`stackalloc.go` style):**
   - Các giá trị thực sự phải spill được **tô màu (graph/interval coloring)** để **tái sử dụng chung stack slot** khi vòng đời không chồng lấn -> giảm kích thước stack frame của các hàm lớn (như `emit_stmt_ax`, `try_emit_v7_domain_intrinsic`) từ hàng chục KB xuống còn vài trăm byte!
   - Sắp xếp các stack slot theo **tần suất truy cập giảm dần (có nhân hệ số `10^loop_depth`)** đặt gần `[RBP-8 .. RBP-128]` (hoặc `[RSP+0 .. RSP+120]`) -> **>90% lệnh spill còn lại dùng mã hóa 4-byte `disp8` thay vì 7-byte `disp32`!**
3. **Hybrid Register + Stack-Overflow Internal Calling Convention (Fix P4):**
   - **Tham số vào:** Tối đa **8 GPR** (`RCX, RDX, R8, R9, R10, R11, RSI, RDI` trên x86-64; `X0..X7` trên AArch64) + **8 XMM/FP** (`XMM0..7` / `D0..D7`); tham số vượt quá 8 được đẩy thẳng theo thứ tự lên stack gọn nhẹ — **XÓA BỎ HOÀN TOÀN cơ chế `arg_buf`/`ret_buf` copy 2 lần!**
   - **Giá trị trả về:** Trả về trực tiếp trong **`RAX:RDX:R8:R9`** (tối đa 4 words / 32 bytes — phủ 99% `str`, `ByteBuf`, `IntBuf`, `Option[T]`, `T ! i64`, `Vec3`/`Vec4`/`Quat`!); struct `> 32 B` mới dùng hidden sret pointer trong `RCX` (chuẩn SysV/Win64).
   - Giữ nguyên trampoline C-ABI (`@export`, `extern`, FFI) ở ranh giới ngoài -> **100% tương thích ngược FFI/DLL/C-import**.
4. **Leaf Frame Omission, True Shrink-Wrapping & Tail-Call Optimization (TCO):**
   - **Leaf Frame Omission:** Hàm lá không gọi con và không spill stack -> **0 byte prologue/epilogue frame** (không `push rbp`, không `mov rbp, rsp`, không `sub rsp`! Ví dụ `fn add(a, b) -> i64 { return a + b }` chỉ còn đúng 2 lệnh `lea rax, [rcx + rdx]; ret` = **5 bytes**!).
   - **True Shrink-Wrapping:** Chỉ lưu/khôi phục callee-saved registers tại điểm nhập của nhánh thực sự dùng chúng (nhanh hơn hẳn cho các hàm có fast-path early return như cache hit / null guard).
   - **Tail-Call Optimization (TCO):** Tự động chuyển mọi lời gọi đuôi có cùng hoặc nhỏ hơn số stack-arg thành **`JMP callee`** (0 tăng stack, đệ quy đuôi không bao giờ stack overflow, giảm code size).
5. **Unified Multi-Target Lowering — Fix S2 (AArch64 / RISC-V 64 / WASM32):**
   - Hạ `AxMIR` + `LIR` thống nhất xuống `codegen_arm64_rv64.vyn` và `backend_gpu_wasm.vyn`:
     - Hỗ trợ đầy đủ số lượng tham số bất kỳ (`p_cnt > 8` qua stack overflow ABI), multi-slot structs/strings, Perceus drops, SRoA, Inlining, Escape Analysis và Register Allocation trên **AArch64** và **RISC-V 64**!
     - Trên `WASM32`: hạ trực tiếp từ `AxMIR` SSA đã tối ưu + slot coloring -> giảm số lượng `local.get`/`local.set` và thu nhỏ kích thước `.wasm` thêm 25%–40%!
6. **Gỡ bỏ dần các AST Pattern Matcher mong manh (~3,500 LOC trong `codegen_x86_64.vyn`):**
   - Giữ lại các intrinsic SIMD/AI chuyên dụng (`Table[T]` SoA AVX2/NEON, GEMM/Q4/Q8/BitNet/BNN, CUDA PTX, FAISS), nhưng thay các pattern matcher cứng dễ vỡ (như `try_emit_fast_rec_fn_ax`, `try_emit_heap_sift_3_ax`, unroll ad-hoc) bằng **General Loop Vectorizer (SLP + simple counted loop vectorization) + SSA RA + TCO + LICM** tổng quát chạy tốt trên **mọi** chương trình người dùng!

---

### Phase 5: Peephole, Iterative Branch Relaxation, Zero-Impact Binary Minimization & Parallel Codegen (Tuần 9–11)

**Mục tiêu:** Ép dung lượng binary đầu ra xuống **thấp nhất có thể mà 0% ảnh hưởng app**, hoàn thiện tốc độ cấp phát runtime (`B7`) và biên dịch đa luồng (`< 120 ms`).

1. **Iterative x86-64 Branch Relaxation (`compiler/codegen/mc_relax.vyn`):**
   - Khi emit 1 hàm, biểu diễn chuỗi machine code bằng danh sách mảnh (fragments) + jump records `(frag_id, opcode, target_label)`.
   - Chạy vòng lặp hội tụ (thường chỉ **2–3 lượt**, $O(N)$): mọi `Jcc` (`0F 8x`, 6B) và `JMP` (`E9`, 5B) có đích nằm trong `[-128, +127]` được co xuống `7x` (2B) / `EB` (2B).
   - **Tiết kiệm thực đo dự kiến:** **~130–160 KB** riêng trên `vync.exe` (và giảm 6%–10% `.text` trên mọi app x86-64), đồng thời tăng tốc chạy thực tế nhờ tăng mật độ I-cache / uop-cache!
2. **Machine-Level Peephole Optimizer (`compiler/codegen/mc_peephole.vyn`):**
   - `mov rax, 0` (7B/10B) -> `xor eax, eax` (2B).
   - `mov r64, imm32_unsigned` (7B–10B) -> `mov r32, imm32` (5B, tận dụng zero-extend ngầm định của x86-64!).
   - Gộp `shl + add` / `add + add` thành `lea r, [base + idx*scale + disp]`.
   - Loại bỏ `mov reg, reg` tự thân, cặp `store [slot], rax; load rax, [slot]` liên tiếp, `cmp reg, 0` -> `test reg, reg`, và `test` dư ngay sau phép ALU đã đặt cờ `ZF/SF`!
   - Dùng lệnh `CMOVcc` cho nhánh ngắn không có side-effect (giảm branch misprediction trên `B6` HashMap và `sort`).
3. **Zero-Impact Linker & Binary Minimization (`linker_pe.vyn`, `linker_unix_bare.vyn`):**
   - **Safe Identical Code Folding (Safe ICF — học LLD):** Hash `(machine_bytes + normalized_relocations)` của từng hàm không bị lấy địa chỉ phân biệt (hoặc mọi hàm nếu không so sánh function pointer equality); gộp toàn bộ hàm trùng hệt nhau (đặc biệt từ monomorphization generics & error/drop wrappers) về 1 bản duy nhất và cập nhật fixup. **0% thay đổi hành vi, 0% overhead runtime!**
   - **Cold-Path Outlining & Shared Epilogue Millicode (chế độ `-Os`/`-Oz`):**
     - Gom các nhánh cold bounds-check/overflow trap về 1 local stub dùng chung (`2B jcc rel8` -> `5B call h_sec_trap`).
     - Ở `-Os`/`-Oz`, các epilogue dài (restore 4+ callee-saved regs + `pop rbp; ret`) được gộp thành 1 shared tail thunk (`jmp __ax_epilog_r12_r15`, 5B thay vì 16–24B/hàm).
   - **`.rdata` String Tail-Merging + SIMD Constant Pool Dedup:**
     - Sắp xếp chuỗi theo thứ tự đảo ngược (suffix sort) -> chuỗi ngắn là hậu tố của chuỗi dài (ví dụ `".vyn\0"` nằm trong `"main.vyn\0"`) chia sẻ chung byte!
     - Deduplicate toàn bộ hằng `f64`/`f32`/16B/32B SIMD trong `.rdata`.
   - **Compact Backtrace Symbol Table + `--strip` / `--backtrace=compact|full|none`:**
     - Nén bảng symbol trong `.rdata`: lưu `delta_size` bằng **ULEB128** thay cho 2x `u32` (giảm từ `16 B/fn` xuống `~4–5 B/fn`) + nén chuỗi tên hàm bằng prefix-delta (tên hàm trong cùng module chia sẻ chung prefix `emit_`, `ir_`, `std_`, `mc_` -> giảm **60%–70%** dung lượng `.rdata` symbol table mà **vẫn giữ 100% stack backtrace chuẩn xác**!).
     - Thêm cờ `--strip` (`--backtrace=none`): loại bỏ toàn bộ bảng tên hàm khỏi `.rdata` khi build production/embedded tối giản (vẫn giữ exit code `101` + địa chỉ offset PIE để decode offline bằng `.map`!).
   - **Cân bằng `@shield` (không làm phình không cần thiết):**
     - Giữ nguyên 100% bảo mật `@shield` (PEB anti-debug + polymorphic MBA + integrity MAC), nhưng gom phần kiểm tra lặp 70 byte thành inline-stub nhỏ gọn có polymorphic call-key để giữ chống-patch mạnh mà không phình `.text` ở mọi hàm.
   - **ELF64 & Mach-O 64 Tight Packing (Strict W^X):**
     - ELF64: giữ nguyên ghép header + `.text` chung trang đầu (`p_offset % 4096 == p_vaddr % 4096`), không tạo khoảng padding thừa giữa các segment -> `hello_linux <= 768 B`, `vync-linux-x64` giảm ~55%.
     - Mach-O 64: dùng `S_ZEROFILL` cho `.bss` (0 byte đĩa) và nén bảng symbol; lưu ý Apple Silicon bắt buộc `16 KB` page alignment nên các binary cực nhỏ (`hello`) có sàn cứng `16 KB`, nhưng binary thực tế (`vync-macos-arm64`, desktop apps) sẽ giảm mạnh **40%–55%**.
4. **Thread-Local Small-Block Slab Magazine trong Runtime (`codegen_runtime.vyn` — Fix `B7` & `B9`):**
   - Bổ sung bộ đệm LIFO magazine siêu nhẹ (cho các lớp kích thước `<= 4096 B`, 64–128 slots per-size-class, cấp phát từ chunk lớn) vào `h_alloc_mem_raw`/`h_free_mem` (chỉ phát mã khi app có dùng allocator!).
   - Cắt chi phí `B7` (500K x 4KB alloc+free) từ `94.67 ms` xuống **`22–32 ms`** (ngang C++ `24.75 ms` & Rust `25.73 ms`) với **0 B memory leaks** và `< 4 MB` RSS.
5. **Parallel Per-Function `AxMIR` + LIR + Emit (`--jobs=N`, mặc định auto):**
   - Sau bước Whole-Program Devirt/Inline/DCE, chia danh sách `live_fns` cho pool worker threads (tái sử dụng thread pool native sẵn có của Vyn).
   - Mỗi thread viết vào local `(code_buf, rdata_buf, fixups)` độc lập, sau đó **nối theo đúng thứ tự `fidx = 0..f_cnt-1`** -> đảm bảo **100% deterministic output (`SHA256(s2) == SHA256(s3)`)** bất kể số core hay thứ tự hoàn thành của thread!

---

### Phase 6: Xác minh Toàn diện, Differential Fuzzing 100K & Release Gate (Tuần 11–12)

**Mục tiêu:** Chứng minh độ ổn định tuyệt đối trước khi đề xuất merge nhánh `compiler_performance_optimization_plan`.

1. **100,000-Program Differential Fuzzing Campaign (`VynSmith`):**
   - Chạy 100K chương trình ngẫu nhiên qua toàn bộ tổ hợp: `(-O0, -O2, -O3, -Os, --shield, --simd=scalar)` × `(win-x64, linux-x64, wasm32)`.
   - Tiêu chí chấp nhận: **0 mismatch, 0 ICE (internal compiler error), 0 `mir_verify()` failure**.
2. **Alive2-Style Bounded Equivalence Check:**
   - Kiểm chứng tự động bằng bộ giải / vét cạn bit-width nhỏ (`i8`/`i16` biên đầy đủ + các điểm biên `i64`: `0, 1, -1, INT_MIN, INT_MAX, INT_MIN+1, INT_MAX-1`) cho 100% quy tắc algebraic folding, strength reduction, division magic multiply, và peephole x86-64.
3. **Full Regression & Zero-App-Impact Certification:**
   - 3-stage bootstrap bit-exact: `SHA256(vync_s2.exe) == SHA256(vync_s3.exe)` và `SHA256(vync_s2_mt.exe) == SHA256(vync_s2_1t.exe)` (kiểm chứng tính xác định đa luồng!).
   - `85/85` `tests/pass/*.vyn` + `42/42` `tests/fail_compile/*.vyn` + toàn bộ `examples/*.vyn` (GUI WebView/Photon, MCP Server, CUDA, Ring0/Ring3, AI Quant) build và pass bit-exact parity.
   - Chạy lại toàn bộ `B1–B16`, `bench_multilang`, `bench_hard`, `bench_30_suite` và cập nhật `docs/BENCHMARK_REPORT.md`.

---

## Phần V — Bảng Dự toán Giảm Dung lượng Byte-by-Byte (Zero App Impact)

Áp dụng trực tiếp trên số liệu thực đo của **`vync_o2.exe` (`2,657,280 B`)**:

| Hạng mục tối ưu | Dung lượng tiết kiệm ước tính trên `vync.exe` | Ảnh hưởng hành vi App | Ảnh hưởng tốc độ chạy |
| :--- | ---: | :---: | :---: |
| **1. SSA Register Allocation + Coalescing + Remat** (xóa 65–75% trong `832 KB` `[rbp+disp]` spills) | **`-520 đến -640 KB`** | **0%** | **+40% đến +400% NHANH HƠN** |
| **2. Stack-Slot Coloring + Hot-First `disp8` Sorting** (chuyển 90% spills còn lại từ 7B `disp32` -> 4B `disp8`) | **`-90 đến -130 KB`** | **0%** | **+5% đến +15% NHANH HƠN** |
| **3. Iterative Branch Relaxation** (`55,150` lệnh `rel32` -> `rel8` 2B) | **`-130 đến -160 KB`** | **0%** | **+3% đến +8% NHANH HƠN** (I-cache) |
| **4. Machine Peephole (`xor eax,eax`, `mov r32`, `lea`, redundant `mov/test`)** | **`-110 đến -160 KB`** | **0%** | **+5% đến +15% NHANH HƠN** |
| **5. Hybrid 8-GPR/8-XMM ABI + Leaf Frame Omission + TCO** (xóa `arg_buf`/`ret_buf` double-copy & 96B leaf frames) | **`-140 đến -200 KB`** | **0%** | **+10% đến +35% NHANH HƠN** |
| **6. Post-Inline Iterative DCE + Fix `-Os` Budget + SRoA** (xóa hàm single-caller đã inline & nhánh chết) | **`-70 đến -120 KB`** | **0%** | **+5% đến +15% NHANH HƠN** |
| **7. Safe ICF (Identical Code Folding) + Generic Layout Polymorphization** | **`-60 đến -110 KB`** | **0%** | **0% hoặc +2% (I-cache)** |
| **8. Prologue Cleanup (`__chkstk` NOP, `ENDBR64` chỉ indirect, `mc_align16` cold ở `-Os`)** | **`-20 đến -30 KB`** | **0%** | **0%** |
| **9. `.rdata` Tail-Merge Strings + Delta/LEB128 Symtab (`-O2`) / `--strip` (`-Os`)** | **`-25 KB` (`-O2`) / `-40 KB` (`-Os --strip`)** | **0%** *(backtrace vẫn hoạt động 100% ở `-O2`!)* | **0%** |
| **10. Cold-Path Outlining & Shared Epilogue Millicode (chỉ `-Os`/`-Oz`)** | **`-180 đến -280 KB` (thêm cho `-Os`/`-Oz`)** | **0%** | `-1%` đến `-3%` ở hàm lạnh |
| **TỔNG KẾT DỰ BÁO `vync.exe`** | **`2.66 MB` -> `~1.15–1.35 MB` (`-O2`, -50–57%)** / **`~0.85–1.05 MB` (`-Os --strip`, -60–68%)** | **0% thay đổi hành vi** | **Nhanh hơn 2x–8x tổng quát** |

---

## Phần VI — Quản trị Rủi ro & Biện pháp Phòng ngừa (Stability Guardrails)

| Rủi ro tiềm ẩn | Mức độ | Biện pháp phòng ngừa bắt buộc |
| :--- | :---: | :--- |
| **Gãy 3-stage self-hosting bootstrap khi chuyển sang `AxMIR`** | Cao | Chuyển đổi theo cơ chế **dual-backend có cờ `--ir=v2` trong suốt Phase 3–4**: giữ nguyên đường ống cũ làm đối chứng (oracle) để chạy differential test từng hàm cho đến khi `AxMIR` pass 100% `85/85` + `42/42` + 3-stage bootstrap rồi mới bật mặc định và gỡ code cũ. |
| **Miscompilation ngầm do tối ưu SSA / Peephole / RCE** | Cao | Thiết kế **Zero-UB `AxMIR`** + `mir_verify()` sau mọi pass + `VynSmith` differential fuzzing 100K chương trình (`-O0` vs `-O2/-O3/-Os/--shield`) + kiểm chứng bảo toàn `VOLATILE_ZERO` cho mật mã/secrets. |
| **Mất tính xác định (non-determinism) khi biên dịch đa luồng** | Trung bình | Cấm tuyệt đối dùng địa chỉ con trỏ làm khóa hash (chỉ dùng `SymbolId`/FNV-1a); gom kết quả các worker threads theo thứ tự tăng dần cố định `fidx = 0..N-1`; kiểm chứng `SHA256(1T) == SHA256(MT)` trong CI. |
| **Tăng thời gian compile khi thêm nhiều pass tối ưu** | Trung bình | Toàn bộ `AxMIR` dùng mảng phẳng `IntBuf` với `ResourceArea` reset $O(1)$ không cấp phát; giới hạn cứng số pass $O(N)$ (chỉ ~8 pass); chạy `-O0` bỏ qua toàn bộ pass tốn kém trừ `DCE-0`; đo `--timings` chặn mọi PR làm chậm biên dịch. |
| **Suy giảm bảo mật (`W^X`, `@shield`, `E0501..E0503`, bounds trap)** | Nghiêm trọng | Tuyệt đối không gộp `.text` (RX) với `.data` (RW); giữ nguyên mọi kiểm tra taint/cap/unsafe ở frontend; giữ nguyên trap semantics khi RCE không chứng minh được 100% an toàn; chạy lại toàn bộ `37_security_hardening_audit.vyn` và `std::sec_test` ở mỗi phase. |
| **Xung đột với các nhánh đang phát triển khác (`master`, `vyn_extreme_performance_optimization`)** | Thấp | Thực hiện toàn bộ trên nhánh độc lập `compiler_performance_optimization_plan` và các nhánh con `opt/p0..p6`; chỉ tích hợp vào `master` sau khi vượt qua trọn vẹn Phase 6 Release Gate. |

---

## Phụ lục: Đối chiếu Nhanh các Tệp Cốt lõi sẽ Chỉnh sửa / Tạo mới

| Tệp trong `compiler/` | Vai trò trong Kế hoạch v2.0 | Phase |
| :--- | :--- | :---: |
| `compiler/frontend/ast.vyn` | Thêm `SymbolId(u32)` hash interner thay thế `pool_intern_str` append trùng | P2 |
| `compiler/frontend/lexer.vyn` | Keyword perfect-hash / SWAR 8-byte scanner phát trực tiếp `SymbolId` | P2 |
| `compiler/main.vyn` | `--timings`, `--emit-size-report`, `--strip`, `--backtrace=...`, `--jobs=N`, hash `has_decl_named` | P0, P2, P5 |
| `compiler/sema/perceus.vyn` | Fix **S3 (`E0205` aliasing)**, reusable `move_snaps` arena, $O(1)$ `SymbolId` method & local lookup | P1, P2 |
| `compiler/sema/generics.vyn` | Layout-based Polymorphization cho kiểu 8-byte + structural hash dedup | P5 |
| `compiler/middle/vynir_opt.vyn` | Fix **S4 (`-Os`)**, **S5 (post-inline DCE)**, **P6 (LICM/GVN arena)** trong P1; nâng cấp/thay thế bởi `mir_opt.vyn` ở P3 | P1, P3 |
| **`compiler/middle/mir.vyn`** *(mới)* | Flat-Arena CFG + Block-Argument SSA `AxMIR`, Zero-UB opcodes, `mir_verify()` | P3 |
| **`compiler/mir_lower.vyn`** *(mới)* | Single-pass Braun AST -> `AxMIR` lowering | P3 |
| **`compiler/mir_opt.vyn`** *(mới)* | Devirt, SCCP, `mut`/`&T`/`move` Inliner, Escape/StackAlloc/SRoA, GVN/DSE, LICM/IVSR/RCE, Perceus Reuse, Post-Inline DCE | P3 |
| **`compiler/lir_regalloc.vyn`** *(mới)* | SSA Linear-Scan/Tree-Scan RA, Coalescing, Remat, Stack-Slot Coloring & `disp8` Sorting | P4 |
| **`compiler/codegen/mc_relax.vyn`** *(mới)* | Iterative x86-64 Branch Relaxation (`rel32 -> rel8`) + Machine Peephole | P5 |
| `compiler/codegen/x86_64/` | Reusable `vars/drops/breaks`, Hybrid 8-GPR/8-XMM ABI, Leaf Omission, Shrink-Wrap, TCO, Parallel Fn Emit | P1, P4, P5 |
| `compiler/codegen/calls.vyn` | Chuyển inlining lên `AxMIR`, giữ intrinsic SIMD/AI/GPU và FFI/C-ABI boundary | P3, P4 |
| `compiler/codegen/arm64.vyn` | Fix **S2**: hạ trực tiếp từ `AxMIR`/`LIR` hỗ trợ đầy đủ `>8` params, multi-slot structs, Perceus drops | P4 |
| `compiler/backend/wasm.vyn` | Hạ `WASM32` từ `AxMIR` đã tối ưu + slot coloring | P4 |
| `compiler/codegen/runtime_core.vyn` | Thread-local small-block slab magazine (giữ 0 B leak & 3 MB RSS), compact backtrace decoder | P5 |
| `compiler/linker/pe.vyn` | Fix **S1 (exact deduplicated SEH `UNWIND_INFO`)**, `mem_copy` sections, Safe ICF, String Tail-Merge, Delta/LEB128 symtab | P1, P5 |
| `compiler/linker/unix_bare.vyn` | Safe ICF, String Tail-Merge, compact symtab, tight W^X ELF64/Mach-O 64 layout | P5 |
| **`tools/vynsmith_fuzz.vyn`** *(mới)* | Differential compiler fuzzer (`-O0/-O2/-O3/-Os/--shield/--simd=scalar`) + `ddmin` shrinker | P0, P6 |
| **`tools/verify_gate.vyn`** *(mới)* | Regression gate + PE32+ Win64 SEH `.pdata`/`.xdata` `--strict-seh` auditor | P0, P1, P6 |
| **`tools/alive_check.vyn`** *(mới)* | Alive2-lite bounded equivalence verifier (`i64` boundaries, IEEE-754 `f64`, `dec`, `Result`, `mut`-inline, ICF, TCO) | P6 |

---

## Phần VII — Kết quả Thực đo & Bảng Điểm Nghiệm thu Phase 0–6 (`compiler_performance_optimization_plan`)

Tất cả số liệu dưới đây được đo trực tiếp trên nhánh cô lập `compiler_performance_optimization_plan` (so sánh `baseline master @ be3058a` vs bản hoàn thiện Phase 0–6 tự biên dịch `SHA256(s2) == SHA256(s3)`):

### 1. Lịch sử Commit theo từng Phase (đã review & qua đầy đủ cổng kiểm định)

| Phase | Commit | Trọng tâm triển khai | Cổng kiểm định đạt được |
| :---: | :---: | :--- | :--- |
| **P0** | `b4af1b6` | `--timings`, `--emit-size-report`, `tools/vynsmith_fuzz.vyn`, `tools/verify_gate.vyn` (`--strict-seh`), test 55 | Baseline telemetry + SEH audit (`783` under-described prologues được phát hiện) |
| **P1** | `e5cea07` | Fix **S1** (exact Win64 SEH `UNWIND_INFO` pool), **S3** (`E0205` mut-aliasing), **S4** (`-Os` caps + SRoA), **S5** (on-demand DCE), **P6** (reusable arenas + selective `ENDBR64` + 8B bulk copy) | SEH `783 -> 0`; `E0205` test 43 pass; 109 dead inlined fns bị loại bỏ |
| **P2** | `73990e0` | Canonical FNV-1a string interner (`tokens_ast.vyn`, `lexer.vyn`, `main.vyn`), O(1) user-fn/struct fast-path, zero-churn `sema_perceus.vyn` | Self-compile giảm từ `754 ms -> 437 ms` (`101K LOC/s`) |
| **P3** | `61fc77f` | `compiler/middle/mir.vyn` (SSA `AxMIR` + `--verify-ir`), `mut`-param & multi-slot auto-inliner + aliasing snapshot, stack-promoted `ByteBuf`/`IntBuf`, monomorphic interface devirt, Zero-UB folding + dead pure locals | `--verify-ir`: `0 IR errors`; test 56 pass; `mut`-inline microbench `5.4x–7.2x` nhanh hơn |
| **P4** | `3045ea6` | Hybrid 12-Reg/4-Ret Fast-ABI (`RCX..R11` + `XMM0..5` -> `RAX:RDX:R8:R9`), callee-saved `PUSH/POP` mở khóa toàn bộ 7 khe vàng `disp8`, call-slot recycling, GPR promotion, **TCO** (`JMP rel32`), Fix **S2** (ARM64 `>8` args + multi-slot + `mut` parity) | `vync.exe` `-O2`: `-422 KB` (`-15.1%`); `[rbp+disp32]`: `100,178 -> 63,744`; test 57 pass (2M-deep TCO) |
| **P5** | `c66da37` | `compiler/codegen/mc_relax.vyn`: iterative x86-64 branch relaxation (`Jcc`/`JMP` `rel32 -> rel8` & dead `+0`), prologue `chkstk_nop` & 23B `rep stosq` sled compaction, **Safe ICF**, `.rdata` NUL-safe string suffix tail-merge, true `--strip`/`--backtrace=none` | `jcc32`: `54,496 -> 44,395`; `jmp32`: `6,608 -> 2,628`; `chkstk_nop`: `865 -> 114`; `.rdata`: `-42.8%` với `--strip`; test 58 pass |
| **P6** | *(head)* | `tools/alive_check.vyn` (7-mode bit-exact), `250`-program (`1,500`-run) VynSmith fuzzing, `14/14` examples `--verify-ir` audit, 5-run jitter-free benchmark suite & promoted `bin/vync.exe` | **0 mismatch**, **0 IR errors**, **0 SEH errors**, **SHA256(s2)==SHA256(s3)** |

### 2. Bảng So sánh Tốc độ Biên dịch & Dung lượng Binary (Baseline `master` vs Phase 6)

*(Đo trung vị 3 lần chạy cho tốc độ biên dịch; đối chiếu cùng mã nguồn trên `baseline_master_vync.exe` vs `vync` mới)*

| Workload | Baseline `-O2` | Mới `-O2` | Thay đổi `-O2` | Mới `-Os --strip` | Giảm dung lượng tối đa |
| :--- | ---: | ---: | :---: | ---: | :---: |
| **`vync` self-compile (`46,858 LOC`)** | `2,836,480 B` (`873 ms`) | **`2,322,432 B`** (`563 ms` wall / `463 ms` internal = **`101K LOC/s`**) | **`-18.1%`**, **`1.55x` nhanh hơn** | **`2,277,888 B`** *(Linux ELF64: `2,258,488 B`)* | **`-19.7%` (`-558 KB`)** *(so với `master` cũ `2,657,280 B`: `-379 KB` dù thêm `mir_core` + `mc_relax`!)* |
| **`examples/code_mode_mcp_server.vyn`** | `337,920 B` (`209 ms`) | **`263,168 B`** (`87 ms`) | **`-22.1%`**, **`2.40x` nhanh hơn** | **`260,096 B`** | **`-23.0%` (`-78 KB`)** |
| **`tests/pass/54_v1_2_ds_math_auth_db_ir.vyn`** | `448,512 B` (`235 ms`) | **`384,000 B`** (`121 ms`) | **`-14.4%`**, **`1.94x` nhanh hơn** | **`351,232 B`** | **`-21.7%` (`-97 KB`)** |
| **`examples/bench_30_suite/vyn_bench_30.vyn`** | `1,107,968 B` (`286 ms`) | **`961,536 B`** (`140 ms`) | **`-13.2%`**, **`2.04x` nhanh hơn** | **`929,280 B`** | **`-16.1%` (`-179 KB`)** |
| **`examples/bench_hard/vyn_hard.vyn`** | `17,920 B` (`19 ms`) | **`16,384 B`** (`13 ms`) | **`-8.6%`**, **`1.46x` nhanh hơn** | **`10,752 B`** | **`-40.0%`** |
| **`examples/bench_multilang/vyn_bench.vyn`** | `20,480 B` (`27 ms`) | **`19,456 B`** (`19 ms`) | **`-5.0%`**, **`1.42x` nhanh hơn** | **`15,360 B`** | **`-25.0%`** |
| **`examples/hello.vyn`** | `2,048 B` (`10 ms`) | **`2,048 B`** (`10 ms`) | `0.0%` (sàn PE32+) | **`2,048 B`** *(Linux ELF64 `t58`: `2,984 B`, WASM32: `1,742 B`)* | Sàn tối thiểu |

### 3. Bảng So sánh Tốc độ Thực thi Runtime & Độ chuẩn xác Đầu ra (5-run median, bit-exact checksums)

| Benchmark | Baseline | Mới | Tăng tốc | Kiểm chứng đầu ra |
| :--- | ---: | ---: | :---: | :--- |
| **`bench_multilang` (`-O3`, 5 runs med)** | `68 ms` (`20,480 B`) | **`61 ms`** (`19,456 B`) | **`1.11x`** (`gemm`: `0.81 -> 0.34 ms`, **`2.38x`**) | Bit-exact `rc=0` |
| **`bench_hard` (`-O3`, 5 runs med)** | `24 ms` (`17,920 B`) | **`23 ms`** (`16,384 B`) | **`1.04x`** | `6/6` checksums bit-exact |
| **`bench_30_suite` (`-O3`, 5 runs med)** | `148 ms` (`1,116,160 B`) | **`143 ms`** (`959,488 B`, `-14.0%`) | **`1.03x`** | `30/30` checksums bit-exact, `leaks: 0` |
| **`mut`-param Struct Inline (20M iters, `-O2`)** | `184 ms` | **`34 ms`** | **`5.41x`** | Exact checksum `-199117230807295` |
| **Stack-Promoted `ByteBuf` (500K iters, `-O2`)** | `3 ms` | **`1 ms`** (0 heap allocs) | **`3.00x`** | Exact checksum |
| **Hybrid 10-Arg / 4-Ret Fast-ABI (10M calls, `-O2`)** | `208 ms` | **`70 ms`** | **`2.97x`** | Exact checksum, binary `-30.0%` (`5,120 -> 3,584 B`) |

### 4. Chứng nhận Độ chuẩn xác & An toàn (Zero App Impact)

- **3-Stage Deterministic Self-Hosting Bootstrap:** `SHA256(s2) == SHA256(s3) == 91E65F751FA65B183DD52D6A2AD4BA4A480EF140A678400B334A581CEC0D1B13`.
- **Static `AxMIR` Verifier (`--verify-ir`):** `1,227` functions / `29,989` basic blocks / `220,646` SSA instructions trên `compiler/main.vyn` -> **`0 IR errors`**.
- **Win64 SEH Strict Audit (`--strict-seh`):** **`0`** under-described prologues trên cả `-O0` (`853` fns), `-O2` (`765` fns / `172` unique `UNWIND_INFO`s), và `-Os --strip` (`814` fns) — giảm từ `783` lỗi ở `master`.
- **Alive2-Lite Bounded Equivalence (`tools/alive_check.vyn`):** Bit-exact `hash=401989368945672949` trên cả **7 chế độ** (`-O0`, `-O2`, `-O3`, `-Os`, `--shield`, `--simd=scalar`, `-Os --strip`).
- **VynSmith Differential Fuzzing (`tools/vynsmith_fuzz.vyn`):** **`250/250` chương trình (`1,500/1,500` lượt biên dịch & chạy)** khớp 100% exit code & stdout qua cả 6 chế độ (`0` mismatch, `0` ICE).
- **Regression Suite (`tools/verify_gate.vyn`):** `pass=88/89` (chỉ còn 1 bài lỗi nền có sẵn trên `master`: `tests/pass/37_security_hardening_audit.vyn`), `fail_compile=43/43` (bao gồm `E0205` mới).
- **Real-World Examples Audit:** **`14/14`** file trong `examples/**/*.vyn` (GUI WebView/Photon, MCP Server, Ring0/Ring3, Reactive UI, Benchmarks) biên dịch sạch qua cả `-O2 --verify-ir` và `-Os --strip`.
- **Cross-Targets Verified:** `win-x64` (PE32+), `linux-x64` (ELF64 `7F 45 4C 46`), `linux-arm64` (ELF64 AArch64), `macos-arm64` (Mach-O `CF FA ED FE`), `wasm32` (`00 61 73 6D`).
- **Bảo mật & Safety Guardrails:** Giữ nguyên 100% `W^X`, `@shield`, `@secret` (bảo toàn 4-ret & non-elided zeroing), Perceus `0`-GC, `E0501..E0503`, và exit code `101` ngay cả ở chế độ `--strip`.

> **Hạng mục mở rộng cho đợt sau (v2.1+):** Toàn bộ backend hạ trực tiếp từ SSA LIR (`lir_regalloc.vyn` full graph/linear-scan + coalescing để đẩy `vync.exe` xuống mức ~1.3 MB) và biên dịch hàm song song đa luồng (`--jobs=N`) đã được thiết kế rõ kiến trúc ở Phần IV–V và có thể tiếp tục triển khai trên nền `mir_core.vyn` + `mc_relax.vyn` hiện tại mà không phá vỡ bất kỳ hợp đồng nào.
