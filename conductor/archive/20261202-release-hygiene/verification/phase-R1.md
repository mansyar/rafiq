# Phase R1 Evidence: Review Fixes

- **Track:** `20261202-release-hygiene`
- **Phase:** R1 (review fixes)
- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-hygiene`
- **Range:** `df6c4e1..HEAD`

## Findings addressed

| Finding | Severity | Fix | Proof |
| --- | --- | --- | --- |
| F1: Rowwad/Kemenag translations render dangling `[n]` / `n)` footnote markers | Medium | Replaced the `sahih` field with the public-domain Abdullah Yusuf Ali edition (`en.yusufali`) and the `kemenag` field with the public-domain Indonesian Kemenag edition (`id.indonesian`). The generator now rejects any translation containing `[n]` or `n)` markers. | `node -e` scan over all 6,236 ayahs: `{ surahs: 114, ayahs: 6236, brackets: 0, parens: 0, empty: 0 }`. |
| F2: Attribution conditions were not shipped in the application | Medium | Added `src/components/attribution-section.tsx`, which imports the canonical root `ATTRIBUTION.md` with Vite `?raw` and renders it under **Settings → Licensing and attribution**. | `src/components/attribution-section.test.tsx` asserts the shipped text contains Tanzil, Abdullah Yusuf Ali, ClearQuran, and the Ministry of Religious Affairs. |
| F3: Live docs still named the deleted `tauri.release.json` | Low | Updated `conductor/tech-stack.md` and `conductor/product.md` to say release builds use the tracked base config and development uses `tauri.dev.json`. | `rg 'tauri\.release\.json' conductor` returns only historical track evidence/spec text, no live guidance. |
| F4: `tauri:dev` was only string-checked | Low | Added a config test for the exact `package.json` mapping and launched it once. | `tauri-config.test.ts` asserts `tauri:dev` is `tauri dev --config src-tauri/tauri.dev.json`; launch log shows `$ tauri dev --config src-tauri/tauri.dev.json`, Vite on 1420, `Running target\debug\rafiq.exe`. |
| F5: CSP test omitted `media-src` / `img-src` | Low | Added production assertions requiring both directives to allow `'self'`, `asset:`, and `http://asset.localhost`. | `src/lib/tauri-config.test.ts` passed in the targeted run and in `pnpm verify`. |
| F6: Historical changelog named Saheeh International | Low | Added an Unreleased Fixed note explaining that the historical entries describe the editions shipped then and the current `sahih` slot carries Yusuf Ali. | `CHANGELOG.md` Unreleased Fixed section. |

## Translation editions

| Field | Edition | Basis |
| --- | --- | --- |
| `sahih` | Abdullah Yusuf Ali, *The Holy Qur'an* (1934), `en.yusufali` via alquran.cloud | Public domain (translator died 1953; life-plus-70 and US public domain). Credit retained for provenance. |
| `clear` | Talal Itani, ClearQuran.com, `en.itani` via alquran.cloud | CC BY-ND 4.0 plus ClearQuran's additional reformatting permission; wording unchanged, credit shipped in-app. |
| `kemenag` | Indonesian Ministry of Religious Affairs, `id.indonesian` via alquran.cloud | Government of Indonesia publication distributed free of charge; Law 28/2014 Article 43(b) excludes government publication/distribution from infringement unless expressly protected. |

The internal JSON keys remain `sahih`, `clear`, and `kemenag` to avoid schema, IPC, and persistence churn. Visible labels are now `Yusuf Ali`, `The Clear Quran`, and `Kemenag` in both EN and ID.

## Commands and results

### Dataset regeneration

```text
node scripts/generate-quran.mjs
Fetching https://api.alquran.cloud/v1/quran/quran-uthmani ...
Fetching https://api.alquran.cloud/v1/quran/en.yusufali ...
Fetching https://api.alquran.cloud/v1/quran/en.itani ...
Fetching https://api.alquran.cloud/v1/quran/id.indonesian ...
Wrote ...\quran.json: 114 surahs, 6236 ayahs, 4531315 bytes
Wrote ...\ATTRIBUTION.md
```

Dataset scan:

```text
{ surahs: 114, ayahs: 6236, brackets: 0, parens: 0, empty: 0 }
```

First ayah:

```json
{
  "number": 1,
  "arabic": "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ",
  "sahih": "In the name of Allah, Most Gracious, Most Merciful.",
  "clear": "In the name of God, the Gracious, the Merciful.",
  "kemenag": "Dengan menyebut nama Allah Yang Maha Pemurah lagi Maha Penyayang."
}
```

### Targeted tests

```text
pnpm exec vitest run src/components/attribution-section.test.tsx src/lib/tauri-config.test.ts
Test Files  2 passed (2)
     Tests  7 passed (7)
```

### Phase gate

```text
pnpm verify
```

Exit code: **0**

- Biome: 147 files checked; one pre-existing warning at `e2e/recitation.spec.ts:285` (`noUnusedFunctionParameters`), outside this change.
- `tsc --noEmit`: clean.
- Vitest: **33 files / 286 tests passed**.
- `cargo fmt --all --check`: clean.
- Clippy `--workspace --all-targets --all-features -- -D warnings`: clean.
- `cargo test --workspace`: **300 passed, 0 failed** (121 app + 0 main + 6 integration + 173 rafiq-core + 0 doctests).
- Quran dataset tests still assert 114 surahs and 6,236 ayahs.

### Development launch

Log: `.conductor/evidence/phase-R1-tauri-dev.log`

```text
$ tauri dev --config src-tauri/tauri.dev.json
     Running BeforeDevCommand (`pnpm dev`)
$ vite
VITE v8.2.1 ready in 746 ms
Local: http://localhost:1420/
     Running DevCommand (`cargo run --no-default-features --color always --`)
        Info Watching ...src-tauri for changes...
        Info Watching ...crates\rafiq-core for changes...
   Compiling rafiq v1.2.0 (...\src-tauri)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 10.21s
     Running `target\debug\rafiq.exe`
```

The launched process tree was terminated after the proof; port 1420 was confirmed free (`PORT1420=False`).

## Files changed

- `ATTRIBUTION.md` — replaced the Rowwad/QuranEnc section with Yusuf Ali, Clear Quran, and Kemenag terms and credits.
- `scripts/generate-quran.mjs` — fetch `en.yusufali` and `id.indonesian`; reject dangling footnote markers; pointer text updated.
- `src-tauri/assets/quran/quran.json` — regenerated.
- `src-tauri/assets/quran/ATTRIBUTION.md` — regenerated pointer.
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json` — visible label and settings strings.
- `src/components/attribution-section.tsx`, `.test.tsx` — in-app canonical credits.
- `src/pages/settings.tsx` — renders the credits section.
- `src/lib/tauri-config.test.ts` — media/img CSP assertions and `tauri:dev` mapping.
- `conductor/tech-stack.md`, `conductor/product.md` — removed live release-overlay references.
- `CHANGELOG.md` — edition and historical-note updates.

## Deviations

- The plan named `attribution-panel.tsx`; the implemented files are `attribution-section.tsx` and `attribution-section.test.tsx`. Names were aligned to the existing Settings section structure, and the plan Touches list was corrected.
- The `sahih` and `kemenag` editions changed from QuranEnc to public-domain alquran.cloud editions to remove dangling markers and make the redistribution basis unconditional. This is a deliberate content replacement, not a schema change.
- Exact signed packaging remains an interactive-key exception; Phase 4's unsigned packaged CSP smoke is unchanged.

## Primary verification

The primary ran the full phase gate above at the final code head: `pnpm verify` exited **0**, with 286 Vitest tests and 300 Rust tests, and the dataset scan proved 114 surahs, 6,236 ayahs, and zero dangling footnote markers. The `pnpm tauri:dev` launch used `src-tauri/tauri.dev.json` and reached `Running target\debug\rafiq.exe`.
