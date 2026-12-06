# PY50 Pure-Axon vs Python 3.11 Benchmark & Parity Report

- **Git Commit:** `1ede941`
- **Axon Compiler:** `axc 1.2.4-selfhosted (100% Pure Axon Multi-OS Native Compiler + AxIR Optimizer + Semantic LSP + Capability-Safe axpm: x86_64 AVX-512 / ARM64 NEON / RV64GC / WASM32 / SPIR-V / PTX)` (`-O3`, standalone `180,736` B binary built in `108.7 ms`)
- **Python Baseline:** `Python 3.11.0` (NumPy `1.23.5`, SciPy `1.15.3`, scikit-learn `1.7.2`, PyTorch `2.14.1+cpu`, NetworkX `3.6.1`, msgpack `1.2.3`, Jinja2 `3.1.6`)
- **Protocol:** Median of 3 runs (Axon `-O3`) vs median of 2 runs (Python 3.11); relative numerical parity checked per workload (`EXACT < 1e-4`, `CLOSE < 5e-2`).
- **Reproduce:** `python benchmarks/py50_bench/run_py50_benchmarks.py`
- **Summary:** **22.83x Geometric Mean Speedup** | **26.07x Median Speedup** | **3639.4x Peak Speedup**

| # | Workload | Python 3.11 (ms) | Axon `-O3` (ms) | Speedup | Parity |
|---|---|---:|---:|---:|---|
| 1 | collections.OrderedDict LRU (200K ops) | 104.37 | 6.69 | **15.6x** | EXACT |
| 2 | itertools.permutations(8, 6) (20,160 tuples) | 5.03 | 0.62 | **8.1x** | EXACT |
| 3 | math.fsum Shewchuk exact sum (5 x 50K) | 2.53 | 1.02 | **2.5x** | EXACT |
| 4 | msgpack packb+unpackb (5K complex maps) | 12.56 | 1.11 | **11.3x** | EXACT |
| 5 | Jinja2 Template compile+render (5K) | 6119.48 | 5.24 | **1167.8x** | EXACT |
| 6 | scipy.optimize.linear_sum_assignment (120x120) | 0.47 | 0.18 | **2.6x** | EXACT |
| 7 | scipy.ndimage.distance_transform_edt (256x256) | 2.22 | 0.65 | **3.4x** | EXACT |
| 8 | scipy.special j0+digamma+lambertw (50K) | 206.07 | 7.53 | **27.4x** | EXACT |
| 9 | scipy.spatial.KDTree (5K build + 2K 1-NN) | 63.39 | 1.57 | **40.4x** | EXACT |
| 10 | GBDT / XGBoost (1,000x8, 40 trees depth 4) | 139.63 | 4.26 | **32.8x** | CLOSE (2.14e-03) |
| 11 | torch.nn.functional.conv2d (16->32, 32x32, 20x) | 7.31 | 7.82 | **0.9x** | EXACT |
| 12 | HNSW ANN (1,000x32 build + 200 5-NN vs Py) | 458.88 | 17.14 | **26.8x** | CLOSE (5.00e-03) |
| 13 | Levenshtein 34x37 Myers bit-parallel (50K) | 17177.90 | 4.72 | **3639.4x** | EXACT |
| 14 | NLTK Porter Stemmer (20,000 words) | 175.27 | 4.94 | **35.5x** | EXACT |
| 15 | NetworkX 500-node Dijkstra + PageRank | 7.01 | 0.14 | **50.1x** | CLOSE (2.64e-03) |
| 16 | Gymnasium CartPole-v1 Physics (100K steps) | 64.93 | 2.56 | **25.4x** | EXACT |

## Baseline Transparency Notes

- **Compiled C/C++/Cython/oneDNN Baselines (#1–#4, #6–#11):** Compare pure Axon (`.ax`) directly against compiled native extensions (`collections.OrderedDict` C, `itertools` C, `math.fsum` C, `msgpack` C, `scipy.optimize` C++, `scipy.ndimage` C, `scipy.special` C/Fortran, `scipy.spatial.KDTree` C++, `scikit-learn` Cython GBDT, `torch` multi-threaded Intel oneDNN C++ JIT).
- **Pure-Python Baselines (#5, #12–#16):** Compare pure Axon against pure-Python / mixed-Python reference packages (`Jinja2`, `HNSW` Python reference, `Levenshtein` DP, `NLTK` Porter Stemmer, `NetworkX`, `Gymnasium` CartPole).
- **Non-EXACT Parity (`CLOSE`):** Expected floating-point / randomized / tie-breaking tolerances in iterative GBDT, HNSW graph construction, and PageRank convergence — all within `< 5e-3` relative tolerance.
