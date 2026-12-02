# Conductor Roadmap

<!-- next-rm-id: 18 -->

> Planned and future work. The roadmap stores **intent** — ordering, priority,
> and dependencies — not live state. `conductor-status` joins every entry whose
> `track` column is filled to that track's real metadata and registry state, so
> this file never has to be kept in sync by hand. Reorder rows within a bucket
> to set sequence. The roadmap is forward-looking: when a track completes, the
> completion commit removes its row — there is no Done bucket. Abandoned tracks
> move to `Dropped` with an `abandoned after <track-id>` reason. Use
> `conductor-roadmap` to add, refine, promote, or drop items; do not hand-edit
> the `id` or `track` columns.

## Now

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-4 | Ship 1.4.0 as a security and maintenance release | chore | high | — | 20261202-release-140 | user |
| RM-5 | Triage the Dependabot upgrade queue and pin the next dependency baseline | chore | high | RM-4 | — | user |
| RM-6 | Add Quran bookmarks, ayah and surah notes, reading progress, and Continue | feature | high | RM-4 | — | user |
| RM-7 | Add prayer preferences: per-prayer toggles, adhan sound and volume, timezone override, high-latitude rule | feature | high | RM-6 | — | user |
| RM-8 | Ship 1.5.0 with Quran bookmarks and prayer preferences | chore | high | RM-6, RM-7 | — | user |

## Next

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-9 | Add local JSON backup and restore with checksums, atomic import, pre-migration snapshots, and integrity checks | feature | high | RM-6, RM-7 | — | user |
| RM-13 | Ship 1.6.0 with backup, accessibility, palette, and cross-platform verification | chore | high | RM-9, RM-10, RM-11, RM-12 | — | user |
| RM-10 | Run an accessibility pass across onboarding, reading, logging, and Arabic text semantics | chore | medium | RM-6, RM-7 | — | user |
| RM-11 | Add a command palette and keyboard-shortcut sheet | feature | medium | RM-6, RM-7 | — | user |
| RM-12 | Add macOS and Linux packaged smoke coverage, keeping tray checks manual | chore | medium | RM-4 | — | user |

## Later

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-14 | Move Quran and city data into content packs with signed manifests and rollback | refactor | low | RM-9, RM-13 | — | user |
| RM-15 | Close residual location-cache, log-range, and tray-label freshness gaps | bug | low | RM-7 | — | user |
| RM-16 | Run a recurring dependency and toolchain review cadence | chore | low | RM-5 | — | user |

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-17 | Add Windows Authenticode and macOS notarization | Declined 2026-12-02; updater signatures only, document SmartScreen and Gatekeeper warnings |
