# Review: Fix installed-app startup panic and ship 1.7.1

- Date: 2026-12-09
- Reviewer: conductor-reviewer subagent (read-only), diff `e5d6595a..HEAD`
- Verdict: **PASS WITH FINDINGS** — no Critical/High; code fixes correct, regression locks real.

## Findings and disposition

- **F1 (Medium, CHANGELOG.md:17)** — claimed 1.7.0 "was never published"; it was
  published 2026-12-09 and drafted the same day. **Fixed** in this commit:
  reworded to published-then-withdrawn, tag retained as history.
- **F2 (Medium, city/mod.rs fallback)** — `load_bundled_cities` keeps the same
  ungated `CARGO_MANIFEST_DIR` + `.expect()` lazy-fallback class (and a
  non-panicking `.ok()` probe in `hijri_events`). Not blocking 1.7.1: spec
  declares it report-only and current startup seeds all stores before any
  reader/IPC exists. **Disposition:** follow-up track required before the next
  release touching cities/daily-hijri (mirror the Quran cfg-gate + architecture
  tests). Flagged in the PR body and the control-tower report; not fixed here.
- **F3 (Low, quran/mod.rs test comment)** — `store_loads_from_pack_outside_workspace_layout`
  reloads the store itself, so it proves the payload load path, not the
  empty-store defect. **Fixed:** doc comment corrected to credit the real locks
  (architecture test + `pack_startup_seeding.rs`).
- **F4 (Low, architecture guard brittleness)** — `ends_with(gate)` on the whole
  prefix could spuriously fail on harmless edits. **Fixed:** bounded 80-char
  window search before the loader definition.

## Requirements coverage (reviewer)

FR-1, FR-2, FR-3, NFR-1..4, AC-1..AC-3 covered; FR-4/AC-4 covered after F1 fix;
AC-5 partial (CI green is post-merge); AC-6 partial (local packaged smoke green,
published-installer smoke post-merge).
