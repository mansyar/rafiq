## Summary

This track adds an experimental, self-contained rewrite of Rafiq in the Blood language under [`blood/`](blood/README.md), using only Blood 0.0.26's standard library and locked first-party `anomalyco/blood` packages (zero npm, Cargo, or third-party runtime dependencies). The existing Tauri 2 / Rust / React app is untouched and remains the production app.

The rewrite reproduces the app's screens and core behaviour — prayer times and reminders, Hijri calendar, daily content, Quran reader/search/bookmarks/notes/progress, recitation download/playback, prayer log/analytics, onboarding, settings, backup/restore, EN/ID catalogs, command palette and accessibility — over an isolated SQLite store, with Windows-first Win32 FFI platform glue and honest typed/macOS/Linux seams. It builds to a native Windows executable with 350 passing Blood tests, live native window/MP3/autostart smoke evidence, bundled adhan audio plus public-domain IANA TZif data, and documented platform/interactive limitations.

## Track

- **ID:** `20270101-blood-experimental-rewrite`
- **Type:** `refactor`
- **Spec:** [`conductor/archive/20270101-blood-experimental-rewrite/spec.md`](conductor/archive/20270101-blood-experimental-rewrite/spec.md)
- **Plan:** [`conductor/archive/20270101-blood-experimental-rewrite/plan.md`](conductor/archive/20270101-blood-experimental-rewrite/plan.md)
- **Review:** [`conductor/archive/20270101-blood-experimental-rewrite/review.md`](conductor/archive/20270101-blood-experimental-rewrite/review.md)
- **Research:** [`conductor/archive/20270101-blood-experimental-rewrite/research.md`](conductor/archive/20270101-blood-experimental-rewrite/research.md)
- **Integrated verification:** [`conductor/archive/20270101-blood-experimental-rewrite/verification/integrated.md`](conductor/archive/20270101-blood-experimental-rewrite/verification/integrated.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Bootstrap | Blood package, locked first-party deps, reused content/assets, fixtures | verified | `02c34a5` | 26 locked deps all `anomalyco/blood` v0.0.26; `.rafiqpack` deliberately not copied; trailing LF on `quran.json` |
| 2: Domain core | Pure-Blood prayer, location/timezone, Hijri, daily, Quran, log, settings, backup | verified | `9457747` | Fixture-driven; Raleigh vector, Umm al-Qura anchors, backup SHA-256 known answer |
| 3: Store | Content loader, isolated SQLite schema v1, repositories, atomic backup/restore | verified | `5754b4e` | Logical JSON snapshots (bsqlite lacks VACUUM INTO); temp-dir tests |
| 4: UI foundation | Shell/navigation, theme, RTL text, EN/ID catalogs, palette, shortcuts, a11y | verified | `bbf84b7` | Headless UI tests; `ui.desktop` deferred at Blood 0.0.26 |
| 5: Today/Onboarding/Calendar | Hero/countdown/schedule/daily content, simulated-time prompt controller, onboarding, calendar | verified | `5a3f987` | Sunrise display-only; Stop silences only current prompt |
| 6: Quran suite | List/reader with 3 translations + parallel, search highlights, bookmarks/notes/progress, follow-scroll | verified | `4a6e6f9` | Bounded 20-ayah render window; pure follow-scroll controller |
| 7: Log/Settings/Backup UI | Prayer log/analytics, settings, restore preview/rollback, cache management | verified | `5b46bad` | Host seams typed; `apply_msg` stays pure |
| 8: Host seams + Win glue | Host interface/fake/stub, isolated Win32 FFI, MCI audio, links, single-instance, tray bindings | verified | `60943f5` | Live tray/balloon completed in Phase 9 |
| 9: Windows integration | Live tray/notifications, reminder scheduler + watermark, autostart, verified updater | verified | `e516865` | Live tray window + balloon implemented; updater endpoint placeholder |
| 10: Recitation + app wiring | Download/cache controller, playback state machine, recitation UI, lifecycle/settings wiring | verified | `8540a8a` | Controllers/UI headlessly tested; live composition in Phase 11 |
| 11: Final assembly | Composition root, native build, dependency audit, manual smoke, parity matrix/README | verified | `3dc26a7` | Real native window smoke; interactive items labelled honestly |
| R1: Review fixes | Resolve F1-F11 | verified | `a2a283a` | Palette persistence, safe updater helper, live audio polling, bundled adhan + notice, volume, persisted appearance/motion, download state, single-instance/focus, live smoke, backup file, 91 TZif zones |
| R2: Delta fixes | Resolve N1-N11 | verified | `df740cd` | Helper failure marker, natural-end stop, single tokenized heartbeat, cached TZ lookup, opt-in live OS tests, scheduled download progress, focus probe/docs, unique backup names, EN/ID statuses, test gaps, metadata |
| R3: Final delta fixes | Resolve Q1-Q6 | verified | `7c5826e` | Live heartbeat wall-clock refresh restored, docs corrected, strict 91-zone tzdata test, production-safe autostart test, hydrated-locale notice test |

## Requirements

- [x] `FR-1` – Prayer times/calculation/location/timezone (domain + fixtures; 91 bundled TZif zones)
- [x] `FR-2` – Isolated store/schema and repositories
- [x] `FR-3` – Bundled content loaders/validation and attribution
- [x] `FR-4` – Native UI shell, navigation, theme, i18n, accessibility
- [x] `FR-5` – Today screen, countdown, live scheduler clock/reminder flow
- [x] `FR-6` – Quran reader/search/bookmarks/notes/progress/follow-scroll (headless + pure controllers)
- [x] `FR-7` – Recitation download/cache/playback (partial: real CDN/device check G14; bounded synchronous whole-body fetch documented)
- [x] `FR-8` – Prayer log + analytics with live day boundary
- [x] `FR-9` – Umm al-Qura Hijri calendar/events
- [x] `FR-10` – Daily ayah/hadith rotation
- [x] `FR-11` – Settings persistence (incl. appearance/reduced motion, timezone, method, reminders, volume)
- [x] `FR-12` – Backup export/restore with SHA-256 checksum, snapshot and atomic rollback
- [x] `FR-13` – Command palette, shortcuts, accessibility/keyboard model
- [x] `FR-14` – EN/ID catalog parity across all screens/statuses
- [x] `FR-15` – Tray/single-instance/links/close flow (partial: Blood 0.0.26 tray click/close-to-tray gaps G3/G5/G11 documented)
- [x] `FR-16` – Reminders/notifications/adhan orchestration (partial: interactive balloon display G3/G5; live pump path restored/tested)
- [x] `FR-17` – Audio volume/rate/repeat/auto-advance/adhan (partial: MF MCI volume best-effort G2, audible check G14)
- [x] `FR-18` – Reversible autostart with production-safe opt-in live test
- [x] `FR-19` – HTTPS SHA-256-verified updater/apply-on-restart (partial: placeholder endpoint/live feed G6/G14)
- [x] `FR-20` – Cross-platform seams with typed stubs / Windows FFI isolation
- [x] `NFR-1` – Zero external dependencies (first-party Blood packages only)
- [x] `NFR-2` – Isolated data directory/schema; no Tauri DB touch
- [x] `NFR-3` – Existing app untouched; `pnpm verify` green
- [x] `NFR-4` – Testability: hermetic default gate, opt-in live tests, recorded smoke
- [x] `NFR-5` – FFI confined to `blood/platform/win/**`; no new caps/libs
- [x] `NFR-6` – Offline/responsive startup (bounded synchronous download limitation documented)
- [x] `NFR-7` – Attribution/asset licensing recorded (root + `blood/assets/ATTRIBUTION.md`)
- [x] `NFR-8` – Non-Windows typed seams / graceful unavailability
- [x] `AC-1`..`AC-14` – Gate, parity checks, backup/checksum, EN/ID, scheduler/recitation flows, dependency audit, live smoke and scope checks verified (partial-documented platform limits under G2/G3/G5/G6/G11/G14)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | pass (`ok: check`) | `conductor/archive/20270101-blood-experimental-rewrite/verification/phase-R3.md` |
| lint | `cd blood && rtk proxy blood lint` | pass (exit 0, advice-only, zero warnings) | `verification/phase-R3.md` |
| unit/native | `cd blood && blood test` | pass: 350 passed / 0 failed (hermetic default gate) | `verification/phase-R3.md`, `verification/integrated.md` |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | pass | `verification/phase-R3.md` |
| live smoke | built exe, isolated data dir, 6 s/38 s responsiveness, WM_CLOSE | pass (exit 0, clean) | `verification/phase-R3.md` |
| opt-in live | `$env:RAFIQ_LIVE_OS_TESTS="1"; blood test ... --engine native` (MP3 + autostart) | pass; test value cleaned, production snapshot unchanged | `verification/phase-R3.md` |
| existing app gate | `pnpm verify` | pass: 10/10 steps (fresh run after post-review docs: 24.51 s) | `verification/integrated.md` |
| dependency/scope audit | manifest/lock/diff audit | pass: 26 locked first-party Blood deps; changes confined to `blood/**` + docs/conductor | `verification/integrated.md`, `verification/phase-11.md` |

## Media

Screenshot of the running Blood executable at code checkpoint `7c5826e`, captured with isolated data directory during review verification (Onboarding + sidebar navigation):

![Rafiq Blood experimental rewrite window](https://github.com/user-attachments/assets/e9ce4a4e-10c8-48e0-9411-e592295dc150)

## Review

- **Verdict:** `PASS`
- **Rounds:** 4 (rounds 1-3 BLOCK, all findings resolved in Phases R1-R3; round 4 PASS with no new findings)
- **Fixed:** 28 findings (F1-F11, N1-N11, Q1-Q6)
- **Accepted/deferred:** 0 deferred findings; documented platform/interactive limitations G2/G3/G5/G6/G11/G14 and bounded synchronous whole-body download remain recorded in `blood/PARITY.md`/`blood/README.md`

## Deviations and risks

- Entire implementation is isolated under `blood/`; root docs (README, ATTRIBUTION, CHANGELOG, tech-stack note) plus Conductor artifacts are the only changes outside it. No existing app source changed.
- `ui.desktop` is absent at Blood 0.0.26 on this Windows host (native emit fails on its C source); tray/links/audio/autostart/updater use isolated Win32 FFI under `blood/platform/win/**`.
- Windows-first platform glue: macOS/Linux return typed `Unsupported` through the same host interfaces (G10).
- Live-updater manifest URL is a placeholder (G6); real CDN/audible/device checks are opt-in/manual (G14); MCI volume is best-effort (G2).
- Recitation download remains a bounded synchronous whole-body fetch (downloading indicator before transfer; progress/Done ordered after); documented in README/PARITY.
- Experimental and not shipped; existing Tauri app remains canonical.

## Follow-ups

- None required for this experimental slice; product/platform follow-ups are recorded as documented gaps in `blood/PARITY.md` (G1-G14) and `blood/README.md`.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Rollback is additive: no existing-app files, dependencies, schema, or data are touched. The Blood tree uses its own `RafiqBlood/rafiq-blood.db` and can be removed independently.
