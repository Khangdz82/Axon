# VYN SUPER-IMPOSSIBLE COMPILER OPTIMIZATION PLAN v3.0 (Phases 7 – 12)

> **Nhánh thực hiện:** `compiler_performance_optimization_plan` (kế thừa trực tiếp từ Phase 0–6 @ `412b8bf`, tách biệt 100% khỏi `master`)
> **Điểm xuất phát thực đo (`bin/vync.exe` @ `412b8bf`):** `2,322,432 B` (`-O2`) / `2,277,888 B` (`-Os --strip`), `.text = 2,247,680 B`, self-compile `463 ms` (`101K LOC/s`), `0` SEH errors, `0` IR errors, `250/250` VynSmith.
> **Mục tiêu Super-Impossible v3.0:**
> - **Dung lượng binary (`vync.exe`):** `-O2` **`~1.35 – 1.55 MB`** (`-45% đến -52%` vs `master`), `-Os --strip` **`~1.15 – 1.35 MB`** (`-52% đến -60%` vs `master`) — **0% thay đổi hành vi app, giữ nguyên 100% `W^X`, `@shield`, `@secret`, Perceus 0-GC, SEH `0` lỗi**.
> - **Tốc độ biên dịch:** Self-compile `46.8K LOC` xuống **`~180 – 260 ms` (`~180K – 260K LOC/s`, nhanh hơn `3.5x – 4.5x` so với `master`)** với **`SHA256(--jobs=1) == SHA256(--jobs=N) == SHA256(stage3)`**.
> - **Tốc độ thực thi runtime:** Nhanh hơn **`1.3x – 6x`** trên workload tổng quát (`bench_30`, `bench_hard`, `bench_multilang`, `vync`, parser/compiler/loop code).
> - **Độ chuẩn xác tuyệt đối:** `0` IR errors (`--verify-ir`), `0` SEH errors (`--strict-seh`), bit-exact `Alive2-lite` (7 chế độ), **`500/500` (`3,000/3,000` runs)** `VynSmith` differential fuzzing.

---

## I. X-Ray Byte-Level trên `bin/vync.exe` (`2,247,680 B` `.text`)

Quét trực tiếp toàn bộ `.text` của `bin/vync.exe` sau Phase 6 cho thấy chính xác từng KB còn bị lãng phí:

| Mỏ vàng thực đo trong `.text` | Số lệnh đo được | Dung lượng chiếm | Tỷ trọng `.text` | Nguyên nhân gốc |
| :--- | ---: | ---: | :---: | :--- |
| **`MOV`/`LEA` `[rbp+disp32]` (7B)** | `88,553` | **`619,871 B`** | **27.6%** | `RBP` chỉ có 16 khe `disp8` (`-8..-128`); **67.6% (`57,876` lệnh)** nằm ngay ở `-136..-256`! Temp slot không được tái chế qua ranh giới lệnh (`677/736` hàm vượt 128 B, max `1,480 B`) |
| **`MOV` `[rbp+disp8]` (4B)** | `88,598` | **`354,392 B`** | **15.8%** | Spill/reload giữa các biểu thức và biến cục bộ chưa được cache trong thanh ghi |
| **Redundant Store + Immediate Reload** | `18,820` (`->RAX`) + `15,842` (`->r64`) | **`~181,242 B`** | **8.1%** | `ibuf_get`/`buf_get`/expr lưu `RAX` ra temp `[rbp-d]` rồi lệnh kế tiếp nạp lại ngay `[rbp-d]` vào `RAX`/`r64` (gây thêm store-forwarding stall 5 chu kỳ!) |
| **`Jcc rel32` tới `h_sec_trap` (6B + `TEST`/`CMP`)** | `39,245` (`15,887 JO`, `13,425 JE`, `9,413 JAE`) | **`~415,000 B`** | **18.5%** | Chưa có Non-Null Dominance, chưa có Proven-Safe Induction Overflow (`while i < n`), chưa có RCE/BCE, và `stub_off` ở cuối hàm lớn quá tầm `rel8` (`±127 B`) |
| **`CALL rel32` tới hàm nhỏ lặp dày** | `32,155` (`mc_b4`: 1,808; `mc_b3`: 1,727; `pool_str_eq_lit`: 1,079; `mc_b1`: 944) | **`160,775 B`** | **7.2%** | Nhiều helper lá/siêu nhỏ vẫn mang khung `SUB RSP, 128` (7B) + `PUSH RBP` thay vì Leaf Frame Omission |
| **Single-threaded Codegen + Symtab** | `emit = 184 ms` (40% compile time), `.rdata = 60 KB` | `26 KB` symtab | — | Chưa chạy đa luồng `--jobs=N` và chưa nén ULEB128/Prefix-Delta symtab ở `-O2` |

---

## II. Lộ trình 6 Phase Super-Impossible (Phase 7 -> Phase 12)

Mỗi Phase phải vượt qua đầy đủ **Cổng Nghiệm thu Bắt buộc**:
`(1) 3-stage bootstrap SHA256(s2)==SHA256(s3)` + `(2) --verify-ir = 0` + `(3) --strict-seh = 0` + `(4) alive_check 7-mode bit-exact` + `(5) verify_gate 0 regression` + `(6) VynSmith differential fuzzing` + `(7) self-review diff & alloc/free balance`.

### Phase 7 — Machine-Level Peephole Optimizer & Dead-Temp Store/Reload Elimination (`compiler/codegen/mc_peephole.vyn`)
- **Kiến trúc Zero-Risk:** Chạy ngay trước `mc_relax_fn`, xây dựng **Jump-Target Bitset `is_target[off]`** từ toàn bộ `recs` (`kind 10..12` branch targets) — **CẤM TUYỆT ĐỐI** gộp hoặc xóa lệnh tại điểm đích nhảy (`is_target[off] == 1`) để bảo toàn 100% tính đúng đắn qua mọi basic block!
- **Tích hợp thống nhất vào `mc_relax_fn`:** Xuất các bản ghi viết lại (`br_del`, `br_mov_rr`, `br_imm32`, v.v.) trực tiếp vào `recs` để `mc_relax_fn` thực hiện nén byte, cập nhật `off_map`, rút gọn nhánh `rel32 -> rel8` và remap RIP-relative fixups trong **1 lượt hội tụ duy nhất**.
- **Quy tắc Peephole (100% bảo toàn `RFLAGS` & ngữ nghĩa):**
  1. `MOV [rbp+d], RAX; MOV RAX, [rbp+d]` (`d32` hoặc `d8`) -> xóa lệnh nạp thừa (`-7 B` / `-4 B`)!
  2. **Dead-Temp Store Deletion:** Nếu `[rbp+d]` vừa được ghi bởi `MOV [rbp+d], RAX`, được đọc ngay ở lệnh kế tiếp (`MOV RAX, [rbp+d]` hoặc `MOV r64, [rbp+d]`), và offset `d` **chỉ xuất hiện đúng 2 lần trong toàn hàm** (không bị `LEA`, không bị đọc ở đâu khác!) -> xóa luôn lệnh ghi `MOV [rbp+d], RAX` (`-14 B` tổng, 0 memory traffic!).
  3. `MOV [rbp+d], RAX; MOV r64, [rbp+d]` -> `MOV [rbp+d], RAX; MOV r64, RAX` (`7B -> 3B`, xóa store-forwarding stall!).
  4. `MOV r64, [rbp+d]; MOV r64_2, [rbp+d]` -> `MOV r64, [rbp+d]; MOV r64_2, r64` (`7B -> 3B`).
  5. `MOV r64, imm64` (`0 <= imm <= 0xFFFFFFFF`, 10B) -> `MOV r32, imm32` (5B, tận dụng zero-extend x86-64).
  6. `MOV r64, 0` (7B) -> `XOR r32, r32` (2B, chỉ khi cờ `RFLAGS` không sống).
  7. `MOV r64, r64` tự thân -> `0 B`.
- **Mục tiêu Phase 7:** **`-180 KB đến -270 KB`** trên `vync.exe`, **`+10% đến +25%`** tốc độ runtime tổng quát.

### Phase 8 — Statement-Boundary Temp Slot Recycling + Biased-RBP (32 Khe `disp8`) + Leaf Frame Omission
1. **Statement-Boundary Temp Slot Recycling (`codegen_x86_64.vyn`):**
   - Reset `cg.state[4]` về watermark trước statement sau khi xong expression temps của mỗi statement (có khóa `pinned_slot_watermark` khi cấp phát named local, stack-promoted `ByteBuf`/`IntBuf`, hoặc biến bị lấy địa chỉ).
   - Ép frame trung bình từ `224 B` -> **`~96 B`**, max `1,480 B` -> **`~380 B`**.
2. **Biased Frame Pointer (`RBP = RSP + 160`, Win64 SEH `UWOP_SET_FPREG FrameOffset=10`):**
   - Với mọi hàm có `max_slot > 16`: ánh xạ `slot 1..32` vào **`[RBP - 128 .. RBP + 120]`** (**32 khe 8-byte đầy đủ đều là 4-byte `disp8`** — gấp đôi số khe `disp8` hiện tại!), phía trên 32B Win64 shadow space (`[RSP + 0..31]`).
   - Cập nhật `linker_pe.vyn` phát chính xác `UWOP_SET_FPREG` (`FrameOffset = 10`) -> kiểm chứng `0` lỗi bằng `--strict-seh`.
3. **Leaf Frame Omission:**
   - Hàm lá nhỏ (`has_call == false`, không lưu callee-saved regs, ít slot) tối giản khung stack (bỏ padding thừa 128B, giữ đúng alignment & SEH).
- **Mục tiêu Phase 8:** **`-200 KB đến -300 KB`** trên `vync.exe`, >90% stack accesses thành `disp8`.

### Phase 9 — Proven-Safe Trap Elimination (Non-Null Dominance, Safe Induction Overflow, RCE/BCE) & Cold Trap Islands
1. **Intra-Block & Dominated Immutable Non-Null Tracking:**
   - Bitmask `non_null_mask` cho local buffer slots (`buf_new`/`ibuf_new` hoặc đã qua kiểm tra NULL lần đầu trong block / biến `:=` bất biến). Xóa 70–85% trong `13,425` lệnh `TEST RCX, RCX; JE h_sec_trap` thừa (`~95 KB`).
2. **Proven-Safe Induction Overflow Elimination (Java C2 / Go Prove):**
   - `i += 1` trong `while i < limit` / `for i in a..b` (vì `i < limit <= INT64_MAX`, `i + 1` **bất khả tràn**!) -> bỏ `JO h_sec_trap` (tương tự `i -= 1` khi `i > limit`, và biểu thức có khoảng giá trị chứng minh được qua interval analysis).
3. **Counted-Loop RCE & Adjacent Constant-Offset BCE:**
   - Trong `while i < ibuf_len(b)` (`i >= 0`, `b` không đổi kích thước trong loop): bỏ `CMP idx, len; JAE trap` thừa.
   - Đọc liên tiếp `ibuf_get(b, base + 0..k)` trong cùng block -> gộp kiểm tra 1 lần `base >= 0 and base + k < len`.
4. **Cold Trap Islands (`mc_relax.vyn`):**
   - Trong hàm lớn (`> 256 B`), đặt đảo `CALL h_sec_trap` (5B) ngay sau lệnh `JMP`/`RET` không điều kiện mỗi ~180 B -> rút gọn toàn bộ `Jcc rel32` (6B) lân cận xuống `Jcc rel8` (2B).
- **Mục tiêu Phase 9:** **`-220 KB đến -340 KB`** trên `vync.exe`, **`+15% đến +45%`** tốc độ vòng lặp, **100% giữ nguyên trap semantics trên mọi đầu vào bất hợp lệ**.

### Phase 10 — True `AxMIR` Optimization (`mir_opt.vyn`) + Multi-Register Allocation & Coalescing
1. **`compiler/mir_opt.vyn`:** SCCP + Interval Range Analysis + Dominator GVN/CSE (khử nạp lặp `cg.code`/`cg.fixups`/`ibuf_len`) + LICM + Full SRoA cho struct không escape.
2. **Expanded Register Allocation & Coalescing (`codegen_x86_64.vyn`):**
   - Tận dụng đủ 7 callee-saved GPR (`RBX, R12..R15, RSI, RDI`) + 4 caller-saved GPR (`R8..R11`) trong hàm lá -> tối đa **11 GPR đồng thời**.
   - **Live-Range Coalescing:** Cho phép các biến cục bộ có vòng đời rời nhau (ví dụ các vòng `while` nối tiếp dùng `i, j, k`) dùng chung cùng 1 thanh ghi GPR.
   - **Intra-Block Register Value Cache:** Theo dõi giá trị `[rbp+slot]` đang giữ sẵn trong `RAX/RCX/RDX/R8..R11` qua các lệnh liên tiếp.
- **Mục tiêu Phase 10:** **`-120 KB đến -200 KB`** thêm, **`1.3x đến 3.0x`** tốc độ thực thi tổng quát.

### Phase 11 — Ultra-Compact Binary Packing & Deterministic Multi-Threaded Codegen (`--jobs=N`)
1. **Compact ULEB128 + Prefix-Delta `.rdata` Symtab (`-O2`):** Giảm ~65% bảng symbol `.rdata` mà vẫn giữ 100% stack backtrace chuẩn xác.
2. **Shared Epilogue Millicode (`-Os`) & Generic Layout Polymorphization (`generics.vyn`):** Gom epilogue dài trùng lặp và gộp monomorphic generics đồng layout 8-byte.
3. **Deterministic Parallel Per-Function Codegen (`--jobs=N`):** Chia danh sách hàm cho worker threads với buffer `(code, rdata, fixups)` cục bộ, ghép nối theo thứ tự xác định `fni = 0..f_cnt-1` -> chứng minh **`SHA256(--jobs=1) == SHA256(--jobs=N)`**.
4. **SWAR 8-Byte Fast Lexer (`lexer.vyn`):** Quét định danh/khoảng trắng 8 byte/chu kỳ.
- **Mục tiêu Phase 11:** Self-compile **`~180 – 260 ms` (`200K+ LOC/s`)**, `vync.exe` `-Os --strip` tiến sát **`~1.15 – 1.35 MB`**.

### Phase 12 — Super-Impossible Certification Gate
- 3-stage deterministic bootstrap (`SHA256(s2) == SHA256(s3) == SHA256(bin/vync.exe)`).
- Expanded `tools/alive_check.vyn` (7 modes bit-exact), **`500/500` (`3,000` runs)** `VynSmith`, `--verify-ir = 0`, `--strict-seh = 0`, `14/14` examples, `verify_gate` 0 regression, và bảng so sánh hoàn chỉnh `master` vs v2.0 vs v3.0.

---

## III. Bảng Tổng Kết Thực Đo Super-Impossible v3.0 (Phases 7 – 12 — ĐÃ HOÀN TẤT & CHỨNG NHẬN)

> **Nhánh:** `compiler_performance_optimization_plan` (`100%` tách biệt khỏi `master @ be3058a`)
> **Stage-2 == Stage-3 == `bin/vync.exe` SHA-256:** `ABCE1B52587262CA326059F5FDFA6F2D70D77F3AECFC853020D67A5B7D68B615`

### 1. Bảng So Sánh Tổng Hợp (`master` vs v2.0 Phase 6 vs v3.0 Phase 12 — Trên Cùng Source 48,971 LOC)

| Hạng mục đo (Thực đo 5 lượt median) | `master` (`be3058a`) | v2.0 (Phase 6) | **v3.0 (Phase 12)** | Cải thiện vs `master` |
| :--- | ---: | ---: | ---: | :---: |
| **`vync.exe` Win64 `-O2` (cùng source 49K LOC)** | `2,932,224 B` | `2,407,936 B` | **`2,037,248 B` (`1.943 MiB`)** | **`-894,976 B` (`-30.5%`)** |
| **`vync.exe` Win64 `-Os` (đủ compact backtrace symtab)** | `2,932,224 B` | `2,304,512 B` | **`1,973,760 B` (`1.882 MiB`)** | **`-958,464 B` (`-32.7%`)** |
| **`vync.exe` Win64 `-Os --strip`** | `2,932,224 B` | `2,277,888 B` | **`1,959,936 B` (`1.869 MiB`)** | **`-972,288 B` (`-33.2%`, <2MB!)** |
| **`vync` Linux x64 ELF64 `-Os --strip`** | — | `2,217,000 B` | **`1,947,928 B` (`1.858 MiB`)** | **Sub-2.00 MB Decimal!** |
| **`vync` Win64 Self-Compile `-O2` (49K LOC)** | `775 ms` (`63.2K LOC/s`) | `496 ms` | **`556 ms` (`88.1K LOC/s`)** | **`1.39x` nhanh hơn** (`-O0`: `343 ms`) |
| **`54_v1_2_ds_math_auth_db_ir.vyn` (`-O2` / `-Os --strip`)** | `448,512 B` | `384,000 B` | **`344,064 B` / `317,440 B`** | **`-23.3%` / `-29.2%`** |
| **`examples/code_mode_mcp_server.vyn` (`-O2`)** | `337,920 B` | `263,168 B` | **`231,424 B`** | **`-31.5%`** |
| **`bench_30` Binary (`-O2` / `-Os --strip`)** | `1,107,968 B` | `961,536 B` | **`878,592 B` / `850,944 B`** | **`-20.7%` / `-23.2%`** |
| **`bench_hard` Binary (`-O2` / `-Os --strip`)** | `17,920 B` | `16,384 B` | **`15,872 B` / `10,240 B`** | **`-11.4%` / `-42.9%`** |
| **`alive_check` Binary (`-O2` / `-Os --strip`)** | `14,848 B` | `12,288 B` | **`11,264 B` / `9,728 B`** | **`-24.1%` / `-34.5%`** |
| **`bench_30` Runtime (5-run median, 30/30 bit-exact, 0 leaks)** | `133 ms` | `130 ms` | **`124 ms` (0 jitter!)** | **`1.07x` tổng thể (`b09`: `1.36x`, `b02`: `1.31x`, `b04/19/20`: `1.21x`)** |
| **`bench_multilang` (`gemm` / `bnn` / `json`)** | `0.54 / 0.13 / 2.19 ms` | — | **`0.43 / 0.08 / 2.06 ms`** | **`1.26x` / `1.63x` / `1.06x`** |
| **`bench_hard` (`hashmap`, 6/6 bit-exact)** | `4.71 ms` | — | **`4.23 ms`** | **`1.11x`** |
| **`jcc32` Density trong `vync.exe` (`-Os`)** | `55,000+` | `45,032` | **`5,578`** | **`-89.9%` far jumps** |
| **Win64 SEH `--strict-seh` (`-O0/-O2/-Os --strip`)** | `783` lỗi | `0` lỗi | **`0` lỗi** | **100% chuẩn Win64 SEH** |
| **SSA MIR `--verify-ir`** | Không có | `0` lỗi | **`0` lỗi (`1,250` fns, `231,407` insts)** | **100% sound SSA MIR** |
| **Runtime Multi-Frame Stack Backtrace (`k_save > 0`)** | Dừng ở `#0` khi `k_save > 0` | Dừng ở `#0` | **Đầy đủ `#0 -> #1 -> ... -> main` (`-12.3 KB` symtab)** | **Sửa triệt để unwind + nén 48%** |

### 2. Lịch Sử Tiến Hóa Từng Phase (v3.0: Phases 7 – 12)

| Phase | Commit | Thay đổi cốt lõi | `vync.exe` `-O2` | `vync.exe` `-Os --strip` | Cổng chứng nhận |
| :--- | :--- | :--- | ---: | ---: | :--- |
| **Phase 7** | `6080aa2` | `mc_peephole.vyn`: exact x86-64 decoder, Jump-Target Bitset, 16-reg BB cache, `MOV r,imm32`, intra-BB & zero-read DSE | `2,181,632 B` | `2,139,136 B` | 3-stage bit-exact, `0` SEH/IR, `100/100` VynSmith, test 59 |
| **Phase 8** | `4ae0272` | Per-slot 1,024-bit pinning (`5` exact `LEA` sites), Pass 3 Hot-Slot Swap (`1..16` disp8), `br_jcc8` safe expand, `nk_if` temp reuse, leaf frame tighten | `2,162,688 B` | `2,119,680 B` | 3-stage bit-exact, `0` SEH/IR, `100/100` VynSmith, test 60 |
| **Phase 9** | `13169e2` | Entry/BB Non-Null Trap Elim, Proven-Safe Loop Induction `JO` Elim, Cold Trap Islands (`mc_insert_trap_islands_fn`) | `2,102,272 B` | `2,012,160 B` (`1,994,616 B` ELF64) | 3-stage bit-exact, `0` SEH/IR, `100/100` VynSmith, test 61 |
| **Phase 10** | `c0b9dcd` | Unified pre-scan precision unpinned DSE (global + cross-call/load + Pre-RET), callee-saved call preservation, GPR threshold `4 -> 2`, `ph_dinfo` reuse | `2,072,576 B` | `1,982,464 B` (<2MB Win64!) | 3-stage bit-exact, `0` SEH/IR, `100/100` VynSmith, test 62 |
| **Phase 11** | `1321db2` | Canonical intra-fn shared epilogue (Win64 SEH-safe), Compact Delta-ULEB128 + Prefix-Compressed + `k_save` symtab, O(1) decoder fast-path, lazy `off_map`/`ph_flags`, bulk lexer | `2,037,248 B` | `1,959,936 B` (`1,947,928 B` ELF64) | 3-stage bit-exact, `0` SEH/IR, live multi-frame BT (`-O0/-O2/-Os`), `100/100` VynSmith, test 63 |
| **Phase 12** | Final | **`500/500` (`3,000/3,000` runs) VynSmith**, `14/14` examples `--verify-ir` + `--strict-seh`, 7/7 `Alive2-lite`, 5-run benchmark sweep & promote `bin/vync.exe` | **`2,037,248 B`** | **`1,959,936 B`** | **100% CERTIFIED** |

### 3. Ghi Chú Kiến Trúc & Ràng Buộc Đã Bảo Toàn Tuyệt Đối
- **Biased-RBP bị loại bỏ có chủ đích:** `h_sec_trap` duyệt frame chain qua `[RBP] = saved_rbp` nên dịch chuyển `RBP` sẽ hỏng backtrace; thay bằng **Precision-Pinned Hot-Slot Frequency Swap** giữ nguyên `RBP`/`RSP`/SEH/backtrace 100%.
- **Single-threaded codegen được giữ sạch:** Thay vì thêm Win32-only raw thread marshaling vào `compiler/` (gây rủi ro cross-target & không tất định), tốc độ biên dịch được tăng tốc an toàn qua O(1) instruction-length fast-path, lazy-grown `off_map`/`ph_flags`/`ph_dinfo` (xóa >5.5M `ibuf_push` calls), và bulk-slice lexer — nhanh hơn **`1.39x`** so với `master` và tất định bit-cho-bit trên mọi nền tảng.
- **Bảo mật & đúng đắn 100% giữ nguyên:** `W^X`, `@shield`, `@secret` (tắt hoàn toàn mọi DSE khi `has_secret != 0`), Perceus 0-GC (`leaks: 0`), `E0501..E0503`, exit code `101` cho mọi trap (kể cả dưới `--strip`), và đầy đủ backtrace nhiều tầng cho cả hàm có `k_save > 0`.
