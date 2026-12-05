# Contributing to Axon

Thank you for your interest in contributing to the Axon programming language and toolchain. All changes to `master` must be submitted via Pull Request, reviewed by a code owner (`.github/CODEOWNERS`), and pass automated CI checks (`.github/workflows/ci-protect.yml`).

Participation in this project is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). For security issues, follow [SECURITY.md](SECURITY.md) rather than opening a public issue or PR.

## Engineering Principles

1. **100% Self-Hosted Pure Axon:** Compiler passes (`compiler_ax/`) and standard library modules (`std/`) must be written in pure Axon (`.ax`). Do not add LLVM, GCC, Clang, MSVC, Python, or Node.js dependencies to the compiler or runtime.
2. **Deterministic Builds & Zero Temp Artifacts:** `axc check`, `axc test`, and `axc run` must leave zero leftover temporary files behind. Compiler binaries must remain bit-for-bit reproducible across 3-stage self-hosting bootstrap.
3. **Verifiable Claims Only:** Any performance, binary-size, or security claim added to documentation must be backed by a reproducible command and verbatim measured output in `benchmarks/`.
4. **Safety Invariants:** Never weaken Perceus ownership (`E0201`–`E0205`), capability attenuation (`E0501`/`E0504`), taint tracking (`E0502`), `unsafe` boundaries (`E0503`), or `--shield` runtime traps.

## Development Workflow

1. Fork or branch from `master` using a descriptive branch name (`feat/...`, `fix/...`, `perf/...`, `docs/...`, `chore/...`).
2. Keep pull requests focused and atomic.
3. Run the required verification gates locally before opening a PR.

## Required Verification Gates

### 1. Static Compiler Verification

```bash
# Windows
.\bin\axc.exe check compiler_ax/main.ax

# Linux
./bin/axc-linux-x64 check compiler_ax/main.ax
```

### 2. Full Regression, SEH, Alive2-Lite & GPU/ABI Gates

```powershell
# Run positive runtime tests + all 147 negative fail_compile gates
.\bin\axc.exe run tools/verify_gate.ax

# Audit Win64 PE32+ .pdata/.xdata SEH unwind coverage (must report 0 S1)
.\bin\axc.exe run tools/verify_gate.ax -- --audit-seh=bin/axc.exe --strict-seh

# Verify optimization equivalence & GPU std430 / COM vtable ABI parity (-O0 and -O3)
.\bin\axc.exe run tools/alive_check.ax
.\bin\axc.exe run tools/verify_gate.ax -- --gpu-abi-gate
```

### 3. 3-Stage Deterministic Bootstrap (Mandatory When Editing `compiler_ax/`)

```powershell
.\bin\axc.exe build compiler_ax/main.ax -o axc_s1.exe
.\axc_s1.exe build compiler_ax/main.ax -o axc_s2.exe
.\axc_s2.exe build compiler_ax/main.ax -o axc_s3.exe
(Get-FileHash axc_s2.exe -Algorithm SHA256).Hash -eq (Get-FileHash axc_s3.exe -Algorithm SHA256).Hash
Remove-Item -Force axc_s1.exe, axc_s2.exe, axc_s3.exe
```

`SHA256(axc_s2.exe)` must equal `SHA256(axc_s3.exe)` bit-for-bit before merging.
