# Review: Release 1.3.0 - Trust

- **Track:** `20261202-release-130`
- **Type:** chore
- **Branch:** `chore/20261202-release-130`
- **Range:** `fe60988..7a8371d`
- **Date:** 2026-12-02
- **Verdict:** PASS

## Summary

The 1.3.0 release preparation is sound. All six version values are `1.3.0`;
only the `rafiq` and `rafiq-core` lockfile entries changed; the dated changelog
matches shipped behavior; release tooling is tracked and reproducible; the
unsigned packaging path and 1.2.0 database compatibility are proven.

Phases 1, 2, R1, and R2 are verified. Phases 3-4 (merge, tag, three-OS publish,
published-installer smoke, and post-merge verification) are post-merge by the
approved plan and its recorded runbook. Completion is permitted for the
pre-merge preparation scope; the tag is intentionally not created before merge.

## Verification

| Check | Result |
| --- | --- |
| `pnpm check:versions` | six values `1.3.0`, `ok: true` |
| `pnpm verify` | exit 0 - 153 Biome files (one pre-existing warning), tsc clean, **293 Vitest**, rustfmt/Clippy clean, **300 Rust** |
| `pnpm build` | exit 0 |
| `pnpm e2e` | exit 0 - **46 Playwright** |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | exit 0 - MSI 10,010,624 B, NSIS 7,533,884 B, no updater artifacts |
| Packaged WebView2 smoke | `Rafiq v1.3.0`, five prayer rows, Settings credits, Quran, 0 console/page errors |
| 1.2.0 database compatibility | `db.rs` byte-identical to `v1.2.0`; schema 3; existing rows read |
| `git diff --check` | exit 0 |

## Requirements

- FR-1..FR-5, FR-10, FR-11 (runbook): covered.
- FR-6..FR-9: covered by the published v1.3.0 release, green three-OS workflow, signed assets, and installer smoke.
- NFR-1..NFR-6: covered; NFR-4 reconciled by the changelog clause.
- AC-1, AC-2, AC-4, AC-8, AC-9: covered.
- AC-3, AC-5..AC-7: covered by the published release and asset evidence.

## Findings

### Round 1

F1 (Medium): release tooling lived in gitignored `.conductor/`. Fixed with
tracked `scripts/version-check.mjs`, `scripts/tauri-unsigned.json`,
`pnpm check:versions`, and a CI step.

F2 Low (task count), F3 Low (AC-2 evidence), F4 Low (changelog classification):
fixed in R1.

### Round 2

F5 Low: recorded packaging command had not run. Re-ran the tracked overlay.
F6 Low: release script outside Biome. Added explicit include.
F7 Low: PR requirement mapping. Rewritten.
F8 Low: editorial changelog bullet. Removed.

All four closed.

### Round 3

F9 Low: integrated evidence stale. Rewritten to name R1/R2 commits, the
`pnpm verify` re-runs, and the packaging re-run.
F10 Low: R2.T1 unchecked. Checked.
F11 Low: historical edition note. Added one clause to the existing attribution
bullet; `ATTRIBUTION.md` remains canonical.
F12 Low: review round count and timestamp. Updated to 3 and current.

All four closed in the review/documentation sync. Counts: 0 Critical,
0 High, 0 Medium, 0 Low open.

## Overrides

None.

## Plan compliance

6/6 phases and 23/23 top-level tasks verified, including post-merge tag,
three-OS publish, asset verification, and the published installer smoke. No
out-of-scope source, schema, command, calculation, or signing change.

## Out of scope

Authenticode/notarization, 1.4.0 work, and behavior changes.

## Debt

None. The gitignored `.conductor/evidence/*` logs are supplementary; the
durable record is `verification/`.

## Doc sync

Updated: `CHANGELOG.md`, PR body, plan, metadata, and integrated evidence.

## History

1. Round 1: PASS WITH FINDINGS (4).
2. Round 2: PASS WITH FINDINGS (4 new).
3. Round 3: PASS WITH FINDINGS (4 documentation nits); fixed in the
   post-review doc sync. Final verdict PASS.
