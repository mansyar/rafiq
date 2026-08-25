# Rafiq brand assets

The canonical Rafiq identity is an interlocking geometric companion mark with
the Latin-first `Rafiq` wordmark and supporting `رفيق` accent. The two links
represent a steady companion without relying on a literal crescent or star.

## Asset map

| Asset | Intended use |
| --- | --- |
| `rafiq-mark.svg` | Full-colour transparent symbol for the web shell and favicon |
| `rafiq-mark-on-dark.svg` | Higher-contrast symbol for deep ink surfaces |
| `rafiq-mark-on-light.svg` | Higher-contrast symbol for pale surfaces |
| `rafiq-mark-mono.svg` | Single-colour source for tray/template contexts |
| `rafiq-lockup.svg` | Full lockup on light or neutral surfaces |
| `rafiq-lockup-on-dark.svg` | Full lockup on deep ink surfaces |
| `rafiq-lockup-on-light.svg` | Full lockup on pale surfaces |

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

## Regenerating Tauri icons

From the repository root, regenerate the platform icon set with the local
Tauri CLI:

```text
pnpm tauri icon src/assets/brand/rafiq-mark.svg -o src-tauri/icons
```

Do not edit generated platform files by hand; update the canonical SVG first.
