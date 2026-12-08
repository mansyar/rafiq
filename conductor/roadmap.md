# Conductor Roadmap

<!-- next-rm-id: 22 -->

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

## Next

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-20 | Add frontend `PackId` member and `names.daily_hijri` i18n label for the new pack status | bug | medium | 20261209-daily-hijri-packs | 20261209-daily-hijri-frontend-label | implement:20261209-daily-hijri-packs |

## Later

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-16 | Run a recurring dependency and toolchain review cadence | chore | low | - | - | user |
| RM-21 | Enforce `min_app_version` in `verify_contents` for quran/cities packs (daily-hijri arm enforced in 20261209-daily-hijri-packs R1) | chore | low | - | — | implement:20261209-daily-hijri-packs |

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-17 | Add Windows Authenticode and macOS notarization | Declined 2026-12-02; updater signatures only, document SmartScreen and Gatekeeper warnings |