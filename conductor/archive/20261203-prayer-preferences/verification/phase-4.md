# Phase 4 Verification - Adhan Replacement, Volume, and Preview

Track: `20261203-prayer-preferences`
Branch: `feat/20261203-prayer-preferences`
Phase base: `88597fa78a10fb0054d706e8b9fe27418f3dcbc1`
Checkpoint: `f137053f2e13b0d6d64e53b387a64f4eeaf2fbb5`
Status: **verified by the primary agent**

## Goal

Ship the approved CC0 adhan, apply the persisted 0-100 volume to scheduled
playback and the Settings preview, and cover the preferences end to end. Covers
FR-3, FR-7, AC-3, AC-6, AC-7, NFR-3, NFR-7.

## Tasks

- **P4.T1 (done)** - `src/assets/audio/adhan.mp3` is now the approved
  Adam-synagda recording: 2,465,167 bytes, SHA-256
  `8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`.
  Root `ATTRIBUTION.md` and `src/assets/audio/ATTRIBUTION.md` record the
  Wikimedia Commons source, CC0 1.0, original OGG size/duration, MP3 transcode,
  size, hash, and verification date; the HashOil/Amman record and old
  `A6E7371D...` hash are gone. Commits: `e18e939`, `04e043a`.
- **P4.T2 (done)** - Adhan playback is gated on the `adhan_enabled` master only;
  the Rust scheduler already filters per-prayer switches. Preferences are read
  on each `prayer-time` event, `volume / 100` is clamped to 0-1, and the cached
  preference query updates volume without pausing, seeking, or restarting.
  Commit: `29e5634`.
- **P4.T3 (done)** - Settings has a bundled-audio preview with visible
  Play/Stop labels, `aria-pressed`, current slider volume, stop on `ended`, and
  stop on unmount. EN/ID strings are present. The E2E mock persists preferences
  and applies the timezone override in `get_resolved_location`. Commit:
  `b09bea3`; the persistence/coverage additions are in `f137053`.

## Primary verification

Exact gate from the plan:

```text
pnpm check:ui && pnpm test && pnpm build && pnpm e2e
```

Result: **PASS**, exit 0, run 2026-12-03.

| Check | Result |
| --- | --- |
| `pnpm check:ui` | Biome checked 178 files, no fixes; `tsc --noEmit` clean |
| `pnpm test` | 43 files / 427 tests passed |
| `pnpm build` | built in 1.56 s; one emitted adhan asset, 2,465.16 kB |
| `pnpm e2e` | 57 tests passed, including 4 `prayer-preferences.spec.ts` tests |

The first full run caught one E2E defect: the per-prayer test had no location,
so Today rendered no prayer rows. The spec now sets Jakarta in `beforeEach`.
The same pass added the required timezone/high-latitude persistence coverage,
which now passes after reload. Audio checks:

```text
src/assets/audio/adhan.mp3  2,465,167 bytes
SHA-256 8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5
old SHA-256 A6E7371D... is absent from the repository
```

## Acceptance criteria

- **AC-3 / FR-3 (volume)** - Persisted volume is read at play time, clamped
  0-100, and applied to scheduled playback and preview. Volume 0 mutes audio
  while playback and OS notification continue. Covered by player tests for
  0/55/100 and E2E volume-0.
- **AC-6 / FR-7 (single recording + provenance)** - No picker/import exists.
  The single bundled asset matches the approved hash, and build output contains
  exactly one adhan asset.
- **AC-7** - Audio is gated on the adhan master only; notification-only mode
  still permits sound, and the adhan master suppresses it. Covered by player
  tests and existing `e2e/adhan.spec.ts`.
- **NFR-3** - A preference-cache change updates only `audio.volume`; tests assert
  `currentTime` and the play count are unchanged.
- **NFR-7** - Component and E2E tests cover persistence, muted-but-notified
  playback, preview stop on navigation, and per-prayer visibility on Today.

## Files changed

- `src/assets/audio/adhan.mp3`
- `src/assets/audio/ATTRIBUTION.md`
- `ATTRIBUTION.md`
- `src/components/adhan-player.tsx`
- `src/components/adhan-player.test.tsx`
- `src/pages/settings.tsx`
- `src/pages/settings.test.tsx`
- `src/i18n/locales/en.json`
- `src/i18n/locales/id.json`
- `e2e/helpers/mock-tauri.ts`
- `e2e/prayer-preferences.spec.ts`

## Deviations

- The primary completed the binary copy and gate after the phase agent's shell
  permission layer rejected `Copy-Item` and `pnpm`. No scope or behavior changed.
- `e2e/adhan.spec.ts` needed no edit; its disabled case turns the adhan master
  off, which still suppresses playback.
- No Rust, Conductor state, product-doc, or `CHANGELOG.md` files were changed.
