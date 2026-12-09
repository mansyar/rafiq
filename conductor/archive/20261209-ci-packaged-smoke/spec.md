# Add installed-layout packaged smoke to the PR gate

## Overview

The v1.7.0 release shipped a binary that panicked on startup in the
installed app (workspace-only `CARGO_MANIFEST_DIR` fallback in the Quran
loader; fixed in 1.7.1, PR #41). It passed all 11 CI checks because every
gate — including the per-OS `native:smoke` jobs — builds and launches the
packaged exe **from the build tree inside the workspace**, where the
compile-time workspace path still resolves. Only the release-day
published-installer smoke (installed layout, outside the workspace) caught
the defect.

This track closes that process gap: a PR-gate job that installs the built
package outside the workspace and launches the installed app, so
installed-layout defects fail pre-merge instead of on release day.

## Requirements

### Functional Requirements

- **FR-1 (installed-layout harness):** Add a smoke harness (reusing the
  `scripts/native-smoke*.mjs` CDP driving where practical) that: builds the
  unsigned package (`scripts/tauri-unsigned.json` path), silent-installs it
  to a prefix **outside** the repository/worktree, launches the installed
  executable with an isolated app-data directory, and asserts the process
  stays alive with a responsive window (no panic/exit 101) and Quran
  content reachable (e.g. reader opens / bookmark persists, matching the
  existing native-smoke assertions).
- **FR-2 (PR gate wiring):** Wire the harness into the PR gate as a
  required CI job on Windows (where the NSIS installer path exists).
  Assess macOS/Linux equivalents (`.app` bundle / AppImage launched from
  outside the workspace) and include them if the harness generalizes
  cheaply; otherwise record why they are deferred in the evidence.
- **FR-3 (red/green proof):** Demonstrate the gate catches the defect
  class: the harness must fail against the pre-fix fallback behavior
  (verified locally via a temporary, uncommitted revert of the Quran
  cfg-gate in a scratch worktree) and pass on current `main`. Evidence
  records both runs; no broken code is merged.
- **FR-4 (failure diagnostics):** On failure the job uploads useful
  artifacts (app stderr/stdout logs, install path listing) and prints the
  tail in the job log so the panic signature is visible without a local
  repro.

### Non-Functional Requirements

- **NFR-1:** Added CI time budget: ≤ ~8 minutes on the Windows runner
  (build is the dominant cost; reuse caches like sibling jobs).
- **NFR-2:** No secrets, no code-signing, no network beyond existing CI
  dependency fetches. Unsigned artifacts only, matching release practice.
- **NFR-3:** Existing gates unchanged: `native:smoke` (build-tree),
  Playwright e2e, a11y, and the release-day published-installer smoke all
  keep working; local behavior of `scripts/native-smoke*.mjs` is preserved
  (additive harness, no breaking CLI changes).
- **NFR-4:** Real user data never touched (isolated app-data dirs only, as
  in existing harnesses).

### Acceptance Criteria

- **AC-1:** A required PR-gate job runs the installed-layout smoke on
  Windows and is green on current `main`.
- **AC-2:** Red/green proof recorded: harness fails (panic detected) on
  the temporarily reverted pre-fix fallback and passes on fixed code,
  both from an install prefix outside the workspace.
- **AC-3:** On induced failure, logs/artifacts sufficient to identify the
  startup panic are uploaded and visible in the job log.
- **AC-4:** `pnpm verify` (incl. `test:native-smoke` unit tests for any
  refactored harness code) passes; existing smoke scripts' CLIs unchanged.

## Out of Scope

- Changing the cfg-gating itself (done in PR #41 / harden-pack-fallbacks).
- macOS notarization or signing (RM-17 dropped).
- Release-workflow changes; the published-installer release smoke stays
  as the final safety net.

## Dependencies

- None. Independent of the running `20261209-harden-pack-fallbacks` track
  (disjoint files: this track touches `scripts/` + `.github/workflows/`;
  that one touches `crates/rafiq-core` loaders). Base `main` @ `9ab29e0`.
