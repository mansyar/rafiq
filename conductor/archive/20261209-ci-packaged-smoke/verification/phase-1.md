# Phase 1 evidence — installed-package Windows smoke gate

Track: `20261209-ci-packaged-smoke` · Phase: 1 · Branch: `chore/20261209-ci-packaged-smoke`
Branch base: `6ecd23e21d577e00f50be8ca5e6dd8fa3a107856` (main `9ab29e0`)
Goal: a required Windows PR-gate job installs the unsigned package OUTSIDE the
workspace, launches the installed app isolated, and asserts clean startup —
proven red on the 1.7.0 defect class and green on current code.

## Delivered scope

- **P1.T1** — `9093e56a97744f492a573e6587a37d36e62e2add`
  `test(native-smoke): cover the installed NSIS package layout`
  - New `scripts/native-smoke-installed.mjs`: builds an unsigned NSIS bundle
    (`scripts/tauri-unsigned.json` + generated per-window
    `--remote-debugging-port=<free port>`, `createUpdaterArtifacts: false`),
    silently installs with `<installer>.exe /S /D=<prefix>` to a temp prefix,
    asserts via a pure helper that the prefix is outside the workspace,
    discovers the installed product exe (excluding NSIS uninstallers), seeds a
    v2 DB, launches only the installed exe with isolated
    `TAURI_E2E_APP_DATA_DIR`/`WEBVIEW2_USER_DATA_FOLDER`, races CDP readiness
    against the child `exit` event (fail-fast on panic/exit 101), and asserts
    CDP page `http://tauri.localhost`, Today `Rafiq v1.7.1`, `db_status.version
    == 4`, and a Quran bookmark round-trip. On failure it writes `result.json`
    and prints a bounded tail of `installed-app.log`; `finally` closes the
    browser, stops the process tree, and deletes data dir + install prefix
    unless `--keep-data`.
  - Additive-only exports from `scripts/native-smoke.mjs`
    (`connectToApp`, `findAppPage`, `invoke`, `readTodayUi`, `waitForCdp`,
    `writeSmokeConfig`). Its CLI and runtime behaviour are unchanged (NFR-3).
  - New `scripts/native-smoke-installed.test.mjs` registered in `test:native-smoke`;
    `package.json` gained `native:smoke:installed` →
    `node --experimental-sqlite scripts/native-smoke-installed.mjs`.
- **P1.T2** — `02bf4eaa8e202141c4aba2e4eef12f9d4208ad3f`
  `ci: gate installed-package startup smoke on Windows PRs`
  - Required `native-smoke-installed` job in `.github/workflows/ci.yml`,
    mirroring `native-smoke`: `windows-latest`, 30 min, node 24 + pnpm cache,
    rust-cache (`workspaces: ". -> src-tauri/target"`, `cache-targets: "false"`,
    `save-if main`), `pnpm install --frozen-lockfile`, `pnpm test:native-smoke`,
    `pnpm native:smoke:installed`, and `if: always()` upload of
    `.conductor/evidence/native-smoke-*` as `native-smoke-installed-evidence`
    (7 days, hidden files, `if-no-files-found: ignore`).

## Verification commands (all foreground, exit codes observed)

| Command | Exit | Result |
|---|---|---|
| `pnpm test:native-smoke` | 1 → 1 → 0 | Two self-test failures found and fixed (missing `INSTALLED_EXE_NAME` export; NSIS `unins*.exe` not excluded); final run 87 pass / 0 fail. |
| `pnpm check` | 0 | Biome: 233 files, no fixes. |
| `pnpm test:audit` | 0 | 29 pass / 0 fail, including workflow guards. |
| `pnpm native:smoke:installed` (GREEN) | 0 | Full unsigned NSIS build + install + launch; all assertions passed. |
| `pnpm native:smoke:installed --skip-build` (RED, scratch worktree) | 1 | Installed app exited 101 with Rust panic; harness printed log tail. |
| `pnpm verify` | 0 | Full chain: versions, UI/tsc, 614 vitest, packs, audit, diff coverage, 87 native smoke, schema compat, rustfmt/clippy, `cargo test --workspace` (194 + 0 + 6 + 301 + 1 + doc tests all ok). |

GREEN evidence: `.conductor/evidence/native-smoke-installed-2026-12-09T03-02-43-997Z/`
RED-preserved evidence: `.conductor/evidence/native-smoke-installed-red-result.json` and
`.conductor/evidence/native-smoke-installed-red-app.log` (copied out of the scratch worktree before removal).

## GREEN proof (current code, exit 0)

- Unsigned installer: `src-tauri/target/release/bundle/nsis/Rafiq_1.7.1_x64-setup.exe` (9.35 MiB).
- Install prefix (outside the workspace):
  `C:\Users\Ansyar\AppData\Local\Temp\rafiq-installed-smoke-2026-12-09T03-02-43-997Z\install`.
- Installed exe launched:
  `...\install\rafiq.exe` (note: actual NSIS filename is lower-case `rafiq.exe`; discovery is case-insensitive and excludes `uninstall.exe`).
- Isolated app data:
  `C:\Users\Ansyar\AppData\Local\Temp\rafiq-installed-smoke-data-2026-12-09T03-02-43-997Z-h6nXn0`.
- CDP port `61288` (Edg/158.0.4370.61), `http://tauri.localhost/`.
- Assertions: Today `Rafiq v1.7.1` with six prayer rows in `Australia/Melbourne`;
  `db_status.version = 4`; seed v2 schema 2 with baseline
  `2026-07-01/fajr`; Quran bookmark `(surah 2, ayah 255)` added over real Tauri
  IPC and read back; zero console/page errors. `result.ok = true`, `failure = null`.
- Duration 330,267 ms; install prefix deleted. The isolated data dir delete
  hit a transient Windows `EPERM` after all 10 retries (`dataDirDeleted: false`);
  the same harness deleted it successfully in the RED run. Cleanup is best-effort
  and non-fatal, matching the existing `native-smoke.mjs` behaviour — no gate
  assertion depends on it.

## RED proof (PR #41 defect class, exit 1)

Scratch worktree `C:\Users\Ansyar\AppData\Local\Temp\rafiq-red-20261209` at HEAD
`02bf4ea`. Uncommitted changes only: reverted the Quran cfg-gate in
`crates/rafiq-core/src/quran/mod.rs` (unconditional `load_bundled_surahs()`
fallback), removed the seeding line in `crates/rafiq-core/src/packs/manager.rs`,
and reverted the `resolve_bundled_packs_dir` gate in `src-tauri/src/lib.rs`.
The scratch build (installer containing the baseline packs) passed; to simulate
the 1.7.0 installed machine — where the compile-time `CARGO_MANIFEST_DIR` path
is absent — the scratch workspace's `src-tauri/assets/packs/quran.rafiqpack`
was hidden (renamed) before re-running with `--skip-build`.

- Install prefix (outside the workspace):
  `C:\Users\Ansyar\AppData\Local\Temp\rafiq-installed-smoke-2026-12-09T03-18-00-117Z\install`.
- Installed exe: `...\install\rafiq.exe`; CDP port `57730`; v2 seed asserted.
- Failure: `installed app exited during startup (code 101, signal none) (Rust panic signature: exit 101)`
  — thrown from `raceStartup` before CDP/page assertions.
- Panic tail printed from the installed app's `app.log`:
  ```
  thread 'main' (19872) panicked at crates\rafiq-core\src\quran\mod.rs:41:10:
  committed quran.rafiqpack baseline must be readable: Os { code: 2, kind: NotFound, message: "The system cannot find the file specified." }
  note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
  ```
- `result.ok = false`, `failure` as above, `build = "reused"`,
  `installPrefixDeleted = true`, `dataDirDeleted = true`. Command exit 1.
- Scratch worktree deregistered with `git worktree remove --force` and the
  leftover directory removed. Main worktree `git status --short` is clean;
  `git diff --stat -- crates/ src-tauri/src/` and the cached equivalent are
  empty. No broken code was committed.

## Platform scope rationale (macOS/Linux deferral)

The installed-package gate is Windows-only by design: NSIS silent install and
WebView2's `--remote-debugging-port` CDP endpoint are Windows-specific, and the
defect class being locked out is a Windows-installed-layout path (compile-time
workspace path absent). macOS has no Tauri WebDriver and WKWebView exposes no
CDP, so its existing `native-smoke-macos` job remains a packaged launch proof;
Linux uses WebDriver/Xvfb (`native-smoke-linux`) with no CDP/NSIS equivalent.
Both existing jobs are unchanged, so NFR-3 gates remain intact.

## Deviations / notes

- No files outside `scripts/`, the `package.json` script entries,
  `.github/workflows/ci.yml`, and this evidence file were changed. The two
  evidence artifacts copied under `.conductor/evidence/` are ignored artifacts,
  not tracked source changes.
- The RED scratch run additionally hid one workspace pack file (uncommitted,
  discarded with the worktree) because the scratch worktree still contains the
  compile-time path that a real installed machine lacks; without this, the
  reverted code resolves the pack and does not panic. This is explicitly a
  reproduction of the 1.7.0 installed-layout condition, not a weakening of the
  harness: the failure still comes from the installed exe and the production
  Quran fallback.
