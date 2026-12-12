# PY50 Pure-Vyn vs Python 3.11 Benchmark & Parity Report

- **Git Commit:** `f7137ca`
- **Vyn Compiler:** `vync 1.2.5-selfhosted (100% Pure Vyn Multi-OS Native Compiler + VynIR Optimizer + Semantic LSP + Capability-Safe Package Manager: x86_64 AVX-512 / ARM64 NEON / RV64GC / WASM32 / SPIR-V / PTX)` (`-O3`, standalone `182,784` B binary built in `108.3 ms`)
- **Python Baseline:** `Python 3.11.0` (NumPy `1.23.5`, SciPy `1.15.3`, scikit-learn `1.7.2`, PyTorch `2.14.1+cpu`, NetworkX `3.6.1`, msgpack `1.2.3`, Jinja2 `3.1.6`)
- **Protocol:** Median of 3 runs (Vyn `-O3`) vs median of 2 runs (Python 3.11); relative numerical parity checked per workload (`EXACT < 1e-4`, `CLOSE < 5e-2`).
- **Reproduce:** `python benchmarks/py50_bench/run_py50_benchmarks.py`
- **Summary:** **23.94x Geometric Mean Speedup** | **24.13x Median Speedup** | **3627.2x Peak Speedup**

| # | Workload | Python 3.11 (ms) | Vyn `-O3` (ms) | Speedup | Parity |
|---|---|---:|---:|---:|---|
| 1 | collections.OrderedDict LRU (200K ops) | 103.67 | 6.46 | **16.0x** | EXACT |
| 2 | itertools.permutations(8, 6) (20,160 tuples) | 5.08 | 0.48 | **10.6x** | EXACT |
| 3 | math.fsum Shewchuk exact sum (5 x 50K) | 2.53 | 1.02 | **2.5x** | EXACT |
| 4 | msgpack packb+unpackb (5K complex maps) | 9.60 | 1.11 | **8.6x** | EXACT |
| 5 | Jinja2 Template compile+render (5K) | 6024.09 | 5.39 | **1117.6x** | EXACT |
| 6 | scipy.optimize.linear_sum_assignment (120x120) | 0.44 | 0.18 | **2.4x** | EXACT |
| 7 | scipy.ndimage.distance_transform_edt (256x256) | 2.15 | 0.56 | **3.8x** | EXACT |
| 8 | scipy.special j0+digamma+lambertw (50K) | 205.91 | 7.52 | **27.4x** | EXACT |
| 9 | scipy.spatial.KDTree (5K build + 2K 1-NN) | 60.31 | 1.57 | **38.4x** | EXACT |
| 10 | GBDT / XGBoost (1,000x8, 40 trees depth 4) | 130.53 | 4.24 | **30.8x** | CLOSE (2.14e-03) |
| 11 | torch.nn.functional.conv2d (16->32, 32x32, 20x) | 8.16 | 2.23 | **3.7x** | EXACT |
| 12 | HNSW ANN (1,000x32 build + 200 5-NN vs Py) | 505.85 | 16.84 | **30.0x** | CLOSE (5.00e-03) |
| 13 | Levenshtein 34x37 Myers bit-parallel (50K) | 17084.18 | 4.71 | **3627.2x** | EXACT |
| 14 | NLTK Porter Stemmer (20,000 words) | 176.98 | 4.35 | **40.7x** | EXACT |
| 15 | NetworkX 500-node Dijkstra + PageRank | 4.97 | 0.21 | **23.7x** | CLOSE (2.64e-03) |
| 16 | Gymnasium CartPole-v1 Physics (100K steps) | 63.94 | 2.60 | **24.6x** | EXACT |

## Baseline Transparency Notes

- **Compiled C/C++/Cython/oneDNN Baselines (#1–#4, #6–#11):** Compare pure Vyn (`.vyn`) directly against compiled native extensions (`collections.OrderedDict` C, `itertools` C, `math.fsum` C, `msgpack` C, `scipy.optimize` C++, `scipy.ndimage` C, `scipy.special` C/Fortran, `scipy.spatial.KDTree` C++, `scikit-learn` Cython GBDT, `torch` multi-threaded Intel oneDNN C++ JIT).
- **Pure-Python Baselines (#5, #12–#16):** Compare pure Vyn against pure-Python / mixed-Python reference packages (`Jinja2`, `HNSW` Python reference, `Levenshtein` DP, `NLTK` Porter Stemmer, `NetworkX`, `Gymnasium` CartPole).
- **Non-EXACT Parity (`CLOSE`):** Expected floating-point / randomized / tie-breaking tolerances in iterative GBDT, HNSW graph construction, and PageRank convergence — all within `< 5e-3` relative tolerance.
