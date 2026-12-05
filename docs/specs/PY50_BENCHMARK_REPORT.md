# PY50 Pure-Axon vs Python 3.11 Benchmark & Parity Report

- **Git Commit:** `6297450`
- **Axon Compiler:** `axc 1.2.2-selfhosted (100% Pure Axon Multi-OS Native Compiler + AxIR Optimizer + Semantic LSP + Capability-Safe axpm: x86_64 AVX-512 / ARM64 NEON / RV64GC / WASM32 / SPIR-V / PTX)` (`-O3`, standalone `145,408` B binary built in `129.2 ms`)
- **Python Baseline:** `Python 3.11.0` (NumPy `1.23.5`, SciPy `1.15.3`, scikit-learn `1.7.2`, PyTorch `2.14.1+cpu`, NetworkX `3.6.1`, msgpack `1.2.3`, Jinja2 `3.1.6`)
- **Protocol:** Median of 3 runs (Axon `-O3`) vs median of 2 runs (Python 3.11); relative numerical parity checked per workload (`EXACT < 1e-4`, `CLOSE < 5e-2`).
- **Reproduce:** `python benchmarks/py50_bench/run_py50_benchmarks.py`
- **Summary:** **14.84x Geometric Mean Speedup** | **15.10x Median Speedup** | **1213.8x Peak Speedup**

| # | Workload | Python 3.11 (ms) | Axon `-O3` (ms) | Speedup | Parity |
|---|---|---:|---:|---:|---|
| 1 | collections.OrderedDict LRU (200K ops) | 119.17 | 7.63 | **15.6x** | EXACT |
| 2 | itertools.permutations(8, 6) (20,160 tuples) | 5.15 | 0.61 | **8.4x** | EXACT |
| 3 | math.fsum Shewchuk exact sum (5 x 50K) | 2.77 | 1.07 | **2.6x** | EXACT |
| 4 | msgpack packb+unpackb (5K complex maps) | 9.51 | 1.41 | **6.7x** | EXACT |
| 5 | Jinja2 Template compile+render (5K) | 6109.00 | 36.93 | **165.4x** | EXACT |
| 6 | scipy.optimize.linear_sum_assignment (120x120) | 0.44 | 0.18 | **2.4x** | EXACT |
| 7 | scipy.ndimage.distance_transform_edt (256x256) | 2.14 | 0.62 | **3.5x** | EXACT |
| 8 | scipy.special j0+digamma+lambertw (50K) | 203.79 | 19.22 | **10.6x** | EXACT |
| 9 | scipy.spatial.KDTree (5K build + 2K 1-NN) | 56.96 | 1.53 | **37.2x** | EXACT |
| 10 | GBDT / XGBoost (1,000x8, 40 trees depth 4) | 130.57 | 8.96 | **14.6x** | CLOSE (2.14e-03) |
| 11 | torch.nn.functional.conv2d (16->32, 32x32, 20x) | 2.49 | 4.02 | **0.6x** | EXACT |
| 12 | HNSW ANN (1,000x32 build + 200 5-NN vs Py) | 525.34 | 19.99 | **26.3x** | CLOSE (5.00e-03) |
| 13 | Levenshtein 34x37 Myers bit-parallel (50K) | 15426.80 | 12.71 | **1213.8x** | EXACT |
| 14 | NLTK Porter Stemmer (20,000 words) | 182.33 | 6.02 | **30.3x** | EXACT |
| 15 | NetworkX 500-node Dijkstra + PageRank | 4.91 | 0.19 | **25.8x** | CLOSE (2.64e-03) |
| 16 | Gymnasium CartPole-v1 Physics (100K steps) | 68.71 | 3.53 | **19.5x** | EXACT |

## Baseline Transparency Notes

- **Compiled C/C++/Cython/oneDNN Baselines (#1–#4, #6–#11):** Compare pure Axon (`.ax`) directly against compiled native extensions (`collections.OrderedDict` C, `itertools` C, `math.fsum` C, `msgpack` C, `scipy.optimize` C++, `scipy.ndimage` C, `scipy.special` C/Fortran, `scipy.spatial.KDTree` C++, `scikit-learn` Cython GBDT, `torch` multi-threaded Intel oneDNN C++ JIT).
- **Pure-Python Baselines (#5, #12–#16):** Compare pure Axon against pure-Python / mixed-Python reference packages (`Jinja2`, `HNSW` Python reference, `Levenshtein` DP, `NLTK` Porter Stemmer, `NetworkX`, `Gymnasium` CartPole).
- **Non-EXACT Parity (`CLOSE`):** Expected floating-point / randomized / tie-breaking tolerances in iterative GBDT, HNSW graph construction, and PageRank convergence — all within `< 5e-3` relative tolerance.
