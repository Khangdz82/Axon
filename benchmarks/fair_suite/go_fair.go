// Go Fair Safe-vs-Safe Benchmark Suite (`benchmarks/fair_suite/go_fair.go`)
package main

import (
	"fmt"
	"slices"
	"time"
)

func fibRec(n int64) int64 {
	if n <= 1 {
		return n
	}
	return fibRec(n-1) + fibRec(n-2)
}

func benchSieve2m() (float64, int64) {
	const n = 2000000
	t0 := time.Now()
	sieve := make([]byte, n+1)
	for i := range sieve {
		sieve[i] = 1
	}
	sieve[0], sieve[1] = 0, 0
	for p := 2; p*p <= n; p++ {
		if sieve[p] != 0 {
			for m := p * p; m <= n; m += p {
				sieve[m] = 0
			}
		}
	}
	var cnt int64
	for k := 2; k <= n; k++ {
		if sieve[k] != 0 {
			cnt++
		}
	}
	return float64(time.Since(t0).Nanoseconds()) / 1e6, cnt
}

func benchSplitmix20m() (float64, int64) {
	t0 := time.Now()
	var s int64 = 123456789
	var acc int64 = 0
	for i := 0; i < 20000000; i++ {
		s += 7046029254386353131
		z := s
		z = (z ^ ((z >> 30) & 0x3FFFFFFFF)) * 4658895280553007687
		z = (z ^ ((z >> 27) & 0x1FFFFFFFFF)) * 7723592293110705685
		z = z ^ ((z >> 31) & 0x1FFFFFFFF)
		acc ^= z
	}
	return float64(time.Since(t0).Nanoseconds()) / 1e6, acc & 0x7FFFFFFFFFFFFFFF
}

func benchBytesum64m() (float64, int64) {
	const n = 67108864
	b := make([]byte, n)
	for i := 0; i < n; i++ {
		b[i] = byte((i*131 + 17) & 255)
	}
	t0 := time.Now()
	var total int64
	for _, x := range b {
		total += int64(x)
	}
	return float64(time.Since(t0).Nanoseconds()) / 1e6, total
}

func benchSort200k() (float64, int64) {
	const n = 200000
	arr := make([]int64, n)
	var s int64 = 987654321
	for i := 0; i < n; i++ {
		s = (s*6364136223846793005 + 1442695040888963407) & 0x7FFFFFFFFFFFFFFF
		arr[i] = (s % 2000001) - 1000000
	}
	t0 := time.Now()
	slices.Sort(arr)
	el := float64(time.Since(t0).Nanoseconds()) / 1e6
	chk := (arr[0] + arr[n/2]*3 + arr[n-1]*7) & 0x7FFFFFFFFFFFFFFF
	return el, chk
}

func benchFib35() (float64, int64) {
	t0 := time.Now()
	res := fibRec(35)
	return float64(time.Since(t0).Nanoseconds()) / 1e6, res
}

func benchMatmul192() (float64, int64) {
	const n = 192
	const nn = n * n
	a := make([]int64, nn)
	b := make([]int64, nn)
	c := make([]int64, nn)
	for i := 0; i < nn; i++ {
		a[i] = int64(i%17) - 8
		b[i] = int64(i%13) - 6
	}
	t0 := time.Now()
	for i := 0; i < n; i++ {
		ioff := i * n
		for k := 0; k < n; k++ {
			aik := a[ioff+k]
			koff := k * n
			for j := 0; j < n; j++ {
				c[ioff+j] += aik * b[koff+j]
			}
		}
	}
	el := float64(time.Since(t0).Nanoseconds()) / 1e6
	var chk int64
	for _, v := range c {
		chk = (chk + v) & 0x7FFFFFFFFFFFFFFF
	}
	return el, chk
}

func main() {
	t1, c1 := benchSieve2m()
	t2, c2 := benchSplitmix20m()
	t3, c3 := benchBytesum64m()
	t4, c4 := benchSort200k()
	t5, c5 := benchFib35()
	t6, c6 := benchMatmul192()
	fmt.Printf("RESULT sieve2m %.4f %d\n", t1, c1)
	fmt.Printf("RESULT splitmix20m %.4f %d\n", t2, c2)
	fmt.Printf("RESULT bytesum64m %.4f %d\n", t3, c3)
	fmt.Printf("RESULT sort200k %.4f %d\n", t4, c4)
	fmt.Printf("RESULT fib35 %.4f %d\n", t5, c5)
	fmt.Printf("RESULT matmul192 %.4f %d\n", t6, c6)
}
