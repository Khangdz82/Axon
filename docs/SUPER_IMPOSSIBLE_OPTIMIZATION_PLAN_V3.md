# AXON SUPER-IMPOSSIBLE COMPILER OPTIMIZATION PLAN v3.0 (Phases 7 – 12)

> **Nhánh thực hiện:** `compiler_performance_optimization_plan` (kế thừa trực tiếp từ Phase 0–6 @ `412b8bf`, tách biệt 100% khỏi `master`)
> **Điểm xuất phát thực đo (`bin/axc.exe` @ `412b8bf`):** `2,322,432 B` (`-O2`) / `2,277,888 B` (`-Os --strip`), `.text = 2,247,680 B`, self-compile `463 ms` (`101K LOC/s`), `0` SEH errors, `0` IR errors, `250/250` AxSmith.
> **Mục tiêu Super-Impossible v3.0:**
> - **Dung lượng binary (`axc.exe`):** `-O2` **`~1.35 – 1.55 MB`** (`-45% đến -52%` vs `master`), `-Os --strip` **`~1.15 – 1.35 MB`** (`-52% đến -60%` vs `master`) — **0% thay đổi hành vi app, giữ nguyên 100% `W^X`, `@shield`, `@secret`, Perceus 0-GC, SEH `0` lỗi**.
> - **Tốc độ biên dịch:** Self-compile `46.8K LOC` xuống **`~180 – 260 ms` (`~180K – 260K LOC/s`, nhanh hơn `3.5x – 4.5x` so với `master`)** với **`SHA256(--jobs=1) == SHA256(--jobs=N) == SHA256(stage3)`**.
> - **Tốc độ thực thi runtime:** Nhanh hơn **`1.3x – 6x`** trên workload tổng quát (`bench_30`, `bench_hard`, `bench_multilang`, `axc`, parser/compiler/loop code).
> - **Độ chuẩn xác tuyệt đối:** `0` IR errors (`--verify-ir`), `0` SEH errors (`--strict-seh`), bit-exact `Alive2-lite` (7 chế độ), **`500/500` (`3,000/3,000` runs)** `AxSmith` differential fuzzing.

---

## I. X-Ray Byte-Level trên `bin/axc.exe` (`2,247,680 B` `.text`)

Quét trực tiếp toàn bộ `.text` của `bin/axc.exe` sau Phase 6 cho thấy chính xác từng KB còn bị lãng phí:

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
`(1) 3-stage bootstrap SHA256(s2)==SHA256(s3)` + `(2) --verify-ir = 0` + `(3) --strict-seh = 0` + `(4) alive_check 7-mode bit-exact` + `(5) verify_gate 0 regression` + `(6) AxSmith differential fuzzing` + `(7) self-review diff & alloc/free balance`.

### Phase 7 — Machine-Level Peephole Optimizer & Dead-Temp Store/Reload Elimination (`compiler_ax/mc_peephole.ax`)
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
- **Mục tiêu Phase 7:** **`-180 KB đến -270 KB`** trên `axc.exe`, **`+10% đến +25%`** tốc độ runtime tổng quát.

### Phase 8 — Statement-Boundary Temp Slot Recycling + Biased-RBP (32 Khe `disp8`) + Leaf Frame Omission
1. **Statement-Boundary Temp Slot Recycling (`codegen_x86_64.ax`):**
   - Reset `cg.state[4]` về watermark trước statement sau khi xong expression temps của mỗi statement (có khóa `pinned_slot_watermark` khi cấp phát named local, stack-promoted `ByteBuf`/`IntBuf`, hoặc biến bị lấy địa chỉ).
   - Ép frame trung bình từ `224 B` -> **`~96 B`**, max `1,480 B` -> **`~380 B`**.
2. **Biased Frame Pointer (`RBP = RSP + 160`, Win64 SEH `UWOP_SET_FPREG FrameOffset=10`):**
   - Với mọi hàm có `max_slot > 16`: ánh xạ `slot 1..32` vào **`[RBP - 128 .. RBP + 120]`** (**32 khe 8-byte đầy đủ đều là 4-byte `disp8`** — gấp đôi số khe `disp8` hiện tại!), phía trên 32B Win64 shadow space (`[RSP + 0..31]`).
   - Cập nhật `linker_pe.ax` phát chính xác `UWOP_SET_FPREG` (`FrameOffset = 10`) -> kiểm chứng `0` lỗi bằng `--strict-seh`.
3. **Leaf Frame Omission:**
   - Hàm lá nhỏ (`has_call == false`, không lưu callee-saved regs, ít slot) tối giản khung stack (bỏ padding thừa 128B, giữ đúng alignment & SEH).
- **Mục tiêu Phase 8:** **`-200 KB đến -300 KB`** trên `axc.exe`, >90% stack accesses thành `disp8`.

### Phase 9 — Proven-Safe Trap Elimination (Non-Null Dominance, Safe Induction Overflow, RCE/BCE) & Cold Trap Islands
1. **Intra-Block & Dominated Immutable Non-Null Tracking:**
   - Bitmask `non_null_mask` cho local buffer slots (`buf_new`/`ibuf_new` hoặc đã qua kiểm tra NULL lần đầu trong block / biến `:=` bất biến). Xóa 70–85% trong `13,425` lệnh `TEST RCX, RCX; JE h_sec_trap` thừa (`~95 KB`).
2. **Proven-Safe Induction Overflow Elimination (Java C2 / Go Prove):**
   - `i += 1` trong `while i < limit` / `for i in a..b` (vì `i < limit <= INT64_MAX`, `i + 1` **bất khả tràn**!) -> bỏ `JO h_sec_trap` (tương tự `i -= 1` khi `i > limit`, và biểu thức có khoảng giá trị chứng minh được qua interval analysis).
3. **Counted-Loop RCE & Adjacent Constant-Offset BCE:**
   - Trong `while i < ibuf_len(b)` (`i >= 0`, `b` không đổi kích thước trong loop): bỏ `CMP idx, len; JAE trap` thừa.
   - Đọc liên tiếp `ibuf_get(b, base + 0..k)` trong cùng block -> gộp kiểm tra 1 lần `base >= 0 and base + k < len`.
4. **Cold Trap Islands (`mc_relax.ax`):**
   - Trong hàm lớn (`> 256 B`), đặt đảo `CALL h_sec_trap` (5B) ngay sau lệnh `JMP`/`RET` không điều kiện mỗi ~180 B -> rút gọn toàn bộ `Jcc rel32` (6B) lân cận xuống `Jcc rel8` (2B).
- **Mục tiêu Phase 9:** **`-220 KB đến -340 KB`** trên `axc.exe`, **`+15% đến +45%`** tốc độ vòng lặp, **100% giữ nguyên trap semantics trên mọi đầu vào bất hợp lệ**.

### Phase 10 — True `AxMIR` Optimization (`mir_opt.ax`) + Multi-Register Allocation & Coalescing
1. **`compiler_ax/mir_opt.ax`:** SCCP + Interval Range Analysis + Dominator GVN/CSE (khử nạp lặp `cg.code`/`cg.fixups`/`ibuf_len`) + LICM + Full SRoA cho struct không escape.
2. **Expanded Register Allocation & Coalescing (`codegen_x86_64.ax`):**
   - Tận dụng đủ 7 callee-saved GPR (`RBX, R12..R15, RSI, RDI`) + 4 caller-saved GPR (`R8..R11`) trong hàm lá -> tối đa **11 GPR đồng thời**.
   - **Live-Range Coalescing:** Cho phép các biến cục bộ có vòng đời rời nhau (ví dụ các vòng `while` nối tiếp dùng `i, j, k`) dùng chung cùng 1 thanh ghi GPR.
   - **Intra-Block Register Value Cache:** Theo dõi giá trị `[rbp+slot]` đang giữ sẵn trong `RAX/RCX/RDX/R8..R11` qua các lệnh liên tiếp.
- **Mục tiêu Phase 10:** **`-120 KB đến -200 KB`** thêm, **`1.3x đến 3.0x`** tốc độ thực thi tổng quát.

### Phase 11 — Ultra-Compact Binary Packing & Deterministic Multi-Threaded Codegen (`--jobs=N`)
1. **Compact ULEB128 + Prefix-Delta `.rdata` Symtab (`-O2`):** Giảm ~65% bảng symbol `.rdata` mà vẫn giữ 100% stack backtrace chuẩn xác.
2. **Shared Epilogue Millicode (`-Os`) & Generic Layout Polymorphization (`generics.ax`):** Gom epilogue dài trùng lặp và gộp monomorphic generics đồng layout 8-byte.
3. **Deterministic Parallel Per-Function Codegen (`--jobs=N`):** Chia danh sách hàm cho worker threads với buffer `(code, rdata, fixups)` cục bộ, ghép nối theo thứ tự xác định `fni = 0..f_cnt-1` -> chứng minh **`SHA256(--jobs=1) == SHA256(--jobs=N)`**.
4. **SWAR 8-Byte Fast Lexer (`lexer.ax`):** Quét định danh/khoảng trắng 8 byte/chu kỳ.
- **Mục tiêu Phase 11:** Self-compile **`~180 – 260 ms` (`200K+ LOC/s`)**, `axc.exe` `-Os --strip` tiến sát **`~1.15 – 1.35 MB`**.

### Phase 12 — Super-Impossible Certification Gate
- 3-stage + 1T-vs-MT bit-exact bootstrap (`SHA256(s2_1t) == SHA256(s2_mt) == SHA256(s3)`).
- Expanded `tools/alive_check.ax` (7 modes bit-exact), **`500/500` (`3,000` runs)** `AxSmith`, `--verify-ir = 0`, `--strict-seh = 0`, `14/14` examples, `verify_gate` 0 regression, và bảng so sánh hoàn chỉnh `master` vs v2.0 vs v3.0.
