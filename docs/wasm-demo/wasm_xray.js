// Real W3C WebAssembly 3.0 Binary X-Ray Parser (Sections, Imports/Exports, 0xFD SIMD128 & Relaxed SIMD, 0x12/0x13 Tail Calls & 0xFE Atomics Decoder)
const SECTION_NAMES = {
  0: "Custom",
  1: "Type",
  2: "Import",
  3: "Function",
  4: "Table",
  5: "Memory",
  6: "Global",
  7: "Export",
  8: "Start",
  9: "Element",
  10: "Code",
  11: "Data",
  12: "DataCount",
};

const SECTION_COLORS = {
  0: "#8A847A",
  1: "#524E47",
  2: "#B83214",
  3: "#6E685F",
  4: "#9A5B13",
  5: "#1B6B3A",
  6: "#A67C2E",
  7: "#2D6A4F",
  9: "#787268",
  10: "#161513",
  11: "#A8A29E",
};

const SIMD_OP_NAMES = {
  0: "v128.load",
  11: "v128.store",
  12: "v128.const",
  13: "i8x16.shuffle",
  15: "i8x16.splat",
  17: "i32x4.splat",
  18: "i64x2.splat",
  19: "f32x4.splat",
  20: "f64x2.splat",
  27: "i32x4.extract_lane",
  29: "i64x2.extract_lane",
  31: "f32x4.extract_lane",
  33: "f64x2.extract_lane",
  35: "i8x16.eq",
  42: "i8x16.le_u",
  44: "i8x16.ge_u",
  78: "v128.and",
  80: "v128.or",
  82: "v128.bitselect",
  83: "v128.any_true",
  99: "i8x16.all_true",
  100: "i8x16.bitmask",
  124: "i16x8.extadd_pairwise_i8x16_s",
  125: "i16x8.extadd_pairwise_i8x16_u",
  126: "i32x4.extadd_pairwise_i16x8_s",
  127: "i32x4.extadd_pairwise_i16x8_u",
  174: "i32x4.add",
  199: "i64x2.extend_low_i32x4_s",
  200: "i64x2.extend_high_i32x4_s",
  201: "i64x2.extend_low_i32x4_u",
  202: "i64x2.extend_high_i32x4_u",
  206: "i64x2.add",
  228: "f32x4.add",
  229: "f32x4.sub",
  230: "f32x4.mul",
  240: "f64x2.add",
  241: "f64x2.sub",
  242: "f64x2.mul",
  256: "i8x16.relaxed_swizzle",
  261: "f32x4.relaxed_madd",
  263: "f64x2.relaxed_madd",
  275: "i32x4.relaxed_dot_i8x16_i7x16_add_s",
};

const ATOMIC_OP_NAMES = {
  0: "memory.atomic.notify",
  1: "memory.atomic.wait32",
  2: "memory.atomic.wait64",
  3: "atomic.fence",
  16: "i32.atomic.load",
  17: "i64.atomic.load",
  23: "i32.atomic.store",
  24: "i64.atomic.store",
  30: "i32.atomic.rmw.add",
  31: "i64.atomic.rmw.add",
  72: "i32.atomic.rmw.cmpxchg",
  73: "i64.atomic.rmw.cmpxchg",
};

function readUleb(bytes, pos, end = bytes.length) {
  const limit = Math.min(end, bytes.length);
  let val = 0;
  let shift = 0;
  let count = 0;
  while (pos < limit && count < 5) {
    const b = bytes[pos++];
    val |= (b & 0x7f) << shift;
    count++;
    if ((b & 0x80) === 0) break;
    shift += 7;
  }
  return [val >>> 0, pos];
}

function skipSleb(bytes, pos, end = bytes.length, maxBytes = 10) {
  const limit = Math.min(end, bytes.length);
  let count = 0;
  while (pos < limit && count < maxBytes) {
    const b = bytes[pos++];
    count++;
    if ((b & 0x80) === 0) break;
  }
  return pos;
}

function skipValType(bytes, pos, end) {
  const limit = Math.min(end, bytes.length);
  if (pos >= limit) return limit;
  const b = bytes[pos++];
  if (b === 0x63 || b === 0x64) {
    return skipSleb(bytes, pos, limit, 5);
  }
  return pos;
}

function skipBlockType(bytes, pos, end) {
  const limit = Math.min(end, bytes.length);
  if (pos >= limit) return limit;
  const b = bytes[pos];
  if (b === 0x63 || b === 0x64) {
    return skipSleb(bytes, pos + 1, limit, 5);
  }
  return skipSleb(bytes, pos, limit, 5);
}

function skipMemArg(bytes, pos, end) {
  const limit = Math.min(end, bytes.length);
  let align;
  [align, pos] = readUleb(bytes, pos, limit);
  if ((align & 0x40) !== 0) {
    [, pos] = readUleb(bytes, pos, limit); // multi-memory memidx
  }
  [, pos] = readUleb(bytes, pos, limit); // offset
  return pos;
}

function scanCodeBody(bytes, start, end, simdCounts, atomicCounts, w3Stats) {
  const limit = Math.min(end, bytes.length);
  // Skip local decls first
  let [locDecls, p] = readUleb(bytes, start, limit);
  for (let i = 0; i < locDecls && p < limit; i++) {
    [, p] = readUleb(bytes, p, limit);
    p = skipValType(bytes, p, limit);
  }
  let insnCount = 0;
  while (p < limit) {
    const op = bytes[p++];
    insnCount++;
    if (op === 0x02 || op === 0x03 || op === 0x04) {
      p = skipBlockType(bytes, p, limit);
    } else if (
      op === 0x0C ||
      op === 0x0D ||
      op === 0x10 ||
      op === 0x12 ||
      op === 0x14 ||
      op === 0x15 ||
      (op >= 0x20 && op <= 0x26) ||
      op === 0xD2
    ) {
      if (op === 0x12) {
        w3Stats.tailCalls++;
        w3Stats.tailCounts["return_call"] = (w3Stats.tailCounts["return_call"] || 0) + 1;
      } else if (op === 0x15) {
        w3Stats.tailCalls++;
        w3Stats.tailCounts["return_call_ref"] = (w3Stats.tailCounts["return_call_ref"] || 0) + 1;
      }
      [, p] = readUleb(bytes, p, limit);
    } else if (op === 0x0E) {
      let n;
      [n, p] = readUleb(bytes, p, limit);
      for (let i = 0; i <= n && p < limit; i++) [, p] = readUleb(bytes, p, limit);
    } else if (op === 0x11 || op === 0x13) {
      if (op === 0x13) {
        w3Stats.tailCalls++;
        w3Stats.tailCounts["return_call_indirect"] = (w3Stats.tailCounts["return_call_indirect"] || 0) + 1;
      }
      [, p] = readUleb(bytes, p, limit);
      [, p] = readUleb(bytes, p, limit);
    } else if (op === 0x1C) {
      let n;
      [n, p] = readUleb(bytes, p, limit);
      for (let i = 0; i < n && p < limit; i++) p = skipValType(bytes, p, limit);
    } else if (op >= 0x28 && op <= 0x3E) {
      p = skipMemArg(bytes, p, limit);
    } else if (op === 0x3F || op === 0x40) {
      [, p] = readUleb(bytes, p, limit);
    } else if (op === 0x41) {
      p = skipSleb(bytes, p, limit, 5);
    } else if (op === 0x42) {
      p = skipSleb(bytes, p, limit, 10);
    } else if (op === 0x43) {
      p = Math.min(p + 4, limit);
    } else if (op === 0x44) {
      p = Math.min(p + 8, limit);
    } else if (op === 0xD0) {
      p = skipSleb(bytes, p, limit, 5);
    } else if (op === 0xFC) {
      let sub;
      [sub, p] = readUleb(bytes, p, limit);
      if (sub === 8 || sub === 10 || sub === 12 || sub === 14) {
        [, p] = readUleb(bytes, p, limit);
        [, p] = readUleb(bytes, p, limit);
      } else if (sub === 9 || sub === 11 || sub === 13 || (sub >= 15 && sub <= 17)) {
        [, p] = readUleb(bytes, p, limit);
      }
    } else if (op === 0xFD) {
      let sub;
      [sub, p] = readUleb(bytes, p, limit);
      const name = SIMD_OP_NAMES[sub] || `simd.0x${sub.toString(16)}`;
      simdCounts[name] = (simdCounts[name] || 0) + 1;
      if (sub >= 256) {
        w3Stats.relaxedSimd++;
        w3Stats.relaxedCounts[name] = (w3Stats.relaxedCounts[name] || 0) + 1;
      }
      if (sub <= 11 || sub === 92 || sub === 93) {
        p = skipMemArg(bytes, p, limit);
      } else if (sub >= 84 && sub <= 91) {
        p = skipMemArg(bytes, p, limit);
        p = Math.min(p + 1, limit);
      } else if (sub === 12 || sub === 13) {
        p = Math.min(p + 16, limit);
      } else if (sub >= 21 && sub <= 34) {
        p = Math.min(p + 1, limit);
      }
    } else if (op === 0xFE) {
      let sub;
      [sub, p] = readUleb(bytes, p, limit);
      const name = ATOMIC_OP_NAMES[sub] || `atomic.0x${sub.toString(16)}`;
      atomicCounts[name] = (atomicCounts[name] || 0) + 1;
      if (sub === 3) {
        p = Math.min(p + 1, limit); // fence reserved byte
      } else {
        p = skipMemArg(bytes, p, limit);
      }
    }
  }
  return insnCount;
}

export function inspectWasmBinary(bytes, wasmModule) {
  const isU8 = bytes instanceof Uint8Array;
  const hasHeader =
    isU8 &&
    bytes.length >= 8 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x61 &&
    bytes[2] === 0x73 &&
    bytes[3] === 0x6d;
  const valid = isU8 ? WebAssembly.validate(bytes) : false;
  const sections = [];
  const simdCounts = {};
  const atomicCounts = {};
  const w3Stats = { relaxedSimd: 0, tailCalls: 0, relaxedCounts: {}, tailCounts: {} };
  let funcCount = 0;
  let totalInsns = 0;

  if (hasHeader) {
    let pos = 8;
    while (pos < bytes.length) {
      const secStart = pos;
      const id = bytes[pos++];
      let size;
      [size, pos] = readUleb(bytes, pos, bytes.length);
      const bodyStart = pos;
      const bodyEnd = Math.min(pos + size, bytes.length);
      sections.push({
        id,
        name: SECTION_NAMES[id] || `Section ${id}`,
        color: SECTION_COLORS[id] || "#64748B",
        offset: secStart,
        size: bodyEnd - secStart,
        payloadSize: bodyEnd - bodyStart,
      });
      if (id === 10 && bodyEnd <= bytes.length) {
        let p = bodyStart;
        [funcCount, p] = readUleb(bytes, p, bodyEnd);
        for (let i = 0; i < funcCount && p < bodyEnd; i++) {
          let fsz;
          [fsz, p] = readUleb(bytes, p, bodyEnd);
          const fnEnd = Math.min(p + fsz, bodyEnd);
          totalInsns += scanCodeBody(bytes, p, fnEnd, simdCounts, atomicCounts, w3Stats);
          p = fnEnd;
        }
      }
      pos = bodyEnd;
    }
  }

  const imports = wasmModule ? WebAssembly.Module.imports(wasmModule) : [];
  const exports = wasmModule ? WebAssembly.Module.exports(wasmModule) : [];
  const simdTotal = Object.values(simdCounts).reduce((a, b) => a + b, 0);
  const atomicTotal = Object.values(atomicCounts).reduce((a, b) => a + b, 0);

  return {
    valid,
    totalBytes: isU8 ? bytes.length : 0,
    sections,
    funcCount,
    totalInsns,
    imports,
    exports,
    simdCounts,
    simdTotal,
    relaxedSimdTotal: w3Stats.relaxedSimd,
    relaxedCounts: w3Stats.relaxedCounts,
    tailCallTotal: w3Stats.tailCalls,
    tailCallCounts: w3Stats.tailCounts,
    atomicCounts,
    atomicTotal,
  };
}
