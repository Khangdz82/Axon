# 10x–200x Speedup Playbook (`references/perf_10x_playbook.md`)

> **Iron Law of `LIFT` (Stage 6):**
> 1. **Never optimize before Stage 5 (`VERIFY`) is 100% green.**
> 2. **Re-run `gate` + `diff` after EVERY optimization pass.**
> 3. **Measure real wall-clock median latency** with `vyn_anything.vyn speedup` — never guess!

---

## 1. Expected Speedup Targets by Source Language

| Source Language | Typical Bottleneck Eliminated in Vyn | Realistic Target (`-O3 --shield`) |
|---|---|---|
| **Python (pure loops / JSON / CSV / parsing)** | Interpreter bytecode dispatch, boxed `PyObject*`, GIL, refcount churn | **30x – 300x** |
| **Python + NumPy/Pandas (mixed glue + row loops)** | Row-wise `.apply()`, Python-to-C boundary marshalling, temp array copies | **10x – 50x** |
| **Node.js / TypeScript / Ruby / PHP** | JIT warmup, hidden-class deopts, UTF-16 strings, GC stop-the-world, object boxing | **10x – 80x** |
| **Java / C# / Go** | JVM/CLR startup, GC pauses, heap-allocated boxed structs/interfaces, slice bounds | **2x – 15x** (10x+ on CLI/cold-start & allocation-heavy paths) |
| **C / C++ / Rust** | Pointer-chasing ASTs, `std::map`/heap churn, missed auto-vectorization | **1.0x – 3.0x** (parity or faster with SoA + `VynIR` AVX2) |

---

## 2. The 7 High-Impact Optimization Levers in Vyn

### Lever 1 — Data-Oriented Layout (AoS -> SoA & Flat Arenas)
- **Bad (pointer/object chasing):** Storing structs/dicts per row or linked tree nodes -> L1/L2 cache misses on every step.
- **Good (Vyn native):** Store parallel contiguous arrays in `MatF64` (`std::linalg`), `DataFrame` (`std::dataframe`), `Table[T]` (SoA), `IntBuf` (`ibuf_new`), or `StrVec` (`svec_new`).
- **Payoff:** **5x – 20x** cache bandwidth improvement + trivial Perceus 0-GC cleanup (`1` free instead of `N` frees).

### Lever 2 — Zero-Allocation Hot Loops
- **Bad:** Calling `buf_new`, `ibuf_new`, `svec_new`, or `s = s + chunk` inside an inner loop (`O(N^2)` string copies + allocator churn).
- **Good:**
  - Pre-allocate `mut out := buf_new(estimated_cap)` **outside** the loop.
  - Append with `buf_push_str(out, chunk)` / `buf_push_byte(out, b)` in `O(1)` amortized.
  - Reuse scratch buffers across iterations via `buf_clear(out)` / `ibuf_clear(tmp)`.
  - Finish once with `buf_to_owned_str(move out)` (`O(N)` total).
- **Payoff:** **10x – 100x** on text/JSON/CSV/log/serializer workloads.

### Lever 3 — Unlock `VynIR` Pass 7 (`RCE`) & Pass 8 (`Auto-SIMD` AVX2+FMA3 / NEON)
Build with `-O3 --simd=avx2` (or `-O3` default target SIMD) and structure hot inner loops so `VynIR` vectorizes them automatically:
```vyn
// GOOD: Canonical counted loop -> RCE removes bounds checks + Pass 8 emits 8-wide AVX2+FMA3
mut j := 0
while j < n {
    acc = acc + a[j] * b[j]
    j += 1
}
```
**Rules for Auto-SIMD eligibility:**
- Simple induction variable (`j += 1`), loop-invariant bound `n` (hoist `n := ibuf_len(a)` out of the `while` condition!).
- Contiguous linear indexing (`base + j`), no data-dependent `break` or heap calls inside the inner loop.
- Avoid branchy `if` inside the tightest loop — use branchless math or hoist invariant checks outside.
- **Payoff:** **4x – 8x** additional speedup on top of native scalar code!

### Lever 4 — `SRoA` Register Promotion (Pass 3)
- Keep hot value structs (`Complex`, `Vec3`, `Rational`, `Pair`, `Point2D`) to **1..4 scalar fields** (`i64`/`f64`).
- `VynIR` Pass 3 (`SRoA`) scalarizes them directly into CPU registers (`RAX..R15`, `XMM0..XMM15`) with **zero** stack/heap traffic.

### Lever 5 — Algorithmic & Hardware Fast Paths
- **Sorting `i64`:** Replace comparison sorts ($O(N \log N)$) with `std::algo::sort_i64` (**$O(N)$ LSD Radix Sort**).
- **Constant Division/Modulo:** `VynIR` Pass 6 (`MagicDiv`) automatically turns constant `/ 10`, `% 1000000007` into `IMUL` magic multipliers — keep divisors compile-time constants whenever possible.
- **Parsing:** Use Vyn's SWAR-accelerated `std::json`, `std::csv`, `std::str` (`str_split_ranges` zero-copy slices instead of allocating substring arrays!).
- **Bulk Matrix / ML / GPU:** Use `std::linalg` / `std::numpy` / `std::ml` / `std::cuda` (zero-`nvcc` PTX JIT) instead of hand-rolled scalar triple loops.

### Lever 6 — Zero-Copy Slice Ranges Instead of Substring Allocation
- Instead of splitting a huge file into `Vec<String>` (allocating 100k strings), use `str_split_ranges(text, 10)` and scan byte ranges in-place with `str_byte` / `str_slice`.
- **Payoff:** **5x – 30x** faster log/CSV/protocol parsing with near-zero peak RAM.

### Lever 7 — Compiler Profile Selection
| Flag | Best Use Case |
|---|---|
| `-O2 --shield` | Fast compile + strong optimization + overflow/bounds traps (default production) |
| `-O3 --shield --simd=avx2` | Maximum numerical/loop/SIMD throughput with full memory & overflow safety |
| `-Os --shield` | Minimum standalone binary footprint (embedded, CLI distribution, WASM) |

---

## 3. Mandatory Measure & Re-Verify Loop

After applying each lever above:
```powershell
# 1. Re-prove 100% logic parity (MUST PASS!)
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- gate path/to/ported.vyn
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- diff oracle.txt path/to/ported.vyn

# 2. Measure real end-to-end speedup + live stdout parity against legacy implementation
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- speedup "python legacy.py" path/to/ported.vyn 5

# 3. Inspect size & latency across -O0 / -O2 / -O3 / -Os
.\bin\vync.exe run .agents/skills/vyn-anything/scripts/vyn_anything.vyn -- bench path/to/ported.vyn
```
If speedup is below target (`< 10x` vs interpreted/GC languages):
1. Check for hidden allocations inside loops (`buf_new`, `s + t`, `svec_push` resizing).
2. Check if `n` or invariant calls (`str_len`, `svec_len`) were left inside `while` conditions.
3. Check if `StrMap` lookups are happening in an inner loop where an integer-indexed flat `IntBuf` array fits.
4. Check `-O3` vs `-O2` delta in `bench` output to confirm `VynIR` vectorization engaged.
