# Product Definition — Rafiq (رفيق)

## Vision
A private, offline-first, cross-platform desktop companion that helps Muslims
practice their faith consistently, without compromising their privacy.

## Elevator Pitch
Rafiq (Arabic: رفيق, "companion") is a privacy-first, offline-capable desktop
application for practicing Muslims. It delivers accurate prayer times with adhan
notifications, a Quran reader with multiple translations and audio recitation, a
prayer log with consistency analytics, a Hijri calendar, and daily ayah/hadith
guidance — all on-device.

## Problem Statement
Mainstream Muslim apps are ad-heavy, subscription-based, and data-hungry. Islamic
practice is a private matter; the tools that support it should be trustworthy,
beautiful, and entirely local. Rafiq exists so that a Muslim's daily worship is
never monetized or surveilled.

## Target Audience
- Practicing Muslims worldwide (public release)
- Languages: English + Indonesian

## Core Principles
1. **Privacy first** — offline-first, all data stays on-device; no accounts, no
   cloud, no telemetry, no ads.
2. **Beauty & reverence** — Islamic aesthetic: geometric patterns, gold and
   emerald palette, calligraphic touches.
3. **Simplicity & focus** — the essentials of daily practice, done well.
4. **Open & free** — MIT/Apache-2.0 licensed, free on GitHub Releases.

## V1 Features
1. **Prayer Times + Adhan** — accurate daily prayer times with all 7 standard
   calculation methods (MWL default; ISNA, Egypt, Umm al-Qura, Karachi, Tehran,
   Jafari — user-selectable); bundled city database (~3,000 cities) with search
   and manual lat/long fallback; full adhan audio + desktop notification at each
   prayer time.
2. **Quran Reader** - Arabic text with English translations (Rowwad Translation Center,
   The Clear Quran) and Indonesian translation (Kemenag); parallel view;
   per-surah navigation; while recitation plays the reader follows along,
   keeping the recited ayah in view (manual scrolling suspends the chase, with
   a floating jump-back control).
3. **Audio Recitation** — Mishary Rashid Alafasy; per-ayah audio with
    download-on-demand (explicit play, visible progress), cached forever
    locally; offline playback; last-played position remembered per surah;
    playback speed presets (0.75×–2×); repeat modes (ayah / surah); optional
    continue-to-next-surah auto-advance; cache management in Settings
    (per-surah delete, clear-all).
4. **Prayer Log + Analytics** — log each prayer; track on-time vs qada; streak
   tracking; progress reports (daily / weekly / monthly).
5. **Hijri Calendar** — Umm al-Qura basis; Hijri↔Gregorian conversion; today's
   Hijri date; bundled Islamic observance dates surfaced as gold calendar
   markers and an "Upcoming observances" strip on Today.
6. **Daily Ayah / Hadith** — fresh curated content each day to keep the user
   connected; on Islamic observance days (e.g. Ramadan's start, Laylat al-Qadr,
   both Eids) the card shows a thematic ayah & hadith for the occasion.
7. **First-Run Onboarding** — guided setup wizard (welcome tour, language,
   location, calculation method); skippable with sensible defaults,
   re-runnable from Settings.
8. **System Tray & Background Presence** — closing the window keeps Rafiq
   running in the system tray so adhan reminders continue; one-time explainer
   hint on first hide-to-tray; tray menu with next-prayer countdown, Show and
   Quit; monochrome template icon adapting to light/dark trays; optional
   launch-at-login toggle in Settings (off by default).

## Non-Goals (V1)
- Mobile application
- Cloud sync / user accounts
- Tafsir (exegesis)
- Data export
- Paid / premium content

## Success Metrics
Since the app is offline-first by design, success is measured by adoption,
retention of the daily-practice habit, and community reception of the open-source
release — not by telemetry.

## Distribution
- License: MIT / Apache-2.0
- Channels: GitHub Releases (Windows · macOS · Linux)
- Updates: signed automatic updates built in — silent daily check, one-click
  "restart to update"
- Price: Free forever

## Content Licensing Notes
- Quran text: Tanzil Uthmani — CC BY 3.0 / Tanzil terms, verbatim only, with the
  Tanzil Project credited and a link to tanzil.net (verified 2026-12-02). It is
  not public domain.
- Translations: Rowwad Translation Center (`en-rwwad`, version 1.0.19) and the
  Indonesian Ministry of Religious Affairs Kemenag edition (`id-affairs`, version
  1.0.1), both bundled verbatim via QuranEnc.com under its seven-condition
  re-publication permission; The Clear Quran by Talal Itani (CC BY-ND 4.0 plus
  reformatting permission, wording unchanged). The credits ship in-app under
  Settings → Licensing and attribution.
- Recitation: Mishary Rashid Alafasy (Islamic Network CDN, edition
  `ar.alafasy`) — downloaded on demand and cached locally, never bundled.
  Copyright stays with the reciter; the terms allow personal and educational
  streaming/download, and a commercial product may be asked to remove the audio
  (verified 2026-12-02; see `ATTRIBUTION.md`).

## Roadmap

Sequencing rule: trust-critical defects → structural foundations → product
depth → durability → scale. Nothing new is built on top of a file or subsystem
that the next track will rewrite. Each track below becomes its own `spec.md` and
`plan.md` via `conductor-new-track`; the IDs are working names, not yet
registered.

| # | Track | Type | Priority | Depends on | Effort | Release |
|---|-------|------|----------|------------|--------|---------|
| 1 | `prayer-time-correctness` | bug | critical | — | S | 1.3.0 |
| 2 | `release-hygiene` | chore | high | — | S | 1.3.0 |
| 3 | `scheduler-resilience` | bug | high | 1 | M | 1.3.0 |
| 4 | `split-tauri-commands` | refactor | high | 2 | M | 1.4.0 |
| 5 | `ci-hardening` | chore | high | 2, 4 | M | 1.4.0 |
| 6 | `quran-bookmarks-notes` | feature | high | 4 | L | 1.5.0 |
| 7 | `prayer-preferences` | feature | high | 1, 3 | M | 1.5.0 |
| 8 | `local-backup-export` | feature | high | 6 | M | 1.6.0 |
| 9 | `accessibility-pass` | chore | medium | 6 | M | 1.6.0 |
| 10 | `command-palette` | feature | medium | 6 | S–M | 1.6.0 |
| 11 | `signed-releases` | chore (ops) | high | 2, 5 | M | 1.6.0 |
| 12 | `content-packs` | refactor | low | 8 | L | backlog |

### 1.3.0 — Trust

**1. Prayer-time correctness.** Prayer instants are computed for the selected
city but displayed in device time, so times can disagree with the timezone label;
notifications print UTC. One formatting contract (city timezone, explicit
`jiff` zone in the notification body), tested across DST boundaries.
*Done when:* no path formats a prayer instant without an explicit zone and the
MWL fixture still holds within one minute.

**2. Release hygiene.** Strict CSP is defined in the base `tauri.conf.json`
(release builds no longer merge a separate overlay); development uses
`tauri.dev.json` through `pnpm tauri:dev`. The sidebar version comes from
`getVersion()` instead of a hardcoded `v0.1.0`; a single root `ATTRIBUTION.md`
consolidates Tanzil, translation, recitation, and audio terms; licensing wording
in this document and `tech-stack.md` is reconciled.
*Done when:* a local packaged build is CSP-constrained, the UI shows the real
version, and no document contradicts another on licensing.

**3. Scheduler resilience.** Sleep, wake, and clock changes currently delay or
lose a prayer reminder. A pure `reconcile()` decides what to fire after a wake,
with a short grace window and no double-firing.
*Done when:* a simulated suspend across a prayer instant produces exactly one
notification.

### 1.4.0 — Foundation

**4. Split Tauri commands.** The 34 commands now live in an 81-line
`commands.rs` root plus eight family modules (`settings`, `location`, `prayer`,
`quran`, `hijri`, `log`, `recitation`, `tray`), 1,174 production lines in total,
with one `commands::register()` list. No command module exceeds 400 production
lines.
*Done when:* the same command set is registered, all tests pass, and no command
module exceeds 400 lines.

**5. CI hardening.** CI proves the mock works, not the product: add a native
Windows smoke run (real IPC, SQLite migration, tray), an 80% diff-coverage gate,
and `cargo audit` / `pnpm audit` with Dependabot.
*Done when:* a seeded persistence regression fails CI and an uncovered change is
blocked.

### 1.5.0 — Product depth

**6. Quran bookmarks, notes & progress.** Import the approved specification
(ayah bookmarks with notes, per-surah notes, automatic last-read with Continue).
*Done when:* AC-1…AC-6 pass, migration 3→4 has an upgrade test, and EN/ID
catalogs stay in parity.

**7. Prayer preferences.** Per-prayer notification toggles, adhan volume/sound
choice, manual timezone override, and a visible high-latitude rule with a short
explanation.
*Done when:* silencing one prayer leaves the others untouched and overrides
survive a restart.

### 1.6.0 — Durability

**8. Local backup & export.** Offline JSON export/import of prayer log,
bookmarks, notes, and progress; pre-migration snapshots; startup integrity check.
This deliberately revisits the V1 "data export" non-goal — local-only export is
the privacy-aligned form of backup.
*Done when:* export → wipe → import restores identical data with no network path.

**9. Accessibility pass.** Automated axe assertions in Playwright, a global
`prefers-reduced-motion` rule, focus-order and contrast audits across the main
routes.
*Done when:* zero serious axe violations and keyboard-only completion of
onboarding, reading, and logging.

**10. Command palette.** ⌘K/Ctrl-K jump to surahs, ayahs, cities, and settings,
plus a keyboard-shortcut sheet.
*Done when:* any surah, ayah, or city is reachable in three keystrokes.

**11. Signed releases.** Windows Authenticode and macOS notarization, CI secret
wiring, README rewrite of the unsigned-build warning.
*Done when:* clean installs show no SmartScreen or Gatekeeper bypass. This is the
largest adoption lever, but it is blocked on certificates and accounts, not code.

### Backlog

**12. Content packs.** Move `quran.json` (4.8 MB) and `cities.json` (629 KB) out
of the binary into versioned, signed packs so corrections ship without a full app
release.

### Dependencies

```
1 ──► 3 ──► 7
2 ──► 4 ──► 6 ──► 8 ──► 12
           ├──► 9
           └──► 10
     5 ──► 11
```

Parallel-safe pairs: (1, 2), (6, 7), (9, 10). Track 4 must land before 6; track 1
before 3 and 7.

### Deliberately excluded

Multi-reciter selection, tafsir, qibla, and zakat calculators (scope creep that
does not strengthen the privacy/reading wedge); cloud sync (contradicts the
product thesis); telemetry (replaced by local diagnostics); mobile and tablet
layouts (the 900×600 minimum is an intentional desktop constraint).