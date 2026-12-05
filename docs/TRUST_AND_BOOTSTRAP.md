# Supply-Chain Security & Bootstrap Trust Model

This document describes how Axon builds and verifies its self-hosted compiler binaries, what guarantees exist today, and what remains on the roadmap to satisfy strict enterprise supply-chain standards (SLSA Level 3 / reproducible-builds).

---

## 1. Current Bootstrap Verification (Implemented Today)

Axon (`compiler_ax/`, `35` pure-Axon files, `101,603` LOC) is self-hosted: `bin/axc.exe` (and `bin/axc-linux-x64`, `bin/axc-macos-arm64`) compiles `compiler_ax/main.ax` directly into native machine code without LLVM, GCC, Clang, or MSVC.

Every CI run (`.github/workflows/ci-protect.yml`) and release build (`.github/workflows/release.yml`) enforces:

1. **3-Stage Bit-Identical Determinism (`win-x64`):**
   ```powershell
   .\bin\axc.exe build compiler_ax/main.ax -o axc_s1.exe
   .\axc_s1.exe build compiler_ax/main.ax -o axc_s2.exe
   .\axc_s2.exe build compiler_ax/main.ax -o axc_s3.exe
   ```
   - Build fails unless `SHA256(axc_s2.exe) == SHA256(axc_s3.exe)` bit-for-bit.
   - Committed `bin/axc.exe` at commit `6297450` matches `Stage 1 == Stage 2 == Stage 3` identically (`DA0430B5B84735BEC36BD3995A83B5D3045D61D26CF96A8D675EB0048B4C3F2D`).
2. **Release Integrity & Provenance:**
   - `.github/workflows/release.yml` publishes `SHA256SUMS.txt` alongside all release archives and generates **GitHub Artifact Attestations (SLSA Build Provenance)** via `actions/attest-build-provenance`.
   - `install.sh` and `install.ps1` verify downloaded archive SHA-256 digests against `SHA256SUMS.txt` over TLS 1.2+ before extraction.
3. **Binary Safety Audits:**
   - Win64 PE32+ `.pdata`/`.xdata` SEH unwind audit (`tools/verify_gate.ax -- --strict-seh`, `0` under-described prologues).
   - Khronos `spirv-val --target-env vulkan1.3` validation on every emitted GPU `.spv` artifact in CI.
   - `147/147` compile-time security & safety rejection tests (`tests/fail_compile/*.ax`).

---

## 2. Known Trust-Chain Limitations (Transparent Disclosure)

To give security teams and OSPO reviewers an accurate risk assessment:

1. **Self-Hosted Binary Seed (*Trusting Trust*):**
   - Currently, bootstrapping from a fresh clone relies on the pre-built compiler binaries committed in `bin/` (`bin/axc.exe`, `bin/axc-linux-x64`, `bin/axc-macos-arm64`).
   - While 3-stage determinism proves the compiler is reproducible and non-flaky, it does **not** by itself rule out a pre-existing compromise in the seed binary (Ken Thompson's *Reflections on Trusting Trust*).
2. **Binary Signing & OS Notarization:**
   - Release binaries currently rely on SHA-256 checksums and GitHub SLSA Build Provenance attestations, but do not yet ship with platform-vendor code signing certificates (Windows Authenticode / Apple Developer Notarization).

---

## 3. Supply-Chain Hardening Roadmap

1. **Independent Diverse-Double-Compiling (DDC) Stage-0 Seed:** Provide a minimal, auditable Stage-0 bootstrap compiler (written in C99 or portable WebAssembly) capable of compiling `compiler_ax/` from pure source with zero prebuilt binaries in Git.
2. **Remove Committed Binaries from Git History:** Transition `bin/axc*` out of the main Git tree once GitHub Releases + the Stage-0 source seed handle all CI and local bootstrap flows.
3. **Cosign / Vendor Signing:** Sign `SHA256SUMS.txt` and platform binaries for zero-warning execution on enterprise Windows and macOS fleets.
