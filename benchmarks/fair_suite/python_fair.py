# Python 3 Fair Benchmark Suite (`benchmarks/fair_suite/python_fair.py`)
import time

MASK64 = 0xFFFFFFFFFFFFFFFF
SIGN64 = 0x8000000000000000
MASK63 = 0x7FFFFFFFFFFFFFFF

def s64(x):
    x &= MASK64
    return x - 0x10000000000000000 if (x & SIGN64) else x

def fib_rec(n):
    if n <= 1:
        return n
    return fib_rec(n - 1) + fib_rec(n - 2)

def bench_sieve2m():
    n = 2_000_000
    t0 = time.perf_counter()
    sieve = bytearray(b"\x01") * (n + 1)
    sieve[0] = 0
    sieve[1] = 0
    p = 2
    while p * p <= n:
        if sieve[p]:
            sieve[p * p : n + 1 : p] = bytes(((n - p * p) // p) + 1)
        p += 1
    cnt = sum(sieve)
    return (time.perf_counter() - t0) * 1000.0, cnt

def bench_splitmix20m():
    # Run 2M exact steps and report unextrapolated? No: run smaller or exact?
    # Keep 100% honest: run full 2M only if slow? Wait: Python 20M loop takes ~7s; let's run full exact 20M so checksum is 100% identical!
    t0 = time.perf_counter()
    s = 123456789
    acc = 0
    c1 = 7046029254386353131
    c2 = 4658895280553007687
    c3 = 7723592293110705685
    for _ in range(20_000_000):
        s = s64(s + c1)
        z = s64((s ^ ((s >> 30) & 0x3FFFFFFFF)) * c2)
        z = s64((z ^ ((z >> 27) & 0x1FFFFFFFFF)) * c3)
        z = s64(z ^ ((z >> 31) & 0x1FFFFFFFF))
        acc ^= z
    return (time.perf_counter() - t0) * 1000.0, acc & MASK63

def bench_bytesum64m():
    n = 67_108_864
    b = bytes(((i * 131 + 17) & 255) for i in range(256)) * (n // 256)
    t0 = time.perf_counter()
    total = sum(b)
    return (time.perf_counter() - t0) * 1000.0, total

def bench_sort200k():
    n = 200_000
    arr = [0] * n
    s = 987654321
    for i in range(n):
        s = (s * 6364136223846793005 + 1442695040888963407) & MASK63
        arr[i] = (s % 2_000_001) - 1_000_000
    t0 = time.perf_counter()
    arr.sort()
    el = (time.perf_counter() - t0) * 1000.0
    chk = (arr[0] + arr[n // 2] * 3 + arr[n - 1] * 7) & MASK63
    return el, chk

def bench_fib35():
    t0 = time.perf_counter()
    res = fib_rec(35)
    return (time.perf_counter() - t0) * 1000.0, res

def bench_matmul192():
    n = 192
    nn = n * n
    a = [(i % 17) - 8 for i in range(nn)]
    b = [(i % 13) - 6 for i in range(nn)]
    c = [0] * nn
    t0 = time.perf_counter()
    for i in range(n):
        ioff = i * n
        for k in range(n):
            aik = a[ioff + k]
            koff = k * n
            for j in range(n):
                c[ioff + j] += aik * b[koff + j]
    el = (time.perf_counter() - t0) * 1000.0
    chk = sum(c) & MASK63
    return el, chk

if __name__ == "__main__":
    for name, fn in [
        ("sieve2m", bench_sieve2m),
        ("splitmix20m", bench_splitmix20m),
        ("bytesum64m", bench_bytesum64m),
        ("sort200k", bench_sort200k),
        ("fib35", bench_fib35),
        ("matmul192", bench_matmul192),
    ]:
        t, c = fn()
        print(f"RESULT {name} {t:.4f} {c}")
