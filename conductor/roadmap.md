# Conductor Roadmap

<!-- next-rm-id: 20 -->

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
| RM-15 | Close residual location-cache, log-range, and tray-label freshness gaps | bug | medium | 20261203-prayer-preferences | 20261206-freshness-gaps | user |

## Next

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-19 | Reschedule reminders and refresh tray immediately after backup or snapshot restore | bug | medium | 20261206-freshness-gaps | — | conductor-new-track:20261206-freshness-gaps |

## Later

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-14 | Move Quran and city data into content packs with signed manifests and rollback | refactor | low | RM-13 | — | user |
| RM-16 | Run a recurring dependency and toolchain review cadence | chore | low | - | - | user |

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-17 | Add Windows Authenticode and macOS notarization | Declined 2026-12-02; updater signatures only, document SmartScreen and Gatekeeper warnings |