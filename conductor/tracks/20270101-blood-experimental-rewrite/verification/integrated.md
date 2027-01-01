# Integrated Verification — 20270101-blood-experimental-rewrite

- **Date:** 2027-01-01
- **Branch:** `refactor/20270101-blood-experimental-rewrite`
- **Base:** `main` @ `12005e0d1ce08e082eafdc1a5100fe13ebe1d137`
- **Final phase checkpoint:** `3dc26a7` (Phase 11 code/evidence; state commit `8563b3b` after it)
- **Result:** pass

## Freshness check

Command: `git diff --name-only 3dc26a7..HEAD -- . ':!conductor'`

- Exit: 0
- Output: empty — no non-conductor file changed after the Phase 11 primary verification. Only conductor state files (`plan.md`, `metadata.json`) changed in `8563b3b`.

Per the integrated-verification rule, layers freshly proven by primary verification at checkpoint `3dc26a7` are reused and cited; no non-conductor changes require a rerun.

## Verification layers

| Layer | Command | Exit | Result | Evidence |
| --- | --- | --- | --- | --- |
| static (Blood) | `cd blood && blood check` | 0 | `ok: check` | `verification/phase-11.md` (Primary verification), checkpoint `3dc26a7` |
| static (Blood lint) | `cd blood && blood lint` (raw solver) | 0 | exit 0; advice-only; no warning/error lines | `verification/phase-11.md` |
| unit (Blood) | `cd blood && blood test` | 0 | 314 passed, 0 failed (`listed=0 picked=314 executed=139 cached=175`) | `verification/phase-11.md` |
| build/native (Blood) | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | built 9,470,976-byte exe; launch opened `Rafiq` window (hwnd 11471002); `CloseMainWindow` exited cleanly | `verification/phase-11.md` |
| existing-app gate (static/unit/coverage/audit/native) | `pnpm verify` (repo root) | 0 | `[verify] summary: 10/10 steps passed in 18.53s`; working tree clean after | `verification/phase-11.md` |
| dependency audit | `blood pkg why` / manifest + lock review | 0 | every dep is first-party `anomalyco/blood` @ `v0.0.26` (rev `5e39bf1df33b`); FFI confined to Win32 system libs under `blood/platform/win/**` | `verification/phase-11.md` §Dependency audit; `blood/PARITY.md` |
| scope check | `git status --porcelain` / `git diff --stat` | 0 | clean tree; all track changes confined to `blood/**` and `conductor/**`; existing Tauri app untouched | `verification/phase-11.md` §Scope diff |

## Summary

All 11 phases are verified (checkpoints `02c34a5`, `9457747`, `5754b4e`, `bbf84b7`, `5a3f987`, `4a6e6f9`, `5b46bad`, `60943f5`, `e516865`, `8540a8a`, `3dc26a7`). The experimental Blood rewrite builds and runs as a native Windows executable with 314 passing Blood tests, zero third-party dependencies, and the existing Tauri app's `pnpm verify` green 10/10. Documented live-layer gaps and interactive-only manual smoke items are recorded in `blood/PARITY.md` (G1–G14) and `verification/phase-11.md`; none block the headless-verified slice.

Integrated verification passes.
