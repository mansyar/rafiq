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
   Jafari — user-selectable); selectable high-latitude rule (middle of the
   night default, seventh of the night, or twilight angle); bundled city
   database (~3,000 cities) with search and manual lat/long fallback; an
   optional IANA timezone override for display, reminders, and prayer-log day
   boundaries; full adhan audio + desktop notification at each prayer time,
   with independent per-prayer reminder switches, an optional pre-prayer
   reminder notification at a customizable lead (off by default; 5/10/15/30
   minutes or a custom 1-60), a 0-100 volume control, and preview; a playing
   adhan can be stopped from the prayer prompt (Stop button, or Dismiss/Esc),
   a minimal in-window playing indicator, or the tray menu — stop affects only
   current playback (later prayers still fire; nothing is logged).
2. **Quran Reader** - Arabic text with English translations (Rowwad Translation Center,
   The Clear Quran) and Indonesian translation (Kemenag); parallel view;
   per-surah navigation; bookmark any ayah with an optional note; one note per
   surah; a bookmarks view at `/quran/bookmarks` grouped in Mushaf order;
   reading progress remembered with an explicit **Continue reading** card and
   in-reader continue pill; while recitation plays the reader follows along,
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
   hint on first hide-to-tray; tray menu with next-prayer countdown, Show,
   Stop adhan (safe no-op when nothing is playing), and Quit; monochrome
   template icon adapting to light/dark trays; optional
   launch-at-login toggle in Settings (off by default).
9. **Data & Backup** — export every local table plus settings to one plaintext JSON
   file carrying a SHA-256 payload checksum; restore only after an at-a-glance
   summary (export time, versions, row counts) and a single explicit confirmation,
   applied atomically so a failure leaves the database untouched; automatic
   snapshots taken before every restore and every schema-changing migration,
   newest five kept and restorable from Settings.
10. **Accessible by contract** — every audited screen is scanned with axe in both
    languages on each pull request, blocking on serious and critical findings;
    controls are keyboard-reachable with a visible focus ring, dialogs close on
    Escape and return focus, and Arabic text carries its language and direction
    so screen readers pronounce it correctly.

## Non-Goals (V1)
- Mobile application
- Cloud sync / user accounts
- Tafsir (exegesis)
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
- OS signing: not pursued; Windows and macOS binaries are unsigned, while update
  artifacts remain signed. SmartScreen and Gatekeeper warnings are documented.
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

The forward-looking roadmap — sequence, priority, dependencies, release grouping,
and dropped decisions — lives in [`conductor/roadmap.md`](./roadmap.md). Shipped
work lives in [`conductor/tracks.md`](./tracks.md) and the archive. This document
defines product intent, not planning state, so it does not duplicate the roadmap.

## Scope boundaries

Deliberately excluded: multi-reciter selection, tafsir, qibla, and zakat
calculators (scope creep that does not strengthen the privacy and reading wedge);
cloud sync (contradicts the product thesis); telemetry (replaced by local
diagnostics); and mobile or tablet layouts (the 900×600 minimum is an intentional
desktop constraint).
