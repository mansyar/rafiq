# Phase 2 Verification — Runtime Application Version

| Field | Value |
| --- | --- |
| Track | `20261202-release-hygiene` — Harden release configuration and attribution |
| Phase | 2 — Runtime Application Version |
| Date | 2026-12-02 |
| Branch | `chore/20261202-release-hygiene` |
| Phase base | `21f7a5877e1bfbe96222516bdc7cd65c8ffebe7b` |
| Phase head | `13f2511f42158639a863b9d91409bed28b79e786` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Exact phase command passed end to end |
| static (UI) | `pnpm check:ui` (via gate) | 0 | Biome checked 145 files, 1 pre-existing warning (`e2e/recitation.spec.ts:285`, unused `page`), non-blocking; `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` (via gate) | 0 | 32 files, 284 tests passed (was 31/281; +1 file, +3 tests) |
| static (Rust) | `pnpm check:rust` (via gate) | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (Rust) | `cargo test --workspace` (via gate) | 0 | 300 tests passed, 0 failed: 121 app unit + 6 integration + 173 `rafiq-core`; 0 doc-tests |
| search | `rg -n "Rafiq v0\.1\.0" --glob '!conductor/archive/**' .` | 0 | No application-source match; only track plan/spec prose (see below) |

Full output: `.conductor/evidence/phase-2-verify.log` (gitignored).

## Rendered version strings

`src/components/layout.tsx` loads `getVersion()` from `@tauri-apps/api/app` once in an
effect and holds `string | null` state. The footer (`data-testid="app-version"`) renders:

| State | Footer text |
| --- | --- |
| `getVersion()` pending (initial render) | `Rafiq` |
| `getVersion()` resolved to `9.9.9` | `Rafiq v9.9.9` |
| `getVersion()` rejected | `Rafiq` (no `v0.1.0`, no invented version) |

Resolution after unmount is ignored via an `active` flag; rejection is caught and leaves
the version `null`, so no unhandled rejection and no fallback version is set.

## Tests

`src/components/layout.test.tsx` (new, 3 tests, jsdom):

| Test | Assertion |
| --- | --- |
| renders only Rafiq while getVersion is pending | `app-version` text matches `/^Rafiq$/` |
| renders the runtime version once resolved | waits for `Rafiq v9.9.9` (mock is not `1.2.0`) |
| renders only Rafiq when getVersion rejects | footer matches `/^Rafiq$/` and does not contain `v0.1.0` |

Mocks: `@tauri-apps/api/app` `getVersion` and `@/lib/tauri` `setWindowTitle`; i18n is
initialised with `initI18n()` as in other component tests; `Layout` renders inside a
`MemoryRouter` with a child index route for `Outlet`.

## Capability evidence

No capability change was needed; `src-tauri/capabilities/default.json` is unchanged.

`src-tauri/gen/schemas/desktop-schema.json` shows:

- `core:default` includes `core:app:default` (line 393).
- `core:app:default` includes `allow-version` (lines 396–399).

`default.json` grants `core:default`, so `app.version` (`getVersion`) is permitted without
adding a duplicate `core:app:allow-version` permission.

## Search result

```text
.\conductor\tracks\20261202-release-hygiene\plan.md:53
  - [ ] **P2.T4.1: Run `pnpm verify` and a repository search for `Rafiq v0.1.0`**
.\conductor\tracks\20261202-release-hygiene\spec.md:24
2. `src/components/layout.tsx` displays `Rafiq v0.1.0` while the application is
.\conductor\tracks\20261202-release-hygiene\spec.md:122
| AC-6 | Repository search finds no `Rafiq v0.1.0` ...
```

Only the track's own plan/spec prose mentions the old literal; no application source
does. `rg -n "0\.1\.0" src/components/layout.tsx` returns no match (exit 1).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | A layout test mocks `getVersion()` to a non-1.2.0 value and asserts the rendered text; a rejected version renders no stale `v0.1.0`. | Resolved test asserts `Rafiq v9.9.9`; rejection test asserts `/^Rafiq$/` and absence of `v0.1.0` | pass |
| AC-6 | Repository search finds no `Rafiq v0.1.0` and no hardcoded version literal in the layout. | Search above returns only plan/spec prose; layout has no `0.1.0` literal | pass |

## Functional Requirements Covered

| ID | Requirement | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 | Sidebar version comes from Tauri `getVersion()` and renders `Rafiq v<runtime version>`; no hardcoded semantic version in the layout. | `getVersion` import + effect; footer template `Rafiq v{version}`; `v0.1.0` removed | pass |
| NFR-3 | Rejected or slow `getVersion()` never shows a stale or invented version. | Pending and rejected tests render exactly `Rafiq`; rejection is caught, unmount guarded | pass |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P2.T1 — Load the runtime version without a hardcoded fallback | done | `13f2511` — `getVersion()` in `useEffect`, `string \| null` state, unmount guard |
| P2.T2 — Add layout tests for resolved and rejected versions | done | `cbfffe5` — new `src/components/layout.test.tsx`, 3 tests |
| P2.T3 — Verify the Tauri capability permits `app.version` | done | `core:default` → `core:app:default` → `allow-version` in generated desktop schema; no capability edit |
| P2.T4 — Run the configured phase gate and record evidence | done | `pnpm verify` exit 0; this report and `.conductor/evidence/phase-2-verify.log` |

## Files Changed

- `src/components/layout.tsx` — runtime version state + footer template (`data-testid="app-version"`)
- `src/components/layout.test.tsx` (new) — resolved, pending, and rejected version tests
- `conductor/tracks/20261202-release-hygiene/verification/phase-2.md` (this report)

`src-tauri/capabilities/default.json` was reviewed and intentionally not modified.

## Commits

| Commit | Message |
| --- | --- |
| `cbfffe5` | `test(layout): cover runtime version footer` |
| `13f2511` | `feat(layout): show runtime app version` |

## Deviations

- None affecting behavior or scope. Commit grouping follows test-first order: the test
  commit (`cbfffe5`) precedes the implementation commit (`13f2511`), so P2.T2 landed
  before P2.T1 in history; both are task-level conventional commits and neither was
  amended.
- No dependency, version, command signature, navigation, branding, title, or layout
  styling change.

## Notes

- `getVersion()` resolves to the packaged application version; the footer is plain
  text (`Rafiq v<version>`), so no styling or structure changed.
- Test totals after this phase: 284 Vitest tests in 32 files and 300 Rust tests.
- The pre-existing Biome warning at `e2e/recitation.spec.ts:285` is outside this phase's
  `Touches` and does not fail `pnpm check:ui`.

## Primary verification

Verified independently by the primary agent on 2026-12-02 after the phase commit
`d7f306d`.

- `git status --porcelain` was clean before this appended section.
- `git diff --name-only 21f7a58..d7f306d` returned exactly
  `src/components/layout.tsx`, `src/components/layout.test.tsx`, and this evidence file.
- `git diff --check 21f7a58..d7f306d` passed.
- The exact gate `pnpm verify` was rerun and exited **0** (log:
  `.conductor/evidence/phase-2-primary.log`).
- Results matched the phase report: Biome checked 145 files with only the pre-existing
  `e2e/recitation.spec.ts:285` warning, tsc clean, Vitest **32 files / 284 tests**,
  rustfmt and Clippy `-D warnings` clean, and Rust **300 passed** (121 app + 6 integration
  + 173 core, 0 failed).
- Code inspection confirmed `getVersion()` has a rejection handler, an unmount guard, and
  no fallback semantic version. The footer renders `Rafiq` while null and
  `Rafiq v{version}` after resolution. `layout.test.tsx` covers pending, resolved
  (`9.9.9`), and rejected states.
- Total increased from 281 to 284 Vitest tests, consistent with the three new tests.

**Result: accepted.**
