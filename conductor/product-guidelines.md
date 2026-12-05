# Product Guidelines — Rafiq

## Brand Identity
- **Name:** Rafiq (رفيق) — "companion"
- **Brand line:** "Rafiq — Muslim Companion" (EN) · "Rafiq — Sahabat Muslim" (ID)
- **Positioning:** Trustworthy, private, beautiful, locally-run companion for
  daily Islamic practice.

## Logo System
- **Primary mark:** An interlocking geometric companion motif formed from a
  gold diamond, emerald rounded square, and central light diamond; it is the
  default symbol-only mark for compact product surfaces.
- **Wordmark:** The full lockup is Latin-first `Rafiq`, with `رفيق` as a
  supporting Arabic accent rather than a separate localized lockup.
- **Surface variants:** Use the full-colour transparent mark on neutral
  surfaces, the light/dark variants where contrast requires them, and the
  single-colour mark for system-template contexts.
- **Clear space:** Preserve at least 1/8 of the rendered mark width on every
  side; never crop, stretch, recolour, or decorate the mark.
- **System icons:** Use the symbol only for packaged desktop icons. Use the
  monochrome symbol for the tray so template rendering remains legible in both
  light and dark system trays.
- **Sacred-content separation:** Keep all logo marks and lockups outside Quranic
  text and other sacred-content typography; do not place decorative branding in
  the mushaf presentation.

## Visual Style
- **Direction:** Modern-traditional hybrid — Islamic geometric motifs and
  calligraphic accents executed with clean, modern layouts.
- **Palette:** Gold + emerald on deep neutral/ink backgrounds; restrained use;
  high contrast reserved for sacred text.
- **Motifs:** Geometric patterns (subtle backgrounds, section dividers),
  calligraphic accents for Arabic elements (Bismillah, app marks).
- **Typography:** A strong serif + Arabic-friendly pairing; Arabic rendered with
  proper RTL shaping and high legibility.
- **Sacred text presentation:** Quranic Arabic is always high-contrast and
  unobstructed by decorative elements. No emojis adjacent to Quranic text.

## Voice & Tone
- **Voice:** Warm & reverent — dignified, kind; respects sacred content;
  encouraging without being preachy.
- **Tone guidance:**
  - Do: gentle affirmation, clear functional guidance, calm error messages.
  - Don't: hype language, guilt-inducing reminders, gamified pressure
    ("You're on fire!"), casual slang around worship.
- **Language:** English + Indonesian UI; Arabic for sacred terms (surah names,
  du'a, etc.). Terminology kept consistent across locales.

## UX Principles
1. **Simplicity-first** — a few focused screens (Today, Quran, Log) with a clear
   daily path; every action reachable in one click.
2. **Respect the ritual** — notifications are timely and non-intrusive; adhan
   offers optional full audio.
3. **Trustworthy defaults** — conservative, standard choices: MWL prayer method,
   Umm al-Qura Hijri basis.
4. **Offline-first by default** — local cache, no spinners for bundled content;
   downloads are explicit (audio).
5. **Accessibility** — readable contrast, keyboard navigation, scalable text,
   proper ARIA labels in the web UI.
6. **Consistent translation** — EN/ID terminology managed in one i18n catalog.

## Accessibility Expectations

New features must meet these before they ship; the axe gate in CI enforces the first
three automatically and the rest is reviewed by hand.

1. **Names come from visible text.** A control's accessible name is its visible label.
   Never add an `aria-label` that replaces the visible words — append context with an
   `sr-only` span instead, so sighted and screen-reader users read the same thing.
2. **Every control is reachable and visibly focused.** Tab must reach each action in a
   sensible order, and the focused control must paint an outline, ring or equivalent. No
   focus traps, no focus lost into hidden content.
3. **Transients close on Escape and return focus.** A dialog or inline confirm closes
   exactly once on Escape and puts focus back on the control that opened it, including
   while an action is still pending.
4. **Arabic text is marked.** Every Arabic string carries `lang="ar"` and `dir="rtl"`,
   with surrounding Latin text left `ltr`, and each surface holds in both `en` and `id`.
5. **Both locales are audited.** A new screen is scanned in `en` and `id`; if it has
   interactive controls, it gets a keyboard case too.

**Not covered by the gate:** real screen-reader sessions (VoiceOver, NVDA, TalkBack),
native window chrome and the system tray, and OS-level high-contrast or zoom settings.
Those stay manual checks and belong in the release checklist, not in a passing CI run.

## Keyboard Model

Rafiq is usable without a mouse, and the palette is the fast path rather than a
power-user extra.

1. **Every screen is reachable through the palette.** Each route has a navigation
   command, so `Cmd/Ctrl+K` plus a few letters replaces hunting the sidebar.
2. **Actions live beside the screens they belong to.** The palette logs today's
   prayers and jumps to a surah or ayah; it does not silently perform destructive or
   irreversible work (restores, deletions) — those stay behind their own explicit
   confirmations.
3. **Bindings are documented in the app.** `?` opens the shortcut sheet, which lists
   the global keys, the palette's own keys and the Escape convention. A new binding
   ships with its row in that sheet and a keyboard case in the accessibility suite.
4. **Keys never fight text entry.** A shortcut that would open a surface is ignored
   while the user is typing in an input, textarea, select or contenteditable element,
   and during IME composition.

## What We Won't Do
- No dark patterns, no data collection, no ads, no premium gates.
- No decorative clutter in the mushaf view — the Quran text is sacred and
  presented plainly.
