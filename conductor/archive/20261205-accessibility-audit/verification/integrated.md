# Integrated Verification — Accessibility Audit and Gate

Track: `20261205-accessibility-audit`
Branch: `chore/20261205-accessibility-audit`
Base: `main` @ `5fb7fe2` (verified ancestor)
Range under review: `5fb7fe2..ab159b7` — 40 files, +2901/−92
Date: 2026-12-05

## Phase checkpoints

| Phase | Goal | Checkpoint | Gate at acceptance |
| --- | --- | --- | --- |
| 1 | Gate foundation | `7527b39` | `pnpm test:a11y` 0 (1 passed) |
| 2 | Onboarding and prayer log audit | `8323de8` | `pnpm test:a11y` 0 (3 passed), `pnpm test` 469 |
| 3 | Quran reader, Arabic semantics, locale matrix | `cd89e7a` | `pnpm test:a11y` 0 (5 passed), `pnpm test` 474 |
| 4 | Keyboard and focus specs | `2457d8b` | `pnpm test:a11y` 0 (9 passed), `pnpm test` 474 |
| 5 | Regression guard, documentation, full verification | `1cd690b` | `pnpm test:a11y` 0 (11 passed), full Playwright 61 |

## Commands run on the integrated branch

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | versions, biome (197 files), tsc, 474 Vitest tests, 29+21+23+13 Node tests, fmt, clippy `-D warnings`, `cargo test --workspace` (435 Rust tests) |
| `pnpm test:a11y` | 0 | **11 passed (2.4m)** — onboarding, prayer log (populated + empty), Quran reader (loading + loaded), Arabic semantics, 4 keyboard cases, 2 guard cases, each in `en` and `id` |
| `pnpm exec playwright test` | 0 | **61 passed (3.4m)** — every pre-existing spec, untouched by the `a11y` project isolation |
| `pnpm audit:ci` | 0 | 0 cargo advisories, 0 pnpm advisories |
| `pnpm test:audit` | 0 | 29 tests |

## Acceptance criteria

| ID | Verdict | Evidence |
| --- | --- | --- |
| AC-1 | met | `pnpm test:a11y` 11 passed in `en`; onboarding/language/location/method, log populated+empty, reader loading+loaded, Arabic surfaces all attach `*-violations` JSON and assert once at the end |
| AC-2 | met | The same run iterates `AUDIT_LOCALES` through `runLocaleMatrix`, which fails if any locale is skipped; 11 tests cover both locales |
| AC-3 | met | `e2e/a11y/keyboard.spec.ts` four cases: `auditFocusTraversal` (Tab order + indicator on every control), `tabToNamedControl` (primary actions), `expectEscapeRestoresFocus` (log inline confirm, note dialogs, mid-action Escape). The gate failed twice on real defects before passing |
| AC-4 | met | `src/test/arabic-semantics.test.tsx` (258 lines) walks reader, list, bookmarks, daily reflection and calendar; `e2e/a11y/arabic.a11y.spec.ts` fails any Arabic node without `lang="ar"`/`dir="rtl"` across four pages (reflection, Quran list, calendar, bookmarks) in both locales; the five Arabic-bearing components are covered by the unit test |
| AC-5 | met | `src/i18n/index.ts` syncs `document.documentElement.lang` on init and `languageChanged`; every a11y spec asserts `html[lang]` equals the audited locale |
| AC-6 | **partial** | Job `accessibility` / **Accessibility (axe, Chromium)** exists in `.github/workflows/ci.yml`, `ubuntu-latest`, runs `pnpm test:a11y` on PRs and `main`. "Required" is a repository setting: `main` has no branch protection, so the check reports but cannot be enforced as required. See Overrides |
| AC-7 | met | `e2e/a11y/guard.spec.ts` injects an unnamed button + low-contrast paragraph and observes `button-name` serious and `color-contrast` serious, asserts `expectNoBlockingViolations` rejects, then removes them and asserts a clean rescan |
| AC-8 | met | `pnpm verify` 0 (474 Vitest) and full Playwright 61 passed |
| AC-9 | met | `pnpm audit:ci` 0 advisories; both axe packages are exact `devDependencies` 4.14.1, no runtime dependency added |
| AC-10 | met | `tech-stack.md` dated note (command, project isolation, rule set, threshold, locale matrix, job name, helper API, steps to add a screen) and `product-guidelines.md` `## Accessibility Expectations` (five expectations plus the explicit non-coverage list) |

## Real defects the gate found (why this track earned its place)

| Surface | Defect | Fix |
| --- | --- | --- |
| Onboarding carousel | 8×8 px dot hit areas — WCAG 2.2 2.5.8 target size, serious | 24×24 flex button with the visual pill inside an `aria-hidden` span |
| Location picker (onboarding + settings) | `aria-controls` pointed at a results container that renders only when there are results — critical dangling IDREF | conditional spread; `aria-controls` only when the container exists |
| Shared sidebar | Tagline and version text below 4.5:1 on the sidebar token | `text-sidebar-foreground/80`; no global token change |
| Quran reader | Ayah button's `aria-label` replaced the whole ayah text in the accessible name — WCAG 2.5.3 serious | `aria-label` removed, action appended as `sr-only` |
| Quran bookmarks | Surah-note button's name said "Add note for surah X" while its visible text said "Add surah note" | override removed, surah name as `sr-only` |
| Daily reflection card | Ayah link overrode its accessible name with `aria-label`, hiding the visible ayah — same 2.5.3 class | override removed; `e2e/today.spec.ts` re-scoped by the visible region |
| Recitation player | White on emerald-600 at 3.8:1 on the play and repeat controls — serious | emerald-700 / hover emerald-800 (5.5:1) |
| Reader, log, welcome dots, player | Controls with no `focus-visible` indicator | indicators added per component |
| Quran note dialog | Escape mid-save closed the dialog and lost focus | reused the proven `ConfirmDialog` pending/Tab-swallow contract |

Harness defects fixed along the way: non-deterministic scans during CSS transitions
(`waitForSettled` now emulates reduced motion, disables transitions, waits two rAFs), the
tauri-event `_unlisten` bridge, the `set_location` payload shape, and Chromium's consumed
Tab press after a step unmounts the focused control.

## Known limitations carried forward

- AC-6 "required check" is not enforceable: the repository has no branch protection on
  `main`. The job exists and runs; making it required is a GitHub settings change.
- `e2e/a11y/guard.spec.ts` lives in the `a11y` project, so the chromium matrix count stays
  61 and the guard runs in the accessibility job (present in `pnpm test:a11y`).
- `pnpm test` is load-sensitive in this repo (pre-existing): `quran-asset.test.ts`,
  `quran-reader.test.tsx` and `settings.test.tsx` can time out under heavy parallel load;
  each passes in isolation and the suite is 474/474 unloaded.
- Real screen-reader sessions, native chrome/tray and OS high-contrast/zoom remain manual
  checks, now written down in `product-guidelines.md`.
