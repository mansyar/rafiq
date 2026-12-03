## Summary

Adds prayer preferences: per-prayer reminder switches, 0-100 adhan volume with
in-Settings preview, a validated IANA timezone override, and a selectable
high-latitude rule. The scheduler now separates display/tray targets from
reminder targets, applies the effective timezone, and classifies prayer-log
entries with the selected high-latitude rule. The bundled adhan is replaced
with a CC0 recording.

No schema migration (SQLite stays v4), no version bump, no release work, no
multiple-recording picker, no per-prayer volume/sound, and no historical log
rewrite. The Tauri command contract grows from 44 to 46 with typed preference
commands.

## Track

- **ID:** `20261203-prayer-preferences`
- **Type:** feature
- **Spec:** [`conductor/archive/20261203-prayer-preferences/spec.md`](conductor/archive/20261203-prayer-preferences/spec.md)
- **Plan:** [`conductor/archive/20261203-prayer-preferences/plan.md`](conductor/archive/20261203-prayer-preferences/plan.md)
- **Review:** [`conductor/archive/20261203-prayer-preferences/review.md`](conductor/archive/20261203-prayer-preferences/review.md)

## What happened

| Phase | Outcome |
| ----- | ------- |
| 1. Preference model and persistence | Added the tolerant versioned preference model, one-row storage at schema v4, effective timezone resolver, and configurable high-latitude rule |
| 2. Backend commands and scheduler | Added `get_prayer_preferences` / `set_prayer_preferences` (46 commands), MockRuntime IPC tests, effective-zone resolution, reminder/display split, fire guard, and scheduler high-latitude threading |
| 3. Settings card and Today | Added the Prayer Reminders card, per-prayer switches, volume control, timezone override, high-latitude selector, Today muted-bell markers, and EN/ID parity |
| 4. Adhan replacement, volume, preview | Replaced the Amman recording with the CC0 Adam-synagda recording, applied persisted volume to scheduled playback, added preview, and extended E2E coverage |
| 5. Documentation and gate | Updated product, tech-stack, README, and CHANGELOG; ran the full integrated gate and changed-line coverage |
| R1. Review fixes | Fixed seven findings: effective-timezone scheduler dates, log high-latitude classification, Settings load/preview guards, frozen polar fixture, mock parity, and deterministic today helper |

## Requirements

- **FR-1..FR-4:** independent per-prayer reminder switches, muted-bell visibility, 0-100 volume with preview, and a validated IANA timezone override for display, reminders, tray, and log boundaries.
- **FR-5..FR-8:** invalid-zone fallback, three high-latitude rules defaulting to middle of the night, the CC0 recording replacement, and an accessible Settings card.
- **FR-9..FR-12:** versioned preference persistence, scheduler rescheduling, all-off/display behavior, and EN/ID parity.
- **NFR-1..NFR-9:** offline operation, tolerant validation, playback continuity, accessibility, schema/command invariants, bounded reads, provenance, DST correctness, and changed-line coverage.
- **AC-1..AC-11:** disabled-prayer suppression with visible Today rows, global-master independence, volume/mute behavior, timezone propagation and fallback, polar rule divergence, audio provenance, accessible controls, restart persistence, 46-command/schema-v4 contract, all-off idle behavior, and the full gate.

## Verification

Verified code HEAD: `68fd347`. Docs HEAD: `68c0092`.

| Command | Result |
| ------- | ------ |
| `pnpm verify` | PASS: 43 Vitest files / 429 tests; Rust 154 app + 6 integration + 223 core; Biome 178 files; TS clean |
| `pnpm audit:ci` | PASS: 0 Cargo and 0 npm advisories |
| `pnpm build` | PASS: one adhan asset, 2,465.16 kB |
| `pnpm e2e` | PASS: 58/58 Playwright tests across 11 specs |
| `pnpm native:smoke` | PASS: packaged `rafiq.exe`; v2 to v4 migration; real IPC prayer log and Quran bookmark; restart read-back |
| `pnpm coverage:diff --base 5b53ea9` | PASS: TypeScript 121/128 (94.5%); Rust 349/380 (91.8%); threshold 80% |
| Audio provenance | PASS: SHA-256 `8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`; 2,465,167 bytes; CC0 attribution in both attribution files |

Evidence:

- `conductor/archive/20261203-prayer-preferences/verification/integrated.md`
- `conductor/archive/20261203-prayer-preferences/verification/phase-1.md` through `phase-5.md`, `phase-R1.md`
- `.conductor/evidence/native-smoke-2026-12-03T10-41-31-850Z`

Manual checks: OS-native notification delivery and audible adhan playback are
the documented manual exceptions; native smoke covers the packaged app, IPC,
and restart persistence. No GitHub media-upload tooling is configured, so the
captured native screenshot was not attached or committed.

## Review

- **Verdict:** PASS
- **Rounds:** 2
- **Findings fixed:** 7 (2 High, 2 Medium, 3 Low)
- **Deferred:** 0
- **Overrides:** none

Round 1 was BLOCK. Phase R1 fixed every finding with regression tests, and the
round-2 delta review returned PASS with no new findings.

## Deviations and risks

- Preference storage lives in `crates/rafiq-core/src/storage/prayer_preferences.rs` rather than the planned `storage/settings.rs`; this keeps it cohesive with the existing storage module.
- Phase R1 adds a one-line `pub(crate)` re-export in `src-tauri/src/commands.rs` so the scheduler and log share the timezone date helper without duplicating it.
- The audio replacement ships a single recording by design; there is no sound picker.
- The Settings preview cannot upload media to the PR because GitHub media tooling is not configured.
