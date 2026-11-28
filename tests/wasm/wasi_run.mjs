import fs from "node:fs";
import { WASI } from "node:wasi";

const rawArgs = process.argv.slice(2);
const sep = rawArgs.indexOf("--");
const files = sep >= 0 ? rawArgs.slice(0, sep) : rawArgs;
const progArgs = sep >= 0 ? rawArgs.slice(sep + 1) : [];

if (files.length === 0) {
  console.error("Usage: node --no-warnings tests/wasm/wasi_run.mjs <file1.wasm> [...] [-- progArgs...]");
  process.exitCode = 2;
  process.exit(2);
}

const td = new TextDecoder();
const te = new TextEncoder();

let lastRc = 0;
for (const f of files) {
  const bytes = fs.readFileSync(f);
  console.log("=== Testing", f, bytes.length, "bytes ===");
  const ok = WebAssembly.validate(bytes);
  console.log("WebAssembly.validate:", ok);
  if (!ok) { process.exitCode = 1; break; }
  let simdCnt = 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0xFD) simdCnt++;
  console.log("0xFD SIMD128 prefix occurrences:", simdCnt);
  const mod = new WebAssembly.Module(bytes);
  const imps = WebAssembly.Module.imports(mod);
  console.log("Imports:", imps.length, imps.map(x => `${x.module}.${x.name}`).join(", "));
  const wasi = new WASI({
    version: "preview1",
    args: [f, ...progArgs],
    env: process.env,
    preopens: { ".": "." },
    returnOnExit: true,
  });
  let mem = imps.some(x => x.module === "env" && x.name === "memory")
    ? new WebAssembly.Memory({ initial: 16, maximum: 4096, shared: true })
    : null;
  const env = {
    axon_log: (p, l) => {
      if (mem) process.stdout.write(td.decode(new Uint8Array(mem.buffer, p >>> 0, l >>> 0).slice()));
    },
    axon_clock_ns: () => process.hrtime.bigint(),
    axon_random_get: (p, l) => {
      if (!mem) return 1;
      const tmp = new Uint8Array(l >>> 0);
      globalThis.crypto.getRandomValues(tmp);
      new Uint8Array(mem.buffer, p >>> 0, l >>> 0).set(tmp);
      return 0;
    },
  };
  if (mem) env.memory = mem;

  // Wrap WASI fd_readdir so Node.js Windows (uvwasi ENOSYS=52) supports standard WASI Preview1 directory listing!
  const wi = { ...wasi.getImportObject().wasi_snapshot_preview1 };
  const openDirs = new Map();
  const origOpen = wi.path_open;
  const origClose = wi.fd_close;
  const origReaddir = wi.fd_readdir;
  wi.path_open = (dfd, df, pp, pl, oflags, rb, ri, ff, outFd) => {
    const r = origOpen(dfd, df, pp, pl, oflags, rb, ri, ff, outFd);
    if (r === 0 && (oflags & 2) !== 0 && mem) {
      const fd = new DataView(mem.buffer).getUint32(outFd, true);
      openDirs.set(fd, td.decode(new Uint8Array(mem.buffer, pp >>> 0, pl >>> 0).slice()));
    }
    return r;
  };
  wi.fd_close = (fd) => {
    openDirs.delete(fd);
    return origClose(fd);
  };
  wi.fd_readdir = (fd, bp, bl, cookie, bufUsedPtr) => {
    const r = origReaddir(fd, bp, bl, cookie, bufUsedPtr);
    if (r !== 52 || !openDirs.has(fd) || !mem) return r;
    const entries = fs.readdirSync(openDirs.get(fd), { withFileTypes: true });
    const dv = new DataView(mem.buffer);
    const u8 = new Uint8Array(mem.buffer);
    let off = 0;
    let idx = Number(cookie);
    while (idx < entries.length) {
      const nb = te.encode(entries[idx].name);
      if (off + 24 + nb.length > bl) break;
      dv.setBigUint64(bp + off, BigInt(idx + 1), true);
      dv.setBigUint64(bp + off + 8, 0n, true);
      dv.setUint32(bp + off + 16, nb.length, true);
      u8[bp + off + 20] = entries[idx].isDirectory() ? 3 : 4;
      u8.set(nb, bp + off + 24);
      off += 24 + nb.length;
      idx++;
    }
    dv.setUint32(bufUsedPtr, off, true);
    return 0;
  };

  const needsWasi = imps.some(x => x.module === "wasi_snapshot_preview1");
  const importObj = needsWasi ? { wasi_snapshot_preview1: wi, env } : { env };
  const inst = new WebAssembly.Instance(mod, importObj);
  mem = inst.exports.memory || mem;
  let rc = 0;
  if (typeof inst.exports._start === "function") {
    rc = wasi.start(inst);
  } else if (typeof inst.exports.main === "function") {
    rc = Number(inst.exports.main()) & 0xFF;
  }
  console.log("Exit code:", rc);
  lastRc = rc;
  if (rc !== 0) break;
}
process.exitCode = lastRc;
