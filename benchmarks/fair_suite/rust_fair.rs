// Rust Fair Safe-vs-Safe Benchmark Suite (`benchmarks/fair_suite/rust_fair.rs`)
// 100% SAFE idiomatic Rust — identical algorithms & bit-identical checksums.
use std::time::Instant;

fn fib_rec(n: i64) -> i64 {
    if n <= 1 { return n; }
    fib_rec(n - 1) + fib_rec(n - 2)
}

fn bench_sieve2m() -> (f64, i64) {
    let n = 2_000_000usize;
    let t0 = Instant::now();
    let mut sieve = vec![1u8; n + 1];
    sieve[0] = 0;
    sieve[1] = 0;
    let mut p = 2usize;
    while p * p <= n {
        if sieve[p] != 0 {
            let mut m = p * p;
            while m <= n {
                sieve[m] = 0;
                m += p;
            }
        }
        p += 1;
    }
    let mut cnt = 0i64;
    for k in 2..=n {
        if sieve[k] != 0 { cnt += 1; }
    }
    (t0.elapsed().as_secs_f64() * 1000.0, cnt)
}

fn bench_splitmix20m() -> (f64, i64) {
    let t0 = Instant::now();
    let mut s: i64 = 123456789;
    let mut acc: i64 = 0;
    for _ in 0..20_000_000 {
        s = s.wrapping_add(7046029254386353131);
        let mut z = s;
        z = (z ^ ((z >> 30) & 0x3_FFFF_FFFF)).wrapping_mul(4658895280553007687);
        z = (z ^ ((z >> 27) & 0x1F_FFFF_FFFF)).wrapping_mul(7723592293110705685);
        z = z ^ ((z >> 31) & 0x1_FFFF_FFFF);
        acc ^= z;
    }
    (t0.elapsed().as_secs_f64() * 1000.0, acc & 0x7FFF_FFFF_FFFF_FFFF)
}

fn bench_bytesum64m() -> (f64, i64) {
    let n = 67_108_864usize;
    let mut b = Vec::with_capacity(n);
    for i in 0..n {
        b.push(((i.wrapping_mul(131).wrapping_add(17)) & 255) as u8);
    }
    let t0 = Instant::now();
    let mut total: i64 = 0;
    for &x in &b {
        total += x as i64;
    }
    (t0.elapsed().as_secs_f64() * 1000.0, total)
}

fn bench_sort200k() -> (f64, i64) {
    let n = 200_000usize;
    let mut arr = Vec::with_capacity(n);
    let mut s: i64 = 987654321;
    for _ in 0..n {
        s = (s.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407)) & 0x7FFF_FFFF_FFFF_FFFF;
        arr.push((s % 2_000_001) - 1_000_000);
    }
    let t0 = Instant::now();
    arr.sort_unstable();
    let el = t0.elapsed().as_secs_f64() * 1000.0;
    let chk = (arr[0].wrapping_add(arr[n / 2].wrapping_mul(3)).wrapping_add(arr[n - 1].wrapping_mul(7))) & 0x7FFF_FFFF_FFFF_FFFF;
    (el, chk)
}

fn bench_fib35() -> (f64, i64) {
    let t0 = Instant::now();
    let res = fib_rec(std::hint::black_box(35));
    (t0.elapsed().as_secs_f64() * 1000.0, res)
}

fn bench_matmul192() -> (f64, i64) {
    let n = 192usize;
    let nn = n * n;
    let a: Vec<i64> = (0..nn).map(|i| (i as i64 % 17) - 8).collect();
    let b: Vec<i64> = (0..nn).map(|i| (i as i64 % 13) - 6).collect();
    let mut c = vec![0i64; nn];
    let t0 = Instant::now();
    for i in 0..n {
        let ioff = i * n;
        for k in 0..n {
            let aik = a[ioff + k];
            let koff = k * n;
            for j in 0..n {
                c[ioff + j] = c[ioff + j].wrapping_add(aik.wrapping_mul(b[koff + j]));
            }
        }
    }
    let el = t0.elapsed().as_secs_f64() * 1000.0;
    let mut chk = 0i64;
    for &v in &c {
        chk = chk.wrapping_add(v) & 0x7FFF_FFFF_FFFF_FFFF;
    }
    (el, chk)
}

fn main() {
    let (t1, c1) = bench_sieve2m();
    let (t2, c2) = bench_splitmix20m();
    let (t3, c3) = bench_bytesum64m();
    let (t4, c4) = bench_sort200k();
    let (t5, c5) = bench_fib35();
    let (t6, c6) = bench_matmul192();
    println!("RESULT sieve2m {:.4} {}", t1, c1);
    println!("RESULT splitmix20m {:.4} {}", t2, c2);
    println!("RESULT bytesum64m {:.4} {}", t3, c3);
    println!("RESULT sort200k {:.4} {}", t4, c4);
    println!("RESULT fib35 {:.4} {}", t5, c5);
    println!("RESULT matmul192 {:.4} {}", t6, c6);
}
