# Rafiq brand assets

The canonical Rafiq identity is an interlocking geometric companion mark with
the Latin-first `Rafiq` wordmark and supporting `رفيق` accent. The two links
represent a steady companion without relying on a literal crescent or star.

## Asset map

| Asset                       | Intended use                                                 |
| --------------------------- | ------------------------------------------------------------ |
| `rafiq-mark.svg`            | Full-colour transparent symbol for the web shell and favicon |
| `rafiq-mark-on-dark.svg`    | Higher-contrast symbol for deep ink surfaces                 |
| `rafiq-mark-on-light.svg`   | Higher-contrast symbol for pale surfaces                     |
| `rafiq-mark-mono.svg`       | Single-colour source for tray/template contexts              |
| `rafiq-lockup.svg`          | Full lockup on light or neutral surfaces                     |
| `rafiq-lockup-on-dark.svg`  | Full lockup on deep ink surfaces                             |
| `rafiq-lockup-on-light.svg` | Full lockup on pale surfaces                                 |

The symbol is the source for packaged desktop icons. The full lockups are
presentational assets and are not used for small app or tray icons.

## Usage rules

- Keep the symbol's square proportions and leave clear space of at least 1/8
  of its rendered width on every side.
- Use the monochrome mark for system trays; do not substitute the full lockup
  at tray size.
- Keep the mark away from Quranic text and other sacred-content typography.
- Use the bundled Source Serif 4 and Noto Naskh Arabic/Amiri families when the
  lockup is rendered as text in a UI. The packaged icon set uses the symbol
  only, so it has no font dependency.

## Provenance and licensing

- The Rafiq SVG mark and lockup sources are product-authored artwork kept in
  this repository; no remote artwork or runtime asset dependency is required.
- Packaged desktop icons are generated from `rafiq-mark.svg` with the local
  Tauri CLI. The tray PNG is generated from `rafiq-mark-mono.svg`. Regenerate
  derived files from those canonical sources rather than editing them directly.
- Lockup typography uses the bundled Fontsource packages
  `@fontsource-variable/source-serif-4`, `@fontsource/noto-naskh-arabic`, and
  `@fontsource/amiri` (version 5.3.0 in the current lockfile). Their package
  metadata declares the SIL Open Font License 1.1; retain the corresponding
  notices when redistributing the fonts.

## Regenerating Tauri icons

From the repository root, regenerate the platform icon set with the local
Tauri CLI:

```text
pnpm tauri icon src/assets/brand/rafiq-mark.svg -o src-tauri/icons
```

Do not edit generated platform files by hand; update the canonical SVG first.
