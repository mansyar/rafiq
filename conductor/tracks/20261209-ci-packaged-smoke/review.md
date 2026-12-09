# Review — 20261209-ci-packaged-smoke

Reviewer: `conductor-reviewer` subagent (read-only) · 2026-12-09
Diff reviewed: `9ab29e0..635e146` · Verdict: **approve-with-nits** (PASS WITH FINDINGS)
No critical or major findings. AC-1 / NFR-1 marked partial pending PR CI
evidence (job green + duration); all other FR/NFR/AC covered.

## Findings and dispositions

| ID | Sev | Finding | Disposition |
|---|---|---|---|
| F1 | Medium | `runBundleBuild` used `spawnSync('pnpm', …)` without a shell — fails on hosts where pnpm is a `.cmd` shim (repo pattern: `shell: true`) | **Fixed** in `cc8ee8f` (command-string + `shell: true`, mirroring `native-smoke.mjs`) |
| F2 | Medium | `--artifacts` parsed but ignored; `--keep-data` did not preserve the isolated data dir (cleanup nested in `if (child)`) | **Fixed** in `cc8ee8f` (`baseDir: options.artifacts`; data-dir cleanup moved out of the child block, `keepData` preserved + logged) |
| F3 | Low | Unused `attachErrorCollectors` import | **Fixed** in `cc8ee8f` |
| F4 | Low | `findInstaller` alphabetical-first could pick a stale setup exe after a version bump | **Fixed** in `cc8ee8f` (newest by mtime) |
| F5 | Low | Streamed app log ends on `exit` not `close` (possible flush race; double-write in `finally`) | Deferred — roadmap follow-up; bounded impact (tail diagnostics only) |
| F6 | Low | Missing boundary tests (lowercase `rafiq.exe`, `uninstall.exe`, sibling/cross-drive guard) | **Fixed** in `cc8ee8f` (2 new tests; `pnpm test:native-smoke` 89 pass) |
| F7 | Info | Paths-with-spaces through NSIS `/D=` unproven end-to-end | Deferred — CI runs on `C:\`-style runner paths; revisit if a spaced workspace path appears |

## Post-PR follow-ups (outside this diff)

- Confirm `native-smoke-installed` job green on the PR and duration ≤ ~8 min (AC-1, NFR-1).
- Add `Windows native smoke (installed package)` as a required status check in branch protection.

## Verification re-runs

Orchestrator: `pnpm verify` exit 0 at `6b7316c`; after review fixes
`pnpm test:native-smoke` exit 0 (89 pass incl. 2 new boundary tests).
Reviewer independently re-ran `pnpm test:native-smoke` (pass), `pnpm check`
(pass), and confirmed `git diff 9ab29e0..HEAD -- crates src-tauri/src` empty.
