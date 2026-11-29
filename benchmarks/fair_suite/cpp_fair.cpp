// C++20 Fair Benchmark Suite (`benchmarks/fair_suite/cpp_fair.cpp`)
// Standard idiomatic C++20 (`cl /O2 /EHsc /arch:AVX2` or `g++/clang++ -O3 -march=native`), bit-identical checksums.
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <vector>

static int64_t fib_rec(int64_t n) {
    if (n <= 1) return n;
    return fib_rec(n - 1) + fib_rec(n - 2);
}

static double now_ms(std::chrono::steady_clock::time_point t0) {
    return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
}

static void bench_sieve2m() {
    const size_t n = 2000000;
    auto t0 = std::chrono::steady_clock::now();
    std::vector<uint8_t> sieve(n + 1, 1);
    sieve[0] = 0;
    sieve[1] = 0;
    for (size_t p = 2; p * p <= n; ++p) {
        if (sieve[p]) {
            for (size_t m = p * p; m <= n; m += p) {
                sieve[m] = 0;
            }
        }
    }
    int64_t cnt = 0;
    for (size_t k = 2; k <= n; ++k) {
        if (sieve[k]) ++cnt;
    }
    std::printf("RESULT sieve2m %.4f %lld\n", now_ms(t0), (long long)cnt);
}

static void bench_splitmix20m() {
    auto t0 = std::chrono::steady_clock::now();
    uint64_t s = 123456789ULL;
    uint64_t acc = 0;
    for (int i = 0; i < 20000000; ++i) {
        s += 7046029254386353131ULL;
        uint64_t z = s;
        z = (z ^ (z >> 30)) * 4658895280553007687ULL;
        z = (z ^ (z >> 27)) * 7723592293110705685ULL;
        z = z ^ (z >> 31);
        acc ^= z;
    }
    int64_t chk = (int64_t)(acc & 0x7FFFFFFFFFFFFFFFULL);
    std::printf("RESULT splitmix20m %.4f %lld\n", now_ms(t0), (long long)chk);
}

static void bench_bytesum64m() {
    const size_t n = 67108864;
    std::vector<uint8_t> b(n);
    for (size_t i = 0; i < n; ++i) {
        b[i] = (uint8_t)((i * 131ULL + 17ULL) & 255ULL);
    }
    auto t0 = std::chrono::steady_clock::now();
    int64_t total = 0;
    for (size_t i = 0; i < n; ++i) {
        total += b[i];
    }
    std::printf("RESULT bytesum64m %.4f %lld\n", now_ms(t0), (long long)total);
}

static void bench_sort200k() {
    const size_t n = 200000;
    std::vector<int64_t> arr(n);
    uint64_t s = 987654321ULL;
    for (size_t i = 0; i < n; ++i) {
        s = (s * 6364136223846793005ULL + 1442695040888963407ULL) & 0x7FFFFFFFFFFFFFFFULL;
        arr[i] = (int64_t)(s % 2000001ULL) - 1000000LL;
    }
    auto t0 = std::chrono::steady_clock::now();
    std::sort(arr.begin(), arr.end());
    double el = now_ms(t0);
    uint64_t chk = ((uint64_t)arr[0] + (uint64_t)arr[n / 2] * 3ULL + (uint64_t)arr[n - 1] * 7ULL) & 0x7FFFFFFFFFFFFFFFULL;
    std::printf("RESULT sort200k %.4f %lld\n", el, (long long)chk);
}

static void bench_fib35() {
    volatile int64_t arg = 35;
    auto t0 = std::chrono::steady_clock::now();
    int64_t res = fib_rec(arg);
    std::printf("RESULT fib35 %.4f %lld\n", now_ms(t0), (long long)res);
}

static void bench_matmul192() {
    const size_t n = 192;
    const size_t nn = n * n;
    std::vector<int64_t> a(nn), b(nn), c(nn, 0);
    for (size_t i = 0; i < nn; ++i) {
        a[i] = (int64_t)(i % 17) - 8;
        b[i] = (int64_t)(i % 13) - 6;
    }
    auto t0 = std::chrono::steady_clock::now();
    for (size_t i = 0; i < n; ++i) {
        const size_t ioff = i * n;
        for (size_t k = 0; k < n; ++k) {
            const uint64_t aik = (uint64_t)a[ioff + k];
            const size_t koff = k * n;
            for (size_t j = 0; j < n; ++j) {
                c[ioff + j] = (int64_t)((uint64_t)c[ioff + j] + aik * (uint64_t)b[koff + j]);
            }
        }
    }
    double el = now_ms(t0);
    uint64_t chk = 0;
    for (size_t i = 0; i < nn; ++i) {
        chk = (chk + (uint64_t)c[i]) & 0x7FFFFFFFFFFFFFFFULL;
    }
    std::printf("RESULT matmul192 %.4f %lld\n", el, (long long)chk);
}

int main() {
    bench_sieve2m();
    bench_splitmix20m();
    bench_bytesum64m();
    bench_sort200k();
    bench_fib35();
    bench_matmul192();
    return 0;
}
