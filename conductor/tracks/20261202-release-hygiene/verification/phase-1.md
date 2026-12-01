# Phase 1 Verification — Strict production CSP and isolated development CSP

| Field | Value |
| --- | --- |
| Track | `20261202-release-hygiene` — Harden release configuration and attribution |
| Phase | 1 — Strict Production CSP and Isolated Development CSP |
| Date | 2026-12-02 |
| Branch | `chore/20261202-release-hygiene` |
| Phase base | `d20e38f9176e2053ec1c090572b46d2eef9bf16e` |
| Phase head | `90a0b229c4bd5248ccf7255c45dc60da1a4b1aa7` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Exact phase command passed end to end |
| static (UI) | `pnpm check:ui` (via gate) | 0 | Biome checked 144 files; one pre-existing warning in `e2e/recitation.spec.ts:285` (unused `page` parameter), non-blocking. `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` (via gate) | 0 | 31 files, 281 tests passed (was 30/276; +1 file, +5 tests) |
| static (Rust) | `pnpm check:rust` (via gate) | 0 | `cargo fmt --all --check` clean; workspace Clippy with `-D warnings` clean |
| unit (Rust) | `cargo test --workspace` (via gate) | 0 | 300 tests passed, 0 failed: 121 app unit + 6 integration + 173 `rafiq-core`; 0 doc-tests |

Full output: `.conductor/evidence/phase-1-verify.log` (gitignored).

## Configuration values

Production — `src-tauri/tauri.conf.json` → `app.security.csp`:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' asset: http://asset.localhost data:; media-src 'self' asset: http://asset.localhost; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost; object-src 'none'; base-uri 'self'
```

Development — `src-tauri/tauri.dev.json` → `app.security.csp` (overlay only; all other fields inherit from the base config):

```text
default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' asset: http://asset.localhost data:; media-src 'self' asset: http://asset.localhost; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost http://localhost:1420 ws://localhost:1420; object-src 'none'; base-uri 'self'
```

The development overlay differs from production in exactly two places: `script-src` gains
`'unsafe-eval'` for React refresh, and `connect-src` gains `http://localhost:1420` and
`ws://localhost:1420` for Vite HMR.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | A configuration test reads `tauri.conf.json` and asserts a non-null production CSP containing the required IPC and asset directives. | `src/lib/tauri-config.test.ts` — `production Tauri CSP (AC-1)`: `expect(production.app.security.csp).toBeTypeOf('string')`, plus `default-src 'self'`, `script-src 'self'`, `ipc:`, `http://ipc.localhost`, `asset:`, `http://asset.localhost` | pass |
| AC-2 | The production CSP contains no `unsafe-eval`, no localhost origin, and no remote `http`/`https`/`ws` origin. | Same file — `allows no eval, localhost, websocket, or remote origin (AC-2)`: no `unsafe-eval`, no `localhost:1420`, no `ws:`/`wss:`, and every `http(s)://`/`ws(s)://` token is one of the two Tauri sentinels | pass |
| AC-3 | The development CSP contains the localhost HTTP/WS origins needed by Vite, and the production CSP does not. | Same file — `development Tauri CSP (AC-3)`: development contains `http://localhost:1420` and `ws://localhost:1420`; production contains neither | pass |

## Functional Requirements Covered

| ID | Requirement | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | Base config defines a non-empty production CSP; no `"csp": null` ships. | `src-tauri/tauri.conf.json` `app.security.csp` is the string above; AC-1 test asserts it is a string | pass |
| FR-2 | Production permits only self, Tauri IPC, `asset:`, and required `data:` sources; no remote origin and no `script-src 'unsafe-eval'`. | Production string above; AC-1/AC-2 tests | pass |
| FR-3 | A development-only configuration adds exactly the Vite HMR origins/directives; production does not contain them. | `src-tauri/tauri.dev.json` overlays only `app.security.csp`; AC-3 test | pass |
| FR-10 | Any remaining release overlay may only repeat or strengthen the base policy, never be the sole production CSP. | `src-tauri/tauri.release.json` deleted; `.github/workflows/release.yml` no longer passes `--config src-tauri/tauri.release.json`; release builds use the tracked base config only | pass |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P1.T1 — Move the strict production CSP into the base Tauri configuration | done | `bac3d30` — `src-tauri/tauri.conf.json`: `"csp": null` replaced with the production policy; `script-src 'self'` with no `unsafe-eval` |
| P1.T2 — Add the development-only CSP configuration and command | done | `8a78bea` — new `src-tauri/tauri.dev.json`; `package.json` adds `"tauri:dev": "tauri dev --config src-tauri/tauri.dev.json"` |
| P1.T3 — Remove the release-only CSP overlay and update its consumers | done | `bac3d30` deletes `src-tauri/tauri.release.json`; `90a0b22` updates `.github/workflows/release.yml` (drops `--config`, fixes comments) and `playwright.config.ts` (native webServer → `pnpm tauri:dev -- --port 1420`, non-native still `pnpm dev`) |
| P1.T4 — Add deterministic configuration tests | done | `90a0b22` — `src/lib/tauri-config.test.ts`, 5 tests, configs read from disk relative to `import.meta.url` |
| P1.T5 — Run the configured phase gate and record evidence | done | `pnpm verify` exit 0; this report and `.conductor/evidence/phase-1-verify.log` |

## Files Changed

- `src-tauri/tauri.conf.json` (production CSP replaces `null`)
- `src-tauri/tauri.dev.json` (new; development CSP overlay only)
- `src-tauri/tauri.release.json` (deleted)
- `.github/workflows/release.yml` (no release-config merge; comments corrected)
- `package.json` (`tauri:dev` script only)
- `playwright.config.ts` (native `webServer` command and comment)
- `src/lib/tauri-config.test.ts` (new; production/development CSP assertions)
- `conductor/tracks/20261202-release-hygiene/verification/phase-1.md` (this report)

## Deviations

- Commit grouping differs from the task labels: the `src-tauri/tauri.release.json`
  deletion landed in the P1.T1 commit (`bac3d30`) because `git rm` had staged it before
  the base-CSP commit; and the P1.T3 files (`release.yml`, `playwright.config.ts`) landed
  in the P1.T4 commit (`90a0b22`) because the intermediate P1.T3 commit was rejected by
  the pre-commit `tsc` hook (it compiled the then-untracked test file). Amending is
  prohibited, so the commits were left as-is. File content and the final tree match the
  plan exactly; no behavior or policy differs.
- No other deviation. No dependency, version, command signature, schema, or application
  behavior changed; production CSP was not weakened to satisfy a test.

## Notes

- `src/lib/tauri-config.test.ts` begins with `/// <reference types="node" />` because the
  root `tsconfig.json` does not include Node types and `node:fs`/`node:url` otherwise fail
  `tsc --noEmit` (TS2591). The reference is file-local; `tsconfig.json` is outside this
  phase's `Touches` and was not edited.
- Paths in the test resolve via `import.meta.url` (`../../src-tauri/<name>`), so the tests
  do not depend on the process working directory and do not launch a webview or read the
  host environment.
- The gate ran once and passed. Test totals after this phase: 281 Vitest tests in 31 files
  and 300 Rust tests.
- The Biome warning at `e2e/recitation.spec.ts:285` (unused `page` parameter) is
  pre-existing, outside this phase's `Touches`, and does not fail `pnpm check:ui`. The
  log renders some box-drawing characters as mojibake due to the Windows console code
  page; the warning text itself is intact.
- The phase base config (`app.security.assetProtocol`, window settings, updater plugin)
  and all non-CSP fields in `tauri.dev.json` are inherited from `tauri.conf.json`; the
  development file contains only `$schema` and `app.security.csp`.

## Primary verification

- Verified code HEAD: `90a0b22` (`test(tauri): assert production and development CSP values`).
- Phase range `d20e38f..HEAD` contains exactly the four reported commits and the eight
  reported files; `git diff --check` and `git status` were clean before this section.
- `pnpm verify` was rerun independently from a clean tree and exited 0. Log:
  `.conductor/evidence/phase-1-primary.log`.
- Results: Biome 144 files with only the pre-existing `e2e/recitation.spec.ts:285`
  warning; `tsc --noEmit` clean; Vitest 31 files / 281 tests; workspace rustfmt and
  Clippy `-D warnings` clean; `cargo test --workspace` 300 passed (121 app + 6
  integration + 173 `rafiq-core`).
- PyYAML parsed `.github/workflows/release.yml`, `ci.yml`, and `e2e.yml` successfully.
- Production CSP is non-null and contains `ipc:`, `http://ipc.localhost`, `asset:`, and
  `http://asset.localhost`, with no `unsafe-eval`, no `localhost:1420`, and no `ws:`
  origin. The development overlay adds only `'unsafe-eval'` to `script-src` and the two
  Vite HMR origins to `connect-src`.
- `src-tauri/tauri.release.json` is deleted and the release workflow no longer passes
  `--config src-tauri/tauri.release.json`.
- Stale documentation references to the deleted overlay remain in
  `conductor/tech-stack.md` and `conductor/workflow.md`. They are outside Phase 1
  `Touches`; Phase 3 touches `tech-stack.md` and Phase 4 touches `workflow.md`, so they
  must be corrected in those phases. The release workflow and application code carry no
  stale reference.
