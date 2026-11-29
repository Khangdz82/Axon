// C# .NET 10 Fair Safe-vs-Safe Benchmark Suite (`benchmarks/fair_suite/csharp_fair/Program.cs`)
// 100% SAFE idiomatic C# — identical algorithms & bit-identical checksums.
using System.Diagnostics;
using System.Globalization;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

static long FibRec(long n) => n <= 1 ? n : FibRec(n - 1) + FibRec(n - 2);

static void BenchSieve2m()
{
    const int n = 2_000_000;
    var sw = Stopwatch.StartNew();
    var sieve = new byte[n + 1];
    Array.Fill(sieve, (byte)1);
    sieve[0] = 0;
    sieve[1] = 0;
    for (int p = 2; p * p <= n; p++)
    {
        if (sieve[p] != 0)
        {
            for (int m = p * p; m <= n; m += p)
                sieve[m] = 0;
        }
    }
    long cnt = 0;
    for (int k = 2; k <= n; k++)
        if (sieve[k] != 0) cnt++;
    sw.Stop();
    Console.WriteLine($"RESULT sieve2m {sw.Elapsed.TotalMilliseconds:F4} {cnt}");
}

static void BenchSplitmix20m()
{
    var sw = Stopwatch.StartNew();
    ulong s = 123456789UL;
    ulong acc = 0UL;
    for (int i = 0; i < 20_000_000; i++)
    {
        s += 7046029254386353131UL;
        ulong z = s;
        z = (z ^ (z >> 30)) * 4658895280553007687UL;
        z = (z ^ (z >> 27)) * 7723592293110705685UL;
        z = z ^ (z >> 31);
        acc ^= z;
    }
    sw.Stop();
    Console.WriteLine($"RESULT splitmix20m {sw.Elapsed.TotalMilliseconds:F4} {(long)(acc & 0x7FFFFFFFFFFFFFFFUL)}");
}

static void BenchBytesum64m()
{
    const int n = 67_108_864;
    var b = new byte[n];
    for (int i = 0; i < n; i++)
        b[i] = (byte)(((ulong)i * 131UL + 17UL) & 255UL);
    var sw = Stopwatch.StartNew();
    long total = 0;
    for (int i = 0; i < n; i++)
        total += b[i];
    sw.Stop();
    Console.WriteLine($"RESULT bytesum64m {sw.Elapsed.TotalMilliseconds:F4} {total}");
}

static void BenchSort200k()
{
    const int n = 200_000;
    var arr = new long[n];
    ulong s = 987654321UL;
    for (int i = 0; i < n; i++)
    {
        s = (s * 6364136223846793005UL + 1442695040888963407UL) & 0x7FFFFFFFFFFFFFFFUL;
        arr[i] = (long)(s % 2_000_001UL) - 1_000_000L;
    }
    var sw = Stopwatch.StartNew();
    Array.Sort(arr);
    sw.Stop();
    ulong chk = unchecked(((ulong)arr[0] + (ulong)arr[n / 2] * 3UL + (ulong)arr[n - 1] * 7UL) & 0x7FFFFFFFFFFFFFFFUL);
    Console.WriteLine($"RESULT sort200k {sw.Elapsed.TotalMilliseconds:F4} {(long)chk}");
}

static void BenchFib35()
{
    var sw = Stopwatch.StartNew();
    long res = FibRec(35);
    sw.Stop();
    Console.WriteLine($"RESULT fib35 {sw.Elapsed.TotalMilliseconds:F4} {res}");
}

static void BenchMatmul192()
{
    const int n = 192;
    const int nn = n * n;
    var a = new long[nn];
    var b = new long[nn];
    var c = new long[nn];
    for (int i = 0; i < nn; i++)
    {
        a[i] = (i % 17) - 8;
        b[i] = (i % 13) - 6;
    }
    var sw = Stopwatch.StartNew();
    for (int i = 0; i < n; i++)
    {
        int ioff = i * n;
        for (int k = 0; k < n; k++)
        {
            long aik = a[ioff + k];
            int koff = k * n;
            for (int j = 0; j < n; j++)
                c[ioff + j] = unchecked(c[ioff + j] + aik * b[koff + j]);
        }
    }
    sw.Stop();
    ulong chk = 0;
    for (int i = 0; i < nn; i++)
        chk = unchecked((chk + (ulong)c[i]) & 0x7FFFFFFFFFFFFFFFUL);
    Console.WriteLine($"RESULT matmul192 {sw.Elapsed.TotalMilliseconds:F4} {(long)chk}");
}

BenchSieve2m();
BenchSplitmix20m();
BenchBytesum64m();
BenchSort200k();
BenchFib35();
BenchMatmul192();
