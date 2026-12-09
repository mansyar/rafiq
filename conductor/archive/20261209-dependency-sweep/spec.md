# Dependency and toolchain sweep (RM-16)

## Overview

Promotes roadmap item **RM-16** ("Run a recurring dependency and toolchain
review cadence"). The sweep is no longer hypothetical — three Dependabot
PRs are open and one is red:

- **PR #44** — `deps: bump the npm-minor-patch group` (12 updates across 1
  directory): all four native-smoke jobs **FAIL** (Windows build-tree,
  Windows installed-layout, macOS, Linux).
- **PR #33** — `tauri-plugin-dialog` 2.8.4 → 2.9.0 (cargo-minor-patch).
- **PR #32** — `actions/cache` 4 → 6 (github_actions).

`pnpm outdated` additionally shows patch drift (biome, fontsource packages,
Playwright, TanStack Query, vite plugin). Untriaged, these pile up until
nobody knows which bump breaks what. This track triages every open update,
lands the safe ones, diagnoses the smoke failures in PR #44, and documents
the recurring cadence so the next sweep is routine.

## Requirements

### Functional Requirements

- **FR-1 (PR #44 diagnosis):** Identify which of the 12 updates breaks the
  native-smoke jobs (bisect by applying updates singly/grouped locally or
  via CI). Disposition each update: land it, fix the harness/runtime
  breakage in this track, or pin/exclude it with a recorded rationale in
  the lockfile/config. No update lands on red smoke.
- **FR-2 (PR #32/#33 triage):** Verify `actions/cache` v6 (CI cache
  behavior across workflows) and `tauri-plugin-dialog` 2.9.0 (build + dialog
  flows green). Merge, supersede on the track branch, or close with
  rationale — each PR ends in a recorded disposition.
- **FR-3 (outdated sweep):** Apply remaining safe `pnpm outdated` patch
  updates (and in-scope cargo updates) on the track branch; `pnpm install`
  lockfile committed; full gates green including all native-smoke jobs
  (build-tree + installed-layout) and `pnpm audit:ci`.
- **FR-4 (cadence):** Document the recurring cadence in
  `conductor/tech-stack.md` (dated note): sweep trigger (e.g. monthly or
  when Dependabot PRs exceed N / go red), triage steps from this track,
  and the rule that red dependency PRs get bisected within one sweep
  cycle. Adjust `.github/dependabot.yml` grouping only if the diagnosis
  shows grouping caused the pile-up.

### Non-Functional Requirements

- **NFR-1:** No feature or behavior changes; dependency updates and
  harness fixes only. No version bump (next release decides versioning).
- **NFR-2:** No update lands with red CI; any excluded update gets a
  written rationale (security advisories via `pnpm audit:ci` excepted —
  those are fixed immediately regardless).
- **NFR-3:** Smoke-harness fixes must preserve existing harness CLIs and
  assertions (additive/minimal changes only).

### Acceptance Criteria

- **AC-1:** PR #44's smoke-breaking update(s) identified by name in
  evidence; each of the 12 updates has a recorded disposition.
- **AC-2:** PRs #32 and #33 each merged, superseded, or closed with
  rationale recorded.
- **AC-3:** Track PR green across the full gate (incl. all native-smoke
  jobs + installed-layout job + `pnpm audit:ci`); `pnpm outdated` shows
  no remaining patch drift outside recorded exclusions.
- **AC-4:** Cadence documented in `conductor/tech-stack.md` (dated note);
  RM-16 row retired at completion.

## Out of Scope

- Major-version migrations beyond what's already queued in Dependabot PRs.
- Releasing 1.7.2 (separate decision/track when wanted).
- The drafted v1.7.0 release disposition.

## Dependencies

- None. Base `main` @ `c34abdd`. Promotes RM-16.
