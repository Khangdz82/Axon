// Node.js Fair Benchmark Suite (`benchmarks/fair_suite/node_fair.mjs`)
import { performance } from "node:perf_hooks";

const MASK63 = 0x7fffffffffffffffn;

function fibRec(n) {
  if (n <= 1) return n;
  return fibRec(n - 1) + fibRec(n - 2);
}

function benchSieve2m() {
  const n = 2000000;
  const t0 = performance.now();
  const sieve = new Uint8Array(n + 1);
  sieve.fill(1);
  sieve[0] = 0;
  sieve[1] = 0;
  for (let p = 2; p * p <= n; p++) {
    if (sieve[p] !== 0) {
      for (let m = p * p; m <= n; m += p) sieve[m] = 0;
    }
  }
  let cnt = 0;
  for (let k = 2; k <= n; k++) if (sieve[k] !== 0) cnt++;
  return [performance.now() - t0, BigInt(cnt)];
}

function benchSplitmix20m() {
  const t0 = performance.now();
  let s = 123456789n;
  let acc = 0n;
  const c1 = 7046029254386353131n;
  const c2 = 4658895280553007687n;
  const c3 = 7723592293110705685n;
  for (let i = 0; i < 20000000; i++) {
    s = BigInt.asIntN(64, s + c1);
    let z = s;
    z = BigInt.asIntN(64, (z ^ ((z >> 30n) & 0x3ffffffffn)) * c2);
    z = BigInt.asIntN(64, (z ^ ((z >> 27n) & 0x1fffffffffn)) * c3);
    z = BigInt.asIntN(64, z ^ ((z >> 31n) & 0x1ffffffffn));
    acc = BigInt.asIntN(64, acc ^ z);
  }
  return [performance.now() - t0, acc & MASK63];
}

function benchBytesum64m() {
  const n = 67108864;
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = (i * 131 + 17) & 255;
  const t0 = performance.now();
  let total = 0;
  for (let i = 0; i < n; i++) total += b[i];
  return [performance.now() - t0, BigInt(total)];
}

function benchSort200k() {
  const n = 200000;
  const arr = new Int32Array(n);
  let s = 987654321n;
  for (let i = 0; i < n; i++) {
    s = (s * 6364136223846793005n + 1442695040888963407n) & MASK63;
    arr[i] = Number((s % 2000001n) - 1000000n);
  }
  const t0 = performance.now();
  arr.sort();
  const el = performance.now() - t0;
  const chk = (BigInt(arr[0]) + BigInt(arr[n >> 1]) * 3n + BigInt(arr[n - 1]) * 7n) & MASK63;
  return [el, chk];
}

function benchFib35() {
  const t0 = performance.now();
  const res = fibRec(35);
  return [performance.now() - t0, BigInt(res)];
}

function benchMatmul192() {
  const n = 192;
  const nn = n * n;
  const a = new Int32Array(nn);
  const b = new Int32Array(nn);
  const c = new Int32Array(nn);
  for (let i = 0; i < nn; i++) {
    a[i] = (i % 17) - 8;
    b[i] = (i % 13) - 6;
  }
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const ioff = i * n;
    for (let k = 0; k < n; k++) {
      const aik = a[ioff + k];
      const koff = k * n;
      for (let j = 0; j < n; j++) c[ioff + j] += aik * b[koff + j];
    }
  }
  const el = performance.now() - t0;
  let chk = 0n;
  for (let i = 0; i < nn; i++) chk = (chk + BigInt(c[i])) & MASK63;
  return [el, chk];
}

for (const [name, fn] of [
  ["sieve2m", benchSieve2m],
  ["splitmix20m", benchSplitmix20m],
  ["bytesum64m", benchBytesum64m],
  ["sort200k", benchSort200k],
  ["fib35", benchFib35],
  ["matmul192", benchMatmul192],
]) {
  const [t, c] = fn();
  console.log(`RESULT ${name} ${t.toFixed(4)} ${c.toString()}`);
}
