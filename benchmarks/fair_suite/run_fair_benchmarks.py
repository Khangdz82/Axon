#!/usr/bin/env python3
"""
Axon v1.2.1 Reproducible Fair Benchmark Runner (`benchmarks/fair_suite/run_fair_benchmarks.py`)
- 100% SAFE idiomatic code across Axon, Rust (-C opt-level=3 -C target-cpu=native), Go, Node.js, Python 3.
- Verifies BIT-IDENTICAL checksums across EVERY language before reporting any number.
- Measures median cold build time (ms), stripped/standalone binary size (KB), and median runtime (n=3 trials).
"""
import json
import os
import platform
import shutil
import statistics
import subprocess
import sys
import tempfile
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SUITE = os.path.dirname(os.path.abspath(__file__))
IS_WIN = platform.system() == "Windows"
EXE = ".exe" if IS_WIN else ""

def find_axc():
    cands = [
        os.path.join(ROOT, "bin", "axc.exe" if IS_WIN else "axc-linux-x64"),
        os.path.join(ROOT, "bin", "axc"),
        shutil.which("axc") or "",
    ]
    for c in cands:
        if c and os.path.isfile(c):
            return c
    raise RuntimeError("axc compiler binary not found")

def parse_results(stdout):
    out = {}
    for line in stdout.splitlines():
        parts = line.strip().split()
        if len(parts) == 4 and parts[0] == "RESULT":
            out[parts[1]] = (float(parts[2]), int(parts[3]))
    return out

def measure_cold_build(cmd, out_path, trials=3):
    times = []
    size_bytes = 0
    for _ in range(trials):
        if os.path.exists(out_path):
            os.remove(out_path)
        t0 = time.perf_counter()
        subprocess.run(cmd, check=True, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        times.append((time.perf_counter() - t0) * 1000.0)
        size_bytes = os.path.getsize(out_path)
    return round(statistics.median(times), 2), size_bytes

def run_trials(cmd, trials=3):
    per_bench = {}
    checksums = {}
    for _ in range(trials):
        p = subprocess.run(cmd, check=True, cwd=ROOT, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        res = parse_results(p.stdout)
        for k, (ms, chk) in res.items():
            per_bench.setdefault(k, []).append(ms)
            checksums[k] = chk
    medians = {k: round(statistics.median(v), 2) for k, v in per_bench.items()}
    return medians, checksums

def main():
    axc = find_axc()
    tmp = tempfile.mkdtemp(prefix="axon_fair_bench_")
    report = {
        "platform": platform.platform(),
        "machine": platform.machine(),
        "languages": {},
        "checksums": {},
        "verified_parity": False,
    }
    try:
        targets = []
        ax_bin = os.path.join(tmp, f"axon_fair{EXE}")
        targets.append(("Axon (-O3)", [axc, "build", os.path.join(SUITE, "axon_fair.ax"), "-O3", "-o", ax_bin], [ax_bin], ax_bin, 3))

        if shutil.which("rustc"):
            rs_bin = os.path.join(tmp, f"rust_fair{EXE}")
            targets.append(("Rust (-O3 native)", ["rustc", "-C", "opt-level=3", "-C", "target-cpu=native", "-C", "strip=symbols", os.path.join(SUITE, "rust_fair.rs"), "-o", rs_bin], [rs_bin], rs_bin, 3))

        if shutil.which("go"):
            go_bin = os.path.join(tmp, f"go_fair{EXE}")
            targets.append(("Go", ["go", "build", "-ldflags=-s -w", "-o", go_bin, os.path.join(SUITE, "go_fair.go")], [go_bin], go_bin, 3))

        if shutil.which("node"):
            targets.append(("Node.js", None, ["node", os.path.join(SUITE, "node_fair.mjs")], None, 3))

        if "--include-python" in sys.argv:
            targets.append(("Python 3", None, [sys.executable, os.path.join(SUITE, "python_fair.py")], None, 1))

        ref_chk = None
        for name, build_cmd, run_cmd, bin_path, trials in targets:
            print(f"[*] Benchmarking {name}...", flush=True)
            build_ms, bin_bytes = (None, None)
            if build_cmd:
                build_ms, bin_bytes = measure_cold_build(build_cmd, bin_path, trials=3)
            medians, chks = run_trials(run_cmd, trials=trials)
            if ref_chk is None:
                ref_chk = chks
            else:
                for k, v in ref_chk.items():
                    if chks.get(k) != v:
                        raise AssertionError(f"CHECKSUM MISMATCH on {name}.{k}: got {chks.get(k)} != expected {v}")
            report["languages"][name] = {
                "cold_build_ms": build_ms,
                "binary_kb": round(bin_bytes / 1024.0, 1) if bin_bytes is not None else None,
                "benchmarks_ms": medians,
            }
        report["checksums"] = ref_chk or {}
        report["verified_parity"] = True

        out_json = os.path.join(SUITE, "results_fair.json")
        with open(out_json, "w", encoding="utf-8") as fh:
            json.dump(report, fh, indent=2)

        print("\n=== VERIFIED FAIR BENCHMARK RESULTS (100% Safe vs Safe, Bit-Identical Checksums) ===")
        benches = ["sieve2m", "splitmix20m", "bytesum64m", "sort200k", "fib35", "matmul192"]
        hdr = f"{'Language':20s} | {'Build(ms)':>9s} | {'Bin(KB)':>8s} | " + " | ".join(f"{b:>11s}" for b in benches)
        print(hdr)
        print("-" * len(hdr))
        for name, data in report["languages"].items():
            bms = f"{data['cold_build_ms']:.1f}" if data["cold_build_ms"] is not None else "-"
            bkb = f"{data['binary_kb']:.1f}" if data["binary_kb"] is not None else "-"
            vals = " | ".join(f"{data['benchmarks_ms'].get(b, -1):9.2f}ms" for b in benches)
            print(f"{name:20s} | {bms:>9s} | {bkb:>8s} | {vals}")
        print(f"\n[+] Checksums verified bit-identical across all {len(report['languages'])} languages. Saved to {out_json}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main()
