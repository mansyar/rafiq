# Phase 4 Verification — UI Foundation (Shell, Theme, i18n, Command Palette, Accessibility)

- Track: 20270101-blood-experimental-rewrite
- Phase: 4 — UI Foundation
- Date: 2027-01-01
- Branch: refactor/20270101-blood-experimental-rewrite
- Base commit: 4cc3f88261e78c205455c10d03206189b62ca893
- Head commit: f004b84817a0951f01b7b06d39c7e921a7546bcf

## Commits

| SHA | Subject | Tasks |
| --- | --- | --- |
| ff339cfcd6dd00dd7c3e6b9b42ed5742308a88b2 | feat(ui): add theme tokens, RTL text, and responsive shell navigation | P4.T1, P4.T2 |
| b0d0ded481b1f76a28b0cbec64faa99735bff244 | feat(i18n): add typed EN/ID shell catalogs with parity tests | P4.T3 |
| f004b84817a0951f01b7b06d39c7e921a7546bcf | feat(ui): add command palette, shortcut policy, and accessibility helpers | P4.T4, P4.T5 |

## Verification

| Command | Exit code | Summary |
| --- | --- | --- |
| `cd blood && blood check && blood lint && blood test` | 0 | check: `ok: check`; lint: advice only (pre-existing baseline across content/domain/platform/store, plus one new advice `bool_param_flag` for `rafiq.ui.a11y.shortcut_suppressed`); test: `ok listed=0 picked=128 executed=39 passed=128 failed=0 skipped=0 refused=0 cached=89` |

43 new tests in this phase (128 picked total, up from 85): shell 17, palette 8, a11y 5, theme 4, text 4, i18n 5.

## Acceptance criteria

| Criterion | Evidence |
| --- | --- |
| AC-5: headless Scene/FakeShell renders every screen in en and id | `blood/ui/harness.blood` (`ui.Scene` + `ui.FakeShell` + `ui.OutlineText`); shell tests render all 8 screens in both locales and assert visible headings |
| AC-5: controls activate and navigate all screens | Pointer-activation test through nav ids; palette navigation tests incl. reaching Onboarding |
| AC-5: palette reaches every screen; question-mark sheet opens | `blood/ui/palette.blood` screen commands cover all 8 screens + shortcuts; shell tests for Ctrl/Cmd+K, `?` sheet, palette jump `2:255` |
| AC-5: Escape closes transients and returns focus | Shell tests assert focus restored to current route nav target after Escape on palette and shortcut sheet |
| AC-5: shortcuts ignored during text entry / IME | Shell test with `text_editing` and `ime_composing` set; `a11y.shortcut_suppressed` truth-table test |
| AC-5: Arabic RTL metadata/offsets | `blood/ui/text.blood`: `direction_for`/`text_align_for`/`locale_tag_for` + `arabic_style` (Style.direction RightToLeft, right align); text tests over Arabic codepoint ranges |
| AC-5: en/id identical key sets | Typed `Catalog` struct shared by `blood/i18n/en.blood` and `blood/i18n/id.blood`; parity test asserts identical ordered keys and non-empty values |
| FR-13: no silent destructive actions | Palette catalog has no destructive commands (`is_destructive` always false; test asserts); prayer logging is additive via a bit mask, logged prayers drop out of log commands |
| FR-14: no missing user-visible strings | All shell strings flow through `rafiq.ui.i18n.lookup` / typed catalog fields; unknown keys return the key itself and are covered by test |
| NFR-6: offline, no blocking startup work | Shell is pure in-memory state (`AppState` holds settings/catalog values, no Db handle, no network); harness renders instantly headless |

## Design notes

- `blood/ui/shell.blood`: `Screen` enum (Onboarding, Today, QuranList, QuranReader, QuranBookmarks, Log, Calendar, Settings), `AppState`, `Msg`, free-function `draw_app`/`on_app` plus `impl ui.App<Msg>`; responsive sidebar at >=720pt viewport width, compact header below; global `View.key` bindings for Ctrl/Cmd+K, `?`, Escape, and palette navigation keys. Shortcut suppression lives in `apply_msg` because modified chords can still reach `View.key` while a field is focused on 0.0.26.
- `blood/ui/theme.blood`: `Palette` built on `ui.Theme.dark()/light()` slots plus Rafiq gold / emerald / ink tokens from the baseline CSS identity; `ui.kit.switch` used for settings placeholder toggles. Kit theme passed as inferred `.Dark`/`.Light` literals (see deviations).
- `blood/ui/text.blood`: direction-aware text. `ui.Font` has no direction field in 0.0.26, so Arabic runs use `ui.Style.direction = RightToLeft` + right `TextAlign` + `View.describe_locale("ar")` metadata.
- `blood/ui/i18n.blood` + `blood/i18n/{en,id}.blood`: typed catalogs (51 keys) with `catalog_for`, `lookup(locale, key)`, `catalog_keys`, `catalog_entries`, `has_key`; locale normalization reuses `rafiq.domain.normalize_language`.
- `blood/ui/palette.blood`: pure command model — screen commands, additive prayer-log commands for unlogged prayers only, exact `surah:ayah` jump parsing (surah 1..=114, ayah 1..=286), token + subsequence query matching, wrapping cursor movement.
- `blood/ui/a11y.blood`: shortcut suppression policy, focus-trap cycling over tab orders, stable nav focus ids. Accessible names come from visible button labels; headings tagged via `describe_heading`.
- `blood/ui/harness.blood`: headless test harness wrapping `ui.Scene`/`ui.FakeShell`/`ui.OutlineText` with `render`, `dispatch`, `press_key`, `send_input`, `activate`, `focus`, `speak`, `node_exists`, `focused_id`, `decl_count`.

## Deviations

- Test files `blood/ui/*_tests.blood` and `blood/i18n/*_tests.blood` were created; the brief expects them by convention (they are the headless tests P4.T1–P4.T5 require). No other files outside `Touches` were modified; `blood/package.blood` and lockfile untouched.
- `ui.tokens.Theme` is not directly nameable from the `rafiq` package at 0.0.26 (`undeclared_dep`: not in `package.blood` deps), so the planned `kit_theme` helper was dropped from `theme.blood` and `.Dark`/`.Light` literals are passed at `ui.kit` call sites instead. No manifest change was made.
- `ui.desktop` was not added: native C emit fails on this Windows host at 0.0.26 (per brief/research), so the real window entry point remains for a later phase; this phase proves rendering headless only.

## Notes — Arabic text-stack findings and ui 0.0.26 API gaps

- Arabic shaping/bidi: on installed 0.0.26, `ui.Font` has no direction field and `Font.aligned` exposes alignment only. RTL is therefore expressed via `Style.direction`, right text alignment, and `describe_locale("ar")` a11y metadata. Glyph shaping width/offsets in the headless `OutlineText` backend are not validated beyond codepoint detection (ranges U+0600–U+06FF, U+0750–U+077F, U+08A0–U+08FF, U+FB50–U+FDFF, U+FE70–U+FEFF, U+1EE00–U+1EEFF); real shaping must be re-validated on the platform text backend when the native entry lands.
- `View.key` ordering (0.0.26): focused `on_key`, then `on_input`, then admitted field typing/editing keys, then `View.key`, then toolkit defaults. Unmodified typing is field-claimed first, but Ctrl/Cmd chords still reach `View.key` with a focused field — hence app-level suppression in `apply_msg` (tested).
- `ui.Style` struct-literal construction from an external package works at 0.0.26 (README counter example and `blood check` both pass), despite most fields not being marked `pub`; there is no `with_direction` builder.
- `View.describe_locale` exists and tags the spoken label locale; `Cmds.focus` effects applied during `dispatch_with` are visible immediately (`w.eph.focus`), which the focus-restore tests rely on.
- Plain structs/enums satisfy the `Clone`/`Storable` bounds of the free-function harness forms without derives (mirrors ui's own `BatchState` test); `Msg`/`AppState` carry no derives.
- Lint: all new-file warnings (`clone_in_loop`, `assertless_test`) were fixed in code; the one remaining new finding is advice-level (`bool_param_flag` on `shortcut_suppressed`), consistent with the pre-existing advice baseline. No `blood-lint.json` allows were added.

## Primary verification

Date: 2027-01-01
Base: 4cc3f88261e78c205455c10d03206189b62ca893

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | advice only (pre-existing baseline plus one new `bool_param_flag` advice on `rafiq.ui.a11y.shortcut_suppressed`); no warnings |
| unit | `cd blood && blood test` | 0 | listed=0 picked=128 executed=38 passed=128 failed=0 skipped=0 refused=0 cached=90 |

Review notes: Diff vs base is 15 files plus evidence, all under blood/i18n/**, blood/ui/**, and the phase evidence file. Outside-Touches files are the six new `blood/ui/*_tests.blood` test modules expected by the brief. Squash guard allowed. Phase 4 slice accepted; full AC-5 coverage of all screens remains in later screen phases.

