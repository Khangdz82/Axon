// Auto-generated TypeScript declarations by Axon v1.2.1 (`--emit-js`)

export interface AxonWasmOptions {
  memory?: WebAssembly.Memory;
  initialPages?: number;
  maxPages?: number;
  onLog?: (chunk: string) => void;
  env?: Record<string, Function>;
  wasi?: Record<string, Function>;
  imports?: WebAssembly.Imports;
}

export interface AxonWasmModule {
  module: WebAssembly.Module;
  memory: WebAssembly.Memory;
  raw: WebAssembly.Exports;
  alloc?: (bytes: number) => number;
  free?: (ptr: number) => void;
  writeString(s: string): bigint;
  readString(packed: bigint): string;
  writeBytes(arr: ArrayLike<number>): bigint;
  readBytes(ptr: bigint | number, len: number): Uint8Array;
  writeF32Array(arr: ArrayLike<number>): bigint;
  readF32Array(ptr: bigint | number, len: number): Float32Array;
  mt_mandelbrot_worksteal(fb: bigint | number, width: bigint | number, height: bigint | number, queue_ptr: bigint | number, stats_ptr: bigint | number, tile_h: bigint | number, cx: number, cy: number, scale: number, max_iter: bigint | number, worker_id: bigint | number, show_workers: bigint | number): bigint;
  mt_atomic_stress(counter_ptr: bigint | number, iters: bigint | number, alloc_cycles: bigint | number, wid: bigint | number): bigint;
  mt_atomic_load_at(ptr: bigint | number, idx: bigint | number): bigint;
  mt_atomic_store_at(ptr: bigint | number, idx: bigint | number, val: bigint | number): void;
}

export function instantiate(source?: string | URL | Uint8Array | ArrayBuffer, opts?: AxonWasmOptions): Promise<AxonWasmModule>;
