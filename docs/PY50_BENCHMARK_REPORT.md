# PY50 Pure-Axon vs Python 3.11 Benchmark & Parity Report

- **Branch:** `feat/py50-ai-ecosystem-axon`
- **Axon Compiler:** `axc v1.2.0-selfhosted` (`-O3`, standalone `275,968` B binary built in `182.0 ms`)
- **Python Baseline:** `Python 3.11.0` (CPython + NumPy/SciPy/Scikit-Learn/PyTorch/NetworkX/MsgPack/Jinja2)
- **Summary:** **5.25x Geometric Mean Speedup** | **7.67x Median Speedup** | **441.3x Peak Speedup**

| # | Workload | Python 3.11 (ms) | Axon `-O3` (ms) | Speedup | Parity |
|---|---|---:|---:|---:|---|
| 1 | collections.OrderedDict LRU (200K ops) | 114.79 | 14.92 | **7.7x** | EXACT |
| 2 | itertools.permutations(8, 6) (20,160 tuples) | 5.08 | 3.53 | **1.4x** | EXACT |
| 3 | math.fsum Shewchuk exact sum (5 x 50K) | 2.87 | 2.76 | **1.0x** | EXACT |
| 4 | msgpack packb+unpackb (5K complex maps) | 11.28 | 16.48 | **0.7x** | EXACT |
| 5 | Jinja2 Template compile+render (5K) | 6717.93 | 50.50 | **133.0x** | EXACT |
| 6 | scipy.optimize.linear_sum_assignment (120x120) | 0.43 | 0.88 | **0.5x** | EXACT |
| 7 | scipy.ndimage.distance_transform_edt (256x256) | 2.48 | 2.41 | **1.0x** | EXACT |
| 8 | scipy.special j0+digamma+lambertw (50K) | 213.72 | 27.48 | **7.8x** | EXACT |
| 9 | scipy.spatial.KDTree (5K build + 2K 1-NN) | 59.55 | 7.02 | **8.5x** | EXACT |
| 10 | GBDT / XGBoost (1,000x8, 40 trees depth 4) | 135.36 | 10.40 | **13.0x** | CLOSE (2.14e-03) |
| 11 | torch.nn.functional.conv2d (16->32, 32x32, 20x) | 2.06 | 5.24 | **0.4x** | EXACT |
| 12 | HNSW ANN (1,000x32 build + 200 5-NN vs Py) | 497.73 | 117.62 | **4.2x** | EXACT |
| 13 | Levenshtein 34x37 Myers bit-parallel (50K) | 17382.94 | 39.39 | **441.3x** | EXACT |
| 14 | NLTK Porter Stemmer (20,000 words) | 198.04 | 16.42 | **12.1x** | EXACT |
| 15 | NetworkX 500-node Dijkstra + PageRank | 4.74 | 0.43 | **11.0x** | CLOSE (2.64e-03) |
| 16 | Gymnasium CartPole-v1 Physics (100K steps) | 70.95 | 9.28 | **7.6x** | EXACT |
