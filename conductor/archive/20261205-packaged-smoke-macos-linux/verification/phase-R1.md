# Phase R1 verification — review fixes

Round: 1
Base: `8b1a53b` (state commit `conductor(review): Add review fixes phase for track '20261205-packaged-smoke-macos-linux'`)
Scope: the five findings of review round 1 (`review.md`) plus the two evidence-prose defects.

## Findings and fixes

| ID | Severity | File | Fix |
| --- | --- | --- | --- |
| F1 | High | `scripts/native-smoke-linux.mjs` | The entry no longer launches the app itself. `launchApp` is gone; `launchDriver` starts only `tauri-driver`, and WebDriver owns the application lifecycle through `tauri:options.application`, so the first session and the restart session each launch the binary exactly once. The restart is a plain `createSession(BINARY_PATH)` after `deleteSession()`. |
| F2 | High | `scripts/native-smoke-macos.mjs` | A clean shutdown is `code === 0` **or** (`code === null` and the exit signal is `SIGTERM`); the app installs no `SIGTERM` handler, so Node reports a signal rather than a code. `validateMacosResult` applies the same rule and still rejects escalation to `SIGKILL`. Both branches have self-tests. |
| F3 | Medium | `scripts/native-smoke-macos.mjs` | `pollSchemaVersion` catches `readVersion` failures and retries until the deadline instead of failing on the first `SQLITE_BUSY`; if the deadline passes with a pending read error it throws `schema poll failed: <last error>`. |
| F4 | Medium | `.github/workflows/ci.yml` | Both new jobs upload `.conductor/evidence/native-smoke-*` with `if: always()` and `if-no-files-found: ignore`, so the passing run keeps the proof for AC-2 and AC-3. |
| F5 | Medium | `scripts/native-smoke-linux.mjs`, `.github/workflows/ci.yml` | The per-child `xvfb-run` wrapper is replaced by `requireDisplay(env)`: the entry refuses to run without `DISPLAY` or `WAYLAND_DISPLAY` and names the fix (`run this entry under \`xvfb-run -a\``). The CI step wraps the whole run once (`xvfb-run -a pnpm native:smoke:linux`), so teardown signals the real process tree. |
| P1 | prose | `verification/phase-4.md` | The claim that `native:smoke:linux` passes `--experimental-sqlite` is marked superseded: the Linux entry imports `node:sqlite` dynamically after the host gate and needs no flag (the dispatcher already called it without one). |
| P2 | prose | `verification/integrated.md` | The NFR table was relabelled to the spec's actual numbering, `NFR-5` (no secrets or signing) added, `NFR-1`/`NFR-2` corrected to job runtimes and CI-only `tauri-driver`, and the artifact upload wording changed to `if: always()`. Self-test count corrected to 74. |

## Commands

| Command | Result |
| --- | --- |
| `pnpm test:native-smoke` | exit 0 — `tests 74 / pass 74 / fail 0` |
| `node scripts/native-smoke-linux.mjs` | exit 0 — `native-smoke: skipped (Linux only)`, no artifact directory |
| `node scripts/native-smoke-macos.mjs` | exit 0 — `native-smoke: skipped (macOS only)` |
| `pnpm verify` | exit 0 — versions, Biome/tsc, 552 Vitest tests, audit, diff-coverage, `test:native-smoke`, schema-compat, fmt/clippy, `cargo test --workspace` (169 + 6 + 260) |
| `rg "xvfbLaunch|launchApp" scripts e2e .github` | only the Windows and macOS entries keep their own `launchApp`; no `xvfbLaunch` anywhere |

## Self-tests added or changed

- `scripts/native/linux.test.mjs`: `xvfbLaunch` cases removed; `requireDisplay accepts X11 or Wayland and explains the xvfb-run fix otherwise (F5)` added (X11, Wayland, neither).
- `scripts/native/macos.test.mjs`: `schema poll survives a transient lock and still refuses a newer schema (F3)`; the validator cases now cover non-zero code, clean `SIGTERM`, and escalated `SIGKILL`.

## Limitations

- The macOS and Linux flows still cannot execute on this Windows host: only their skip paths and the shared self-tests run here. The packaged proof for AC-1/AC-2/AC-3/AC-6 is the CI evidence recorded at the pr-open gate.
- A local `node scripts/native-smoke-dispatch.mjs --platform linux` was run by mistake while checking the dispatcher; it forwards unknown flags to the host entry, so it started a real Windows build, which was killed (exit 1). Nothing was committed from it and no artifact was kept.

## Spec amendments recorded

See `spec.md`, `## Amendments` (A1–A3): FR-3's startup-log clause, FR-3/AC-2's exit-code clause and FR-7's failure-only upload are satisfied by the behaviours above. They are flagged for the user's confirmation when the merge is approved.
