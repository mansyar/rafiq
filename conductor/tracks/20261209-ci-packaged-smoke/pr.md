# PR story — 20261209-ci-packaged-smoke

Title: `feat(smoke): gate installed NSIS startup on Windows PRs`
Base: `main` · Head: `chore/20261209-ci-packaged-smoke` @ `3c6fc02`
(verified feature commit `6b7316c`; review fixes `cc8ee8f`; docs `635e146`, `3c6fc02`)

## Why

Rafiq 1.7.0 shipped a startup panic that no gate caught: the packaged app
read a compile-time `CARGO_MANIFEST_DIR` path that exists only inside the
build tree. The existing `native-smoke` launches the exe from the build tree,
where that path still resolves — so it structurally cannot catch this class.
PR #41 fixed the code; this track adds the gate that proves the fix class.

## What

- `scripts/native-smoke-installed.mjs` (`pnpm native:smoke:installed`):
  builds the **unsigned** NSIS bundle (`scripts/tauri-unsigned.json`),
  silent-installs to a prefix **asserted outside the workspace**, launches
  only the installed exe with an isolated app-data dir (v2 seed), fail-fast on
  early exit/panic, and asserts Today UI, `db_status` v4, and a Quran
  bookmark round trip over real Tauri IPC. Failures print a bounded app-log
  tail (`Rust panic signature: exit 101` called out) and write `result.json`.
- Required `native-smoke-installed` job in `.github/workflows/ci.yml`
  (windows-latest, mirrors native-smoke, evidence uploaded `if: always()`).
- Additive exports in `scripts/native-smoke.mjs`; harness unit tests under
  `pnpm test:native-smoke`. No `crates/` or `src-tauri/src/` changes.

## Red/green proof (local)

- GREEN on current code: installed prefix under `%TEMP%`, exit 0,
  `Rafiq v1.7.1`, schema v4, bookmark round trip — see `verification/phase-1.md`.
- RED with the PR #41 cfg-gate temporarily reverted in a scratch worktree
  (uncommitted, nothing broken committed): installed app exits 101,
  `committed quran.rafiqpack baseline must be readable: NotFound`.

## Verification

- `pnpm verify` exit 0 at `6b7316c` (614 vitest, 87 native-smoke, full Rust);
  after review fixes `pnpm test:native-smoke` exit 0 (89 pass).
- Review: PASS WITH FINDINGS — F1/F2 Mediums and F3/F4/F6 Lows fixed in
  `cc8ee8f`; F5/F7 deferred (see `review.md`).
- macOS/Linux remain on existing build-tree smokes (deferral rationale in
  `verification/phase-1.md`).

## Follow-ups after merge

- Add `Windows native smoke (installed package)` as a required status check
  in branch protection (GitHub settings, outside this diff).
