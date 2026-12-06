# PY50 Pure-Vyn vs Python 3.11 Benchmark & Parity Report

- **Git Commit:** `c50a5e4`
- **Vyn Compiler:** `vync 1.2.4-selfhosted (100% Pure Vyn Multi-OS Native Compiler + VynIR Optimizer + Semantic LSP + Capability-Safe Package Manager: x86_64 AVX-512 / ARM64 NEON / RV64GC / WASM32 / SPIR-V / PTX)` (`-O3`, standalone `182,784` B binary built in `120.3 ms`)
- **Python Baseline:** `Python 3.11.0` (NumPy `1.23.5`, SciPy `1.15.3`, scikit-learn `1.7.2`, PyTorch `2.14.1+cpu`, NetworkX `3.6.1`, msgpack `1.2.3`, Jinja2 `3.1.6`)
- **Protocol:** Median of 3 runs (Vyn `-O3`) vs median of 2 runs (Python 3.11); relative numerical parity checked per workload (`EXACT < 1e-4`, `CLOSE < 5e-2`).
- **Reproduce:** `python benchmarks/py50_bench/run_py50_benchmarks.py`
- **Summary:** **24.27x Geometric Mean Speedup** | **26.91x Median Speedup** | **2429.4x Peak Speedup**

| # | Workload | Python 3.11 (ms) | Vyn `-O3` (ms) | Speedup | Parity |
|---|---|---:|---:|---:|---|
| 1 | collections.OrderedDict LRU (200K ops) | 106.81 | 6.72 | **15.9x** | EXACT |
| 2 | itertools.permutations(8, 6) (20,160 tuples) | 5.44 | 0.51 | **10.7x** | EXACT |
| 3 | math.fsum Shewchuk exact sum (5 x 50K) | 3.87 | 1.02 | **3.8x** | EXACT |
| 4 | msgpack packb+unpackb (5K complex maps) | 12.49 | 1.18 | **10.6x** | EXACT |
| 5 | Jinja2 Template compile+render (5K) | 6664.02 | 6.27 | **1062.8x** | EXACT |
| 6 | scipy.optimize.linear_sum_assignment (120x120) | 0.65 | 0.18 | **3.6x** | EXACT |
| 7 | scipy.ndimage.distance_transform_edt (256x256) | 2.51 | 0.57 | **4.4x** | EXACT |
| 8 | scipy.special j0+digamma+lambertw (50K) | 216.79 | 7.59 | **28.6x** | EXACT |
| 9 | scipy.spatial.KDTree (5K build + 2K 1-NN) | 60.26 | 1.62 | **37.2x** | EXACT |
| 10 | GBDT / XGBoost (1,000x8, 40 trees depth 4) | 141.25 | 4.37 | **32.3x** | CLOSE (2.14e-03) |
| 11 | torch.nn.functional.conv2d (16->32, 32x32, 20x) | 2.16 | 1.88 | **1.1x** | EXACT |
| 12 | HNSW ANN (1,000x32 build + 200 5-NN vs Py) | 481.32 | 19.06 | **25.3x** | CLOSE (5.00e-03) |
| 13 | Levenshtein 34x37 Myers bit-parallel (50K) | 17224.77 | 7.09 | **2429.4x** | EXACT |
| 14 | NLTK Porter Stemmer (20,000 words) | 200.06 | 4.44 | **45.1x** | EXACT |
| 15 | NetworkX 500-node Dijkstra + PageRank | 5.43 | 0.14 | **38.8x** | CLOSE (2.64e-03) |
| 16 | Gymnasium CartPole-v1 Physics (100K steps) | 76.76 | 2.57 | **29.9x** | EXACT |

## Baseline Transparency Notes

- **Compiled C/C++/Cython/oneDNN Baselines (#1–#4, #6–#11):** Compare pure Vyn (`.vyn`) directly against compiled native extensions (`collections.OrderedDict` C, `itertools` C, `math.fsum` C, `msgpack` C, `scipy.optimize` C++, `scipy.ndimage` C, `scipy.special` C/Fortran, `scipy.spatial.KDTree` C++, `scikit-learn` Cython GBDT, `torch` multi-threaded Intel oneDNN C++ JIT).
- **Pure-Python Baselines (#5, #12–#16):** Compare pure Vyn against pure-Python / mixed-Python reference packages (`Jinja2`, `HNSW` Python reference, `Levenshtein` DP, `NLTK` Porter Stemmer, `NetworkX`, `Gymnasium` CartPole).
- **Non-EXACT Parity (`CLOSE`):** Expected floating-point / randomized / tie-breaking tolerances in iterative GBDT, HNSW graph construction, and PageRank convergence — all within `< 5e-3` relative tolerance.
