# Implementation Plan - Product Logo & Tauri Branding

**Track:** `product-logo_20260825` · **Spec:** [./spec.md](./spec.md)

Sequencing rationale: establish one canonical logo source before generating
platform assets; wire the generated variants into the web shell, browser
metadata, Tauri bundle, and tray; then run regression/build gates and manual
visual checks. This track is expected to contain static assets, configuration,
and presentational UI only, so no new logic-bearing unit tests are planned;
existing suites remain regression gates.

## Phase 1 - Canonical brand artwork and platform assets [checkpoint: 04bba16]

- [x] Task: Create the canonical Rafiq logo asset set — 6eee7ad
  - [x] Add maintainable vector source assets under `src/assets/brand/`
  - [x] Create the full Latin-first lockup with geometric companion mark and
    supporting `رفيق` accent
  - [x] Create the symbol-only mark for compact surfaces
  - [x] Provide transparent, full-color, light-background, dark-background,
    and monochrome variants
  - [x] Validate clear space, padding, minimum-size legibility, contrast, and
    Arabic shaping
- [x] Task: Replace the Tauri application icon set — 6d5549d
  - [x] Generate the required PNG, ICO, and ICNS assets from the canonical
    symbol
  - [x] Replace the default files used by `src-tauri/tauri.conf.json`
  - [x] Regenerate or replace the additional Windows Store/Square icon files in
    `src-tauri/icons/`
  - [x] Verify alpha channels, square padding, and recognizable artwork at each
    required size
- [x] Task: Create the tray-safe Rafiq icon — 04bba16
  - [x] Replace `src-tauri/icons/tray.png` with a monochrome/template-safe mark
  - [x] Preserve transparent background and light/dark tray legibility
  - [x] Confirm the mark is recognizable at actual tray dimensions
- [x] Task: Phase Verification & Checkpoint (Refer to `workflow.md`) — 04bba16

## Phase 2 - Frontend and native integration [checkpoint: f6e0c12]

- [x] Task: Replace scaffold branding in the web shell — ca6cde7
  - [x] Replace the `/vite.svg` favicon reference in `index.html` with the
    Rafiq symbol
  - [x] Remove unused default Vite/Tauri artwork without removing any
    referenced product asset
  - [x] Replace the `Sun` placeholder brand mark in
    `src/components/layout.tsx` with the appropriate Rafiq logo asset
  - [x] Preserve the existing sidebar layout, accessible labeling, responsive
    behavior, and localized brand/tagline text
- [x] Task: Wire generated assets into Tauri packaging — 6d5549d
  - [x] Confirm `src-tauri/tauri.conf.json` points only to the new Rafiq bundle
    assets
  - [x] Update native asset references if generated filenames or locations
    change
  - [x] Update `src-tauri/src/tray/runtime.rs` to use the new tray asset while
    preserving `icon_as_template(true)` and all existing tray behavior
  - [x] Verify release configuration uses the same branded icon set
- [x] Task: Remove remaining default branding references — f6e0c12
  - [x] Search active source, configuration, and packaged asset directories for
    default Tauri/Vite logos
  - [x] Remove or replace stale scaffold files that are no longer referenced
  - [x] Confirm the product name, window title, and existing tray labels remain
    Rafiq-branded
- [x] Task: Phase Verification & Checkpoint (Refer to `workflow.md`) — f6e0c12

## Phase 3 - Documentation, quality gates, and visual verification [checkpoint: 95c1231]

- [x] Task: Document the brand asset contract — 95c1231
  - [x] Add source/variant/surface guidance and minimum-size rules beside the
    canonical assets
  - [x] Record asset provenance and font/licensing information where
    applicable
  - [x] Update `conductor/product-guidelines.md` with the approved logo
    direction and usage constraints
  - [x] Do not change `tech-stack.md` unless implementation introduces a
    material new asset/build tool
- [x] Task: Run automated regression and build gates — 95c1231
  - [x] Run `pnpm check`
  - [x] Run `pnpm build`
  - [x] Run `pnpm test`
  - [x] Run Rust formatting, clippy, and tests because native asset references
    are compiled by the Tauri crate
  - [x] Run a Tauri packaged build and confirm the generated artifacts use the
    new branding
- [x] Task: Perform manual cross-surface verification — 95c1231
  - [x] Start `pnpm tauri dev` and inspect the sidebar logo, browser/webview
    icon, window title, and tray icon
  - [x] Inspect the packaged Windows application icon, installer/taskbar
    surfaces, and window icon
  - [x] Verify light/dark backgrounds, transparent placement, scaling, and no
    clipping
  - [x] Confirm tray interactions, countdown/menu behavior, and close-to-tray
    behavior are unchanged
  - [x] Confirm no logo decoration intrudes into Quranic text presentation
  - [x] Record platform limitations or follow-up checks for macOS/Linux if they
    cannot be run on the host
- [x] Task: Phase Verification & Checkpoint (Refer to `workflow.md`) — 95c1231
