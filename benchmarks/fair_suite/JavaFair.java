// Java 21 Fair Safe-vs-Safe Benchmark Suite (`benchmarks/fair_suite/JavaFair.java`)
// 100% SAFE idiomatic Java — identical algorithms & bit-identical checksums.
import java.util.Arrays;

public class JavaFair {
    static long fibRec(long n) {
        if (n <= 1) return n;
        return fibRec(n - 1) + fibRec(n - 2);
    }

    static void benchSieve2m() {
        int n = 2_000_000;
        long t0 = System.nanoTime();
        byte[] sieve = new byte[n + 1];
        Arrays.fill(sieve, (byte) 1);
        sieve[0] = 0;
        sieve[1] = 0;
        for (int p = 2; p * p <= n; p++) {
            if (sieve[p] != 0) {
                for (int m = p * p; m <= n; m += p) {
                    sieve[m] = 0;
                }
            }
        }
        long cnt = 0;
        for (int k = 2; k <= n; k++) {
            if (sieve[k] != 0) cnt++;
        }
        double el = (System.nanoTime() - t0) / 1_000_000.0;
        System.out.printf("RESULT sieve2m %.4f %d%n", el, cnt);
    }

    static void benchSplitmix20m() {
        long t0 = System.nanoTime();
        long s = 123456789L;
        long acc = 0L;
        for (int i = 0; i < 20_000_000; i++) {
            s += 7046029254386353131L;
            long z = s;
            z = (z ^ (z >>> 30)) * 4658895280553007687L;
            z = (z ^ (z >>> 27)) * 7723592293110705685L;
            z = z ^ (z >>> 31);
            acc ^= z;
        }
        double el = (System.nanoTime() - t0) / 1_000_000.0;
        System.out.printf("RESULT splitmix20m %.4f %d%n", el, acc & 0x7FFFFFFFFFFFFFFFL);
    }

    static void benchBytesum64m() {
        int n = 67_108_864;
        byte[] b = new byte[n];
        for (int i = 0; i < n; i++) {
            b[i] = (byte) ((i * 131 + 17) & 255);
        }
        long t0 = System.nanoTime();
        long total = 0;
        for (int i = 0; i < n; i++) {
            total += (b[i] & 0xFF);
        }
        double el = (System.nanoTime() - t0) / 1_000_000.0;
        System.out.printf("RESULT bytesum64m %.4f %d%n", el, total);
    }

    static void benchSort200k() {
        int n = 200_000;
        long[] arr = new long[n];
        long s = 987654321L;
        for (int i = 0; i < n; i++) {
            s = (s * 6364136223846793005L + 1442695040888963407L) & 0x7FFFFFFFFFFFFFFFL;
            arr[i] = (s % 2_000_001L) - 1_000_000L;
        }
        long t0 = System.nanoTime();
        Arrays.sort(arr);
        double el = (System.nanoTime() - t0) / 1_000_000.0;
        long chk = (arr[0] + arr[n / 2] * 3L + arr[n - 1] * 7L) & 0x7FFFFFFFFFFFFFFFL;
        System.out.printf("RESULT sort200k %.4f %d%n", el, chk);
    }

    static void benchFib35() {
        long t0 = System.nanoTime();
        long res = fibRec(35);
        double el = (System.nanoTime() - t0) / 1_000_000.0;
        System.out.printf("RESULT fib35 %.4f %d%n", el, res);
    }

    static void benchMatmul192() {
        int n = 192;
        int nn = n * n;
        long[] a = new long[nn];
        long[] b = new long[nn];
        long[] c = new long[nn];
        for (int i = 0; i < nn; i++) {
            a[i] = (i % 17) - 8;
            b[i] = (i % 13) - 6;
        }
        long t0 = System.nanoTime();
        for (int i = 0; i < n; i++) {
            int ioff = i * n;
            for (int k = 0; k < n; k++) {
                long aik = a[ioff + k];
                int koff = k * n;
                for (int j = 0; j < n; j++) {
                    c[ioff + j] += aik * b[koff + j];
                }
            }
        }
        double el = (System.nanoTime() - t0) / 1_000_000.0;
        long chk = 0;
        for (int i = 0; i < nn; i++) {
            chk = (chk + c[i]) & 0x7FFFFFFFFFFFFFFFL;
        }
        System.out.printf("RESULT matmul192 %.4f %d%n", el, chk);
    }

    public static void main(String[] args) {
        benchSieve2m();
        benchSplitmix20m();
        benchBytesum64m();
        benchSort200k();
        benchFib35();
        benchMatmul192();
    }
}
