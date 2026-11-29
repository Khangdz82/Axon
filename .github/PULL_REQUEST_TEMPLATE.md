## Summary
<!-- Concisely describe what this PR changes, why, and the scope of affected files. -->

## Type of Change
- [ ] Compiler (`compiler_ax/`)
- [ ] Standard Library (`std/`)
- [ ] Tooling / Packaging / CI (`.github/`, `packaging/`, `tools/`, `editors/`)
- [ ] Benchmarks / Documentation (`benchmarks/`, `docs/`, `README.md`)

## Verification Evidence
<!-- Paste verbatim verification outputs or check off applicable gates. -->
- [ ] Pure Axon (`.ax`) policy respected for compiler & stdlib (no unapproved external runtime/build dependencies)
- [ ] Static check passes: `axc check compiler_ax/main.ax`
- [ ] Negative compile gates pass: `tests/fail_compile/*.ax` (`147/147` rejected)
- [ ] Positive test suite passes: `tests/pass/*.ax` static check & relevant runtime `@test` cases
- [ ] **If `compiler_ax/` changed:** 3-stage deterministic bootstrap verified (`SHA256(s2) == SHA256(s3)`), PE SEH audit (`0` S1), Alive2-lite & GPU/ABI gates verified
- [ ] **If benchmarks/metrics changed:** Raw reproducible script output & exact commit hash attached
