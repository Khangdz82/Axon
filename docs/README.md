# Axon Documentation Index (`v1.2.1`)

Canonical engineering documentation for the Axon programming language (`.ax`), self-hosted compiler (`compiler_ax/`), and pure-Axon standard library (`std/`).

## Language & Learning Guides

| Document | Audience | Description |
| :--- | :--- | :--- |
| [`SPECIFICATION.md`](SPECIFICATION.md) | Language / Systems Engineers | Normative core EBNF grammar, static type/Perceus ownership rules, security gates (`E0501`–`E0504`), ABI & SemVer policy |
| [`TRUST_AND_BOOTSTRAP.md`](TRUST_AND_BOOTSTRAP.md) | Security / OSPO Reviewers | Self-hosted bootstrap verification, SLSA provenance, known trust-chain limitations & Stage-0 seed roadmap |
| [`guides/LEARN_AXON_EN.md`](guides/LEARN_AXON_EN.md) | Developers (English) | Comprehensive language tutorial covering Flow Syntax, types, Perceus 0-GC, and systems workflows |
| [`guides/LEARN_AXON_VI.md`](guides/LEARN_AXON_VI.md) | Developers (Vietnamese) | Full Vietnamese Axon language curriculum |
| [`LEARN_AXON_HUMAN.md`](LEARN_AXON_HUMAN.md) | Developers | Concise developer handbook from scripts to native apps |
| [`AXON_LLM_SPEC.md`](../AXON_LLM_SPEC.md) | Tooling / AI Agents | Compact syntax and safety quick reference |

## Architecture & Standard Library

| Document | Scope | Description |
| :--- | :--- | :--- |
| [`STDLIB_ARCHITECTURE.md`](STDLIB_ARCHITECTURE.md) | `std/` (`218` modules) | Two-tier standard library architecture (`168` core `std/*.ax` + `50` `std/py/*.ax`) |
| [`STDLIB_FULL_REFERENCE.md`](STDLIB_FULL_REFERENCE.md) | `std/*.ax` | Core standard library API index (run `axc doc std` for live source signatures) |
| [`PY50_CATALOG.md`](PY50_CATALOG.md) | `std/py/*.ax` (`50` modules) | Catalog of pure-Axon scientific, ML, serialization, and utility libraries |
| [`MEMORY_ARCHITECTURE.md`](MEMORY_ARCHITECTURE.md) | Compiler & Runtime | Perceus linear ownership (0-GC), `@no_alloc`, `FrameArena`, `ObjectPool`, and Ring 0/3 safety |
| [`SEMICONDUCTOR_IOT_AI_SPEC.md`](SEMICONDUCTOR_IOT_AI_SPEC.md) | Hardware & AI | Bare-metal IoT, semiconductor register interfaces, NPU, and quantized inference specs |

## Benchmarks & Demos

| Resource | Description |
| :--- | :--- |
| [`benchmarks/README.md`](../benchmarks/README.md) | Benchmark methodology, statistical protocol, algorithmic/codegen transparency disclosures, and reproduction commands |
| [`benchmarks/BENCHMARK_REPORT.md`](../benchmarks/BENCHMARK_REPORT.md) | Reproducible multi-language benchmark report (`fair_suite`, `bench_hard`, `bench_30_suite`, binary sizes) |
| [`PY50_BENCHMARK_REPORT.md`](PY50_BENCHMARK_REPORT.md) | Live-measured PY50 pure-Axon vs Python 3.11 + C/C++/Cython parity and timing report |
| [`wasm-demo/README.md`](wasm-demo/README.md) | Zero-LLVM WebAssembly 2.0 + SIMD128 + W3C Threads interactive showcase |

## AI Agent Integration

| Document | Description |
| :--- | :--- |
| [`AGENTS.md`](../AGENTS.md) | Workspace coding-agent engineering rules and feedback loop |
| [`AGENT_MASTER_GUIDE.md`](AGENT_MASTER_GUIDE.md) | Module lookup matrix, error code dictionary (`E0001..E0604`), and grammar rules |
| [`AGENT_FULLSTACK_GUIDE.md`](AGENT_FULLSTACK_GUIDE.md) | End-to-end pure-Axon networking, TLS, database, gRPC, GUI, and FFI patterns |

## Governance & Internal Records

- **Governance:** [`SECURITY.md`](../SECURITY.md) · [`CONTRIBUTING.md`](../CONTRIBUTING.md) · [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md) · [`CHANGELOG.md`](../CHANGELOG.md) · [`LICENSE`](../LICENSE)
- **Internal Notes & Historical Archive:** [`docs/internal/README.md`](internal/README.md)
