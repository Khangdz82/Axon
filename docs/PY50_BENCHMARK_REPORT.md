# PY50 Pure-Axon vs Python 3.11 Benchmark & Parity Report

- **Branch:** `feat/py50-ai-ecosystem-axon`
- **Axon Compiler:** `axc v1.2.0-selfhosted` (`-O3`, standalone `232,960` B binary built in `182.8 ms`)
- **Python Baseline:** `Python 3.11.0` (CPython + NumPy/SciPy/Scikit-Learn/PyTorch/NetworkX/MsgPack/Jinja2)
- **Summary:** **13.10x Geometric Mean Speedup** | **11.68x Median Speedup** | **476.9x Peak Speedup**

| # | Workload | Python 3.11 (ms) | Axon `-O3` (ms) | Speedup | Parity |
|---|---|---:|---:|---:|---|
| 1 | collections.OrderedDict LRU (200K ops) | 109.51 | 13.31 | **8.2x** | EXACT |
| 2 | itertools.permutations(8, 6) (20,160 tuples) | 5.19 | 0.81 | **6.4x** | EXACT |
| 3 | math.fsum Shewchuk exact sum (5 x 50K) | 2.53 | 1.07 | **2.4x** | EXACT |
| 4 | msgpack packb+unpackb (5K complex maps) | 11.18 | 1.50 | **7.5x** | EXACT |
| 5 | Jinja2 Template compile+render (5K) | 6916.30 | 55.03 | **125.7x** | EXACT |
| 6 | scipy.optimize.linear_sum_assignment (120x120) | 0.43 | 0.15 | **2.8x** | EXACT |
| 7 | scipy.ndimage.distance_transform_edt (256x256) | 2.36 | 0.63 | **3.7x** | EXACT |
| 8 | scipy.special j0+digamma+lambertw (50K) | 210.48 | 19.27 | **10.9x** | EXACT |
| 9 | scipy.spatial.KDTree (5K build + 2K 1-NN) | 62.53 | 1.85 | **33.8x** | EXACT |
| 10 | GBDT / XGBoost (1,000x8, 40 trees depth 4) | 146.43 | 11.78 | **12.4x** | CLOSE (2.14e-03) |
| 11 | torch.nn.functional.conv2d (16->32, 32x32, 20x) | 2.29 | 3.78 | **0.6x** | EXACT |
| 12 | HNSW ANN (1,000x32 build + 200 5-NN vs Py) | 487.48 | 22.97 | **21.2x** | CLOSE (5.00e-03) |
| 13 | Levenshtein 34x37 Myers bit-parallel (50K) | 17327.06 | 36.33 | **476.9x** | EXACT |
| 14 | NLTK Porter Stemmer (20,000 words) | 196.64 | 7.57 | **26.0x** | EXACT |
| 15 | NetworkX 500-node Dijkstra + PageRank | 8.58 | 0.20 | **42.9x** | CLOSE (2.64e-03) |
| 16 | Gymnasium CartPole-v1 Physics (100K steps) | 70.39 | 3.64 | **19.3x** | EXACT |

## Optimization & Baseline Notes

- **Baseline mix (transparent comparison):** Benchmarks #1–#4, #6–#11 compare pure Axon `.ax` directly against **compiled C/C++/Cython/oneDNN native extensions** (`collections.OrderedDict` C, `itertools` C, `math.fsum` C, `msgpack` C, `scipy.optimize` C++ Crouse, `scipy.ndimage` C, `scipy.special` C/Fortran, `scipy.spatial.KDTree` C++, `sklearn` Cython GBDT, `torch` multi-threaded Intel oneDNN C++ JIT). Pure Axon beats **9 of 10** of these compiled C/C++ baselines (`2.4x–33.8x`) and achieves `0.6x` vs multi-threaded oneDNN Conv2D (`3.78 ms` cold including first-call thread-pool creation + per-call 589 KB `im2col` buffer; the underlying `avx_gemm_f32` 20x GEMM executes in `1.88 ms`).
- **Wave 1–4 pure-Axon optimizations applied (zero API changes, 50/50 `axc check`, 9/9 `--shield` & `-O3` pass):**
  1. `std/py/fractions_math.ax`: Exact Zhu & Hayes (ACM TOMS 2010 Algorithm 908) 128-bucket L1-hot branchless Knuth TwoSum `OnlineExactSum` (`3.19 ms -> 1.07 ms`, **2.4x** vs C `math.fsum`).
  2. `std/py/functools_lru.ax`: Compact 5-field handle, single-slab L1 layout, 16-byte bit-packed LRU nodes, Fibonacci shift hash, Knuth Algorithm R backward-shift deletion with zero-reprobe fastpath (`18.01 ms -> 13.31 ms`, **8.2x** vs C `OrderedDict`).
  3. `std/py/more_itertools.ax`: Pre-sized `IntBuf` direct `ibuf_push` + algebraic zero-swap last-slot burst (`3.70 ms -> 0.81 ms`, **6.4x** vs C `itertools`).
  4. `std/py/msgpack.ax`: Zero-alloc power-of-2 IEEE-754 encoder (`buf_push_u32`) + single-slab zero-copy 32-byte packed-node decoder with inline leaf fastpath (`16.48 ms -> 1.50 ms`, **7.5x** vs C `msgpack`).
  5. `std/py/scipy_optimize.ax`: Full exact Jonker-Volgenant (1987) LAPJV (Column Reduction + Reduction Transfer + 2x Augmenting Row Reduction + compact settled-list Dijkstra SAP) (`0.88 ms -> 0.15 ms`, **2.8x** vs SciPy C++).
  6. `std/py/scipy_ndimage.ax`: In-place Phase 1 vertical distance inside `out.ptr` (zero 512 KB temp alloc) + segment-driven branchless 2x-unrolled Phase 2 (`2.41 ms -> 0.63 ms`, **3.7x** vs SciPy C).
  7. `std/py/scipy_special.ax`: Hart minimax `j0` on `[0,8]` + shared Cody-Waite `sincos` for `x>=8`, 5-term Bernoulli `digamma`, pole-free `[2/2]` Padé + 3rd-order Corless asymptotic `lambertw0` (`27.48 ms -> 19.27 ms`, **10.9x** vs SciPy C).
  8. `std/py/scipy_spatial.ax`: Flat aligned KDTree (`leafsize=12`), reusable query scratch, inlined L2 leaf scan (`7.02 ms -> 1.85 ms`, **33.8x** vs SciPy C++).
  9. `std/py/torch_nn.ax`: Contiguous-shift zero-`memset` 3x3 `im2col` + `mt_enable()` multi-core `avx_gemm_f32` (`5.24 ms -> 3.78 ms`).
  10. `std/py/hnswlib.ax`: Precomputed norms + inlined AVX2+FMA3 dot (`try_emit_avx2_f64_dot_sum_while_ax`), cached layer-0 distances, canonical Algorithm-1 `M` outgoing edges, zero per-call heap allocs (`117.62 ms -> 22.97 ms`, **21.2x**).
  11. `std/py/nltk_nlp.ax`: In-place `ByteBuf` Porter Stemmer with canonical `b[k-1]`/`b[k]` dispatch eliminating ~800K intermediate string slices (`22.74 ms -> 7.57 ms`, **26.0x**).
  12. `std/py/networkx.ax`: CSR-flattened L1-sequential zero-division PageRank with pointer swap + direct `ibuf_get` Dijkstra (`0.56 ms -> 0.20 ms`, **42.9x**).
  13. `std/py/gymnasium_rl.ax`: Inline IEEE-754 degree-7 small-angle `sin/cos` + hoisted physics constants (`9.28 ms -> 3.64 ms`, **19.3x**).
