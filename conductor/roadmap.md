# Conductor Roadmap

<!-- next-rm-id: 27 -->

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
| RM-23 | Split Vitest environments: node env for pure `src/lib` suites, jsdom only for DOM suites | chore | high | — | 20261216-test-suite-speed-determinism | user |
| RM-24 | Replace fixed e2e sleeps with deterministic waits; make `waitForPrayerPrompt` fail loudly | bug | high | — | 20261216-test-suite-speed-determinism | user |
| RM-25 | Tighten `waitFor` polling in settings/adhan/command-palette unit tests | chore | medium | — | 20261216-test-suite-speed-determinism | user |
## Later

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-26 | Audit unit/e2e assertion overlap per page and remove duplicates | chore | low | — | 20261216-test-suite-speed-determinism | user |

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-17 | Add Windows Authenticode and macOS notarization | Declined 2026-12-02; updater signatures only, document SmartScreen and Gatekeeper warnings |