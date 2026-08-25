# Track Spec - Product Logo & Tauri Branding (`product-logo_20260825`)

## Overview

Create an original Rafiq brand identity and replace the remaining default Tauri
branding across the product. The identity will use a custom interlocking
geometric companion mark with a Latin-first **Rafiq** wordmark and a supporting
**رفيق** Arabic accent. It must work as both a polished in-app lockup and a
legible desktop/tray icon.

The work will follow the existing Rafiq direction: modern-traditional,
restrained gold and emerald on deep neutral/ink backgrounds, reverent and
uncluttered.

## Functional Requirements

### FR-1. Canonical logo assets

- **FR-1.1:** Create an original vector logo source for Rafiq.
- **FR-1.2:** Provide a full lockup containing the geometric companion mark and
  Latin-first **Rafiq** wordmark.
- **FR-1.3:** Provide a symbol-only mark for compact contexts.
- **FR-1.4:** Include **رفيق** as a supporting Arabic accent without impairing
  readability for the English/Indonesian launch audience.
- **FR-1.5:** Provide transparent-background, full-color, light-background,
  dark-background, and monochrome variants as needed by each surface.
- **FR-1.6:** Use locally bundled assets only; no runtime network dependency.

### FR-2. In-app branding

- **FR-2.1:** Replace every user-visible default Tauri logo/mark in the React
  application shell with the appropriate Rafiq symbol or lockup.
- **FR-2.2:** Preserve the existing layout, navigation, and product behavior;
  this is a branding asset replacement, not a general UI redesign.
- **FR-2.3:** Ensure the logo remains clear in both supported UI languages and
  in light/dark visual contexts where applicable.
- **FR-2.4:** Do not place decorative branding over or adjacent to Quranic text
  in the reader.

### FR-3. Desktop package and window branding

- **FR-3.1:** Replace the default Tauri bundle icons referenced by
  `src-tauri/tauri.conf.json`.
- **FR-3.2:** Generate the required Windows, macOS, and Linux icon formats and
  sizes with correct transparency and padding.
- **FR-3.3:** Ensure packaged application, installer, taskbar/dock, and window
  surfaces use Rafiq branding.
- **FR-3.4:** Verify no default Tauri artwork remains in shipped application
  icon assets or configuration.

### FR-4. System tray branding

- **FR-4.1:** Replace the current tray artwork used by
  `src-tauri/src/tray/runtime.rs` with a Rafiq monochrome/template-safe
  variant.
- **FR-4.2:** Preserve the existing tray behavior, menu labels, countdown,
  close-to-tray behavior, and light/dark tray adaptability.
- **FR-4.3:** Confirm the mark remains recognizable at tray dimensions on
  Windows, macOS, and Linux.

### FR-5. Brand asset documentation

- **FR-5.1:** Document the canonical source asset, variants, intended surfaces,
  and any font/asset provenance.
- **FR-5.2:** Keep the asset set maintainable so future icon regeneration does
  not require redrawing the logo.

## Non-Functional Requirements

- **NFR-1:** Cross-platform output must be suitable for Windows 10/11, macOS,
  and Linux packaging.
- **NFR-2:** Logo contrast and minimum-size legibility must satisfy the
  product's accessibility direction.
- **NFR-3:** Assets must be offline/local and must not introduce telemetry,
  remote fetching, or new runtime dependencies.
- **NFR-4:** The design must remain restrained and dignified; no gradients,
  ornament, or Arabic treatment may reduce legibility or compete with sacred
  text.
- **NFR-5:** Existing application behavior and tray functionality must not
  regress.

## Acceptance Criteria

- **AC-1:** A canonical vector source, full lockup, symbol-only mark,
  full-color variant, and monochrome/tray-safe variant are present in the
  repository.
- **AC-2:** In-app screenshots/manual inspection show Rafiq branding wherever
  the default Tauri logo was previously visible.
- **AC-3:** `src-tauri/tauri.conf.json` points to Rafiq-generated bundle icons,
  and the required Windows/macOS/Linux icon formats are valid.
- **AC-4:** A packaged or locally built application displays Rafiq branding on
  its app/window/taskbar/dock surfaces.
- **AC-5:** The system tray uses the Rafiq monochrome mark and retains existing
  tray interactions and adaptive behavior.
- **AC-6:** Light, dark, transparent, and small-size checks show readable,
  non-clipped artwork with adequate contrast.
- **AC-7:** Repository searches find no shipped default Tauri logo assets or
  active references remaining.
- **AC-8:** Existing frontend, Rust, formatting, linting, and build checks pass;
  no new logic-bearing code is left without appropriate tests.
- **AC-9:** Asset provenance and usage guidance are documented.

## Out of Scope

- A full redesign of the application's layout, color tokens, typography, or
  navigation.
- New marketing, website, social-media, or app-store campaign artwork.
- Animated logos, splash animations, or onboarding redesign.
- Changes to tray behavior, menu wording, scheduler behavior, or notification
  logic.
- Remote logo loading or user-configurable themes.
- Replacing product content or adding additional language-specific logo lockups
  beyond the agreed Latin-first/Arabic-accent identity.
