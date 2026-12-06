# Vyn Pure Standard Library (`std/`)

`229` pure-Vyn modules (`142,491` LOC): `179` core modules at `std/*.vyn` plus `50` Python-ecosystem modules under `std/py/*.vyn`.

Public import paths (`use std::<module>` and `use std::py::<module>`) stay flat and backward-compatible. Use `vync doc std` for live generated signatures, or see [`docs/STDLIB_ARCHITECTURE.md`](../docs/STDLIB_ARCHITECTURE.md) and [`docs/specs/PY50_CATALOG.md`](../docs/specs/PY50_CATALOG.md).

## Domain Index (`std/*.vyn`)

- **Core, Containers & Algorithms:** `prelude`, `core`, `vec`, `ds`, `collections`, `btree`, `swiss_map`, `ringbuf`, `algo`, `graph`, `itertools`, `linq`, `str`, `simd_str`, `fmt`, `binary`, `encoding`, `regex`, `difflib`, `uuid`, `crdt`
- **Memory, Concurrency & Runtime:** `memory`, `mem_guard`, `frame_arena`, `frame_cache`, `sync`, `concurrent`, `threading`, `futures`, `async_io`, `goroutine`, `rayon`, `proactor`, `actor_mesh`, `stream`, `cache`, `hot_reload`, `time_travel`, `jit`
- **OS, Systems, FFI & Hardware:** `os`, `sys`, `fs`, `io`, `path`, `glob`, `shutil`, `tempfile`, `env`, `cli`, `process`, `subprocess`, `time`, `datetime`, `log`, `logging`, `terminal`, `ffi`, `com`, `kernel`, `ring_bridge`, `iot`, `semiconductor`, `wasm`, `spirv`, `cuda`, `npu`, `source_span`
- **Data Formats & Serialization:** `json`, `json_dom`, `simd_json`, `csv`, `toml`, `configparser`, `compress`, `zlib`, `data`
- **Networking, Web & Databases:** `net`, `socket`, `tls`, `http`, `fetch`, `requests`, `url`, `web`, `ws`, `grpc`, `jwt`, `sqlite`, `postgres`, `mysql`, `redis`, `kv_acid`, `db_pool`
- **Security, Cryptography & Verification:** `crypto`, `aead`, `sign`, `pqc`, `auth`, `os_auth`, `cap`, `taint`, `shield`, `sandbox`, `secret_mem`, `secrets`, `ai_firewall`, `sec_test`, `sec_corpus`, `sec_fuzz`, `sec_instr`, `sec_meta`, `sec_mutate`, `sec_oracle`, `sec_sast`, `sec_sym`
- **Math, Numerics, Stats & ML:** `math`, `math3d`, `bigint`, `decimal`, `numeric`, `linalg`, `prob`, `rand`, `stats`, `dataframe`, `numpy`, `ml`, `sklearn`, `quant`
- **AI, LLM & Agent Tooling:** `ai`, `ai_agent`, `ai_autograd`, `ai_engine`, `ai_eval`, `ai_gguf`, `ai_harness`, `ai_local`, `ai_lora`, `ai_math`, `ai_nn`, `ai_quant`, `ai_serve`, `agent_toolkit`, `faiss`, `llama`, `onnx`, `safetensors`, `tiktoken`, `torch`, `transformers`, `vllm`, `mcp`, `mcp_python`
- **Desktop / Web UI (`Lumina` & `Photon`):** `lumina`, `photon`, `photon_span`, `gui`, `ui`, `ui_3d`, `ui_aot`, `ui_js`, `ui_js_vm`, `ui_layout`, `ui_render`, `ui_signal`, `ui_svg`, `ui_tailwind`, `html`, `css`, `webview`
- **Game Engine, Audio & Testing:** `game`, `game2d`, `game3d`, `game_ecs`, `game_physics`, `game_render`, `audio`, `test_kit`, `bench`
- **Python Ecosystem (`std/py/`):** 50 modules covering scientific computing, NLP, RL, serialization, validation, and utilities (`use std::py::<name>`).
