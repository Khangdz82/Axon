# Vyn Programming Language (`.vyn`) Zero-Conflict Merge Playbook

This branch (`feat/vyn-lang`) isolates the full migration from legacy `.vyn` / `vync` to **Vyn Programming Language (`.vyn`) / `vync`** using a 4-commit structure engineered for clean merges with concurrent work on `master`:

1. **Commit 1 (`feat(vyn)`)**: Dual-extension compiler & stdlib support (`.vyn` primary, `.vyn` fallback; `vyn.toml` primary, `vyn.toml` fallback), `.gitattributes`, and `tools/migrate_to_vyn.py`.
2. **Commit 2 (`refactor(vyn)!`)**: **100% pure `git mv` rename** of all `718` `*.vyn` source files directly to `*.vyn` with **zero content edits**. Because similarity is 100%, Git's `ort` merge strategy automatically replays concurrent diffs from `master` (`compiler/codegen/*.vyn`, `std/*.vyn`, `compiler/jit/core.vyn`, etc.) directly onto their renamed `*.vyn` counterparts without `modify/delete` conflicts.
3. **Commit 3 (`feat(vyn)!`)**: Full Vyn rebrand (`vync`, `vyn.toml`, `vyn.lock`, `vyn_mcp.json`, `VYN_LLM_SPEC.md`, `editors/vscode-vyn`, `editors/tree-sitter-vyn`, packaging, installers, CI workflows, docs, tests, hygiene gate).
4. **Commit 4 (`chore(bin)`)**: Deterministic 3-stage self-hosted `bin/vync.exe` (Stage 2 SHA-256 == Stage 3 SHA-256), `bin/vync_jit.dll`, `bin/vync-linux-x64`, and `bin/vync-macos-arm64`.

## Fast Standardization Procedure When Merging `master`

Once the concurrent agent commits its changes to `master`:

```powershell
# 1. Merge master into feat/vyn-lang with expanded rename limit so Git ort tracks every .vyn -> .vyn rename
git -c merge.renameLimit=4096 merge master

# 2. Preview any brand-new .vyn files introduced on master
python tools/migrate_to_vyn.py --dry-run

# 3. Convert any brand-new .vyn files to .vyn via pure git mv
python tools/migrate_to_vyn.py --apply

# 4. Verify zero .vyn files remain & repository hygiene passes
python tools/migrate_to_vyn.py --verify
python tools/check_repo_hygiene.py

# 5. Rebuild deterministic 3-stage self-hosted compiler + JIT DLL + cross-OS targets
.\bin\vync.exe build compiler/main.vyn -Os -o vync_s1.exe
.\vync_s1.exe build compiler/main.vyn -Os -o vync_s2.exe
.\vync_s2.exe build compiler/main.vyn -Os -o vync_s3.exe
# Verify Stage 2 SHA256 == Stage 3 SHA256, then promote vync_s3.exe -> bin/vync.exe
Move-Item -Force vync_s3.exe bin/vync.exe
Remove-Item -Force vync_s1.exe, vync_s2.exe
.\bin\vync.exe build compiler/jit/dll_api.vyn --shared -Os -o bin/vync_jit.dll
.\bin\vync.exe build compiler/main.vyn --target linux-x64 -Os -o bin/vync-linux-x64
.\bin\vync.exe build compiler/main.vyn --target macos-arm64 -Os -o bin/vync-macos-arm64

# 6. Run full regression & SEH unwind audit gates
.\bin\vync.exe run tools/verify_gate.vyn -- --audit-seh=bin/vync.exe --strict-seh
.\bin\vync.exe run tools/alive_check.vyn
```

## Notes for GitHub Branch Protection

- `.github/workflows/ci-protect.yml` and `.github/rulesets/protect-master.json` are synchronized on the `verify-vyn` check context. If GitHub Repository Rulesets are enforced remotely, update the required status check context from `verify-vyn` to `verify-vyn` when merging into `master`.
