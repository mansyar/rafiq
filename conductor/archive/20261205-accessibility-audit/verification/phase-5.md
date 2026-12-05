# Phase 5 verification — Regression guard, documentation, and full verification

Branch: `chore/20261205-accessibility-audit`
Phase base: `07d383e6c75a3e7eeed15eee97368efd5ab4e3a4`
Phase head: `062b762` (new guard spec)
Verification date: 2026-12-05

## 1. Command table

| Command | Exit code | Result / counts | Duration |
| --- | --- | --- | --- |
| `pnpm exec tsc --noEmit` | 0 | No output; clean | < 5 s |
| `pnpm check` | 0 | Biome check, 198 files, no fixes applied | 616 ms |
| `pnpm exec biome check e2e/a11y/guard.spec.ts` | — | **Denied** by sandbox (`permission.rejected: shell`); replaced with the allowed whole-repo `pnpm check`, which covers `e2e/**` per `biome.json` | n/a |
| `pnpm verify` | 0 | Full chain green (see breakdown below) | > 120 s (moved to background at the foreground timeout, then completed) |
| `pnpm exec playwright test` | — | **Denied** by sandbox (`permission.rejected: shell`) | n/a |
| `pnpm test:a11y` | — | **Denied** by sandbox (`permission.rejected: shell`) | n/a |
| `git diff --stat 89cfa0f..HEAD` | 0 | 35 files, 2506 insertions / 228 deletions across the whole track | n/a |
| `git diff --stat 07d383e..HEAD` | 0 | 1 file, 146 insertions (this phase only) | n/a |
| `git diff --name-only 89cfa0f..HEAD -- src-tauri` | 0 | Empty — no Rust file changed in the track | n/a |

`pnpm verify` breakdown (all steps exit 0):

- `check:versions` — `{"package":"1.5.0","tauri":"1.5.0","app":"1.5.0","core":"1.5.0","lock":["1.5.0","1.5.0"],"ok":true}`
- `check:ui` — `pnpm check` (198 files) + `pnpm exec tsc --noEmit` (clean)
- `test` — Vitest: **47 files passed, 474 tests passed, 0 failed**, 49.81 s
- `test:audit` — Node test: **29 tests, 0 failed**, 493 ms
- `test:diff-coverage` — Node test: **21 tests, 0 failed**, 947 ms
- `test:native-smoke` — Node test: **23 tests, 0 failed**, 1.71 s
- `test:schema-compat` — Node test: **13 tests, 0 failed**, 480 ms
- `check:rust` — `cargo fmt --all --check` + `cargo clippy --workspace --all-targets --all-features -- -D warnings` (finished clean)
- `cargo test --workspace` — rafiq lib **169 passed**, main 0, storage **6 passed**, rafiq_core **260 passed**, doc-tests 0; **435 Rust tests passed, 0 failed**

No load-sensitive failures were observed (`quran-asset.test.ts`, `quran-reader.test.tsx`,
`settings.test.tsx` all passed inside the green Vitest run).

## 2. AC table

| Requirement | Proof |
| --- | --- |
| FR-9 | `e2e/a11y/guard.spec.ts`: `requireViolation(injected, 'button-name')`, `requireViolation(injected, 'color-contrast')`, `expect(async () => expectNoBlockingViolations(injected)).rejects.toThrow(/Blocking accessibility violations/)`, then `removeInjectedNodes(page)` and `expectNoBlockingViolations(await scanPage(page))`. **Written, not executed** — Playwright denied (see §6). |
| FR-10 | **Blocked.** `conductor/tech-stack.md` and `conductor/product-guidelines.md` edits were denied by the sandbox; no documentation lines were added (see §4 and §6). |
| AC-7 | Same guard spec: a deliberate empty `<button>` and a low-contrast `<p>` fail the gate; after removal the re-scan calls `expectNoBlockingViolations` and passes. **Written, not executed.** |
| NFR-3 | Gate helper unchanged: `waitForSettled` uses `emulateMedia({ reducedMotion: 'reduce' })`, disables transitions/animations via `addStyleTag`, `expect.poll` on `[aria-busy="true"]`, and two `requestAnimationFrame` paints — no sleeps. The guard spec reuses it unchanged and adds no timing waits. |
| NFR-7 | `git diff 89cfa0f..HEAD -- src-tauri` is empty; `package.json` adds only the `test:a11y` script and two `devDependencies` (`@axe-core/playwright`, `axe-core`, both `4.14.1`); `src-tauri/src/commands.rs:156` still declares `const EXPECTED_COMMANDS: [&str; 51]`, and the contract test passed inside `pnpm verify`. |
| AC-8 (adjacent) | `pnpm verify` exit 0. Full Playwright suite **unverified** — command denied. |
| AC-10 (adjacent) | **Blocked** with FR-10. |

## 3. Guard table

All impacts below come from the local axe-core 4.14.1 rule metadata in
`node_modules/axe-core/axe.js` and the injection recipes in the phase brief. They were
**not observed by running the spec**: `pnpm test:a11y` and `pnpm exec playwright test`
were denied. The spec attaches its real findings as `injected-violations`,
`moderate-violations`, `clean-violations` and `moderate-clean-violations` so the first
executed run will expose the observed ids/impacts.

| Injected node (runtime `page.evaluate`, appended to the live DOM) | Rule id | Impact (static metadata) | Verdict |
| --- | --- | --- | --- |
| `<button></button>` inside `<main>` | `button-name` | `critical` declared in axe 4.14.1; spec accepts `serious` or `critical` because the brief records both | Blocking |
| `<p style="color:#aaa;background:#fff">…</p>` inside `<main>` | `color-contrast` | `serious` | Blocking |
| Bare `<p>` on `document.body` (brief's `region` sample) | `region` | `moderate`, tags `cat.keyboard`/`best-practice` — **excluded** by `scanPage`'s `withTags(WCAG_TAGS)`, so `scanPage` does not report it; injected for fidelity to the brief but not asserted | Reported by axe's default rule set only, not selected by this gate |
| Two `<label for="a11y-guard-field">` + one `<input id="a11y-guard-field">` inside `<main>` | `form-field-multiple-labels` | `moderate`, tags include `wcag2a` → reported by `scanPage` | Reported only: plain `await expectNoBlockingViolations([moderate])` passes |
| Same finding cloned with `impact: 'serious'` | `form-field-multiple-labels` | `serious` | Blocking: `expect(async () => expectNoBlockingViolations([serious])).rejects.toThrow(/Blocking accessibility violations/)` |

After `removeInjectedNodes(page)`, both re-scans call `expectNoBlockingViolations(clean)`
and assert the injected rule ids are gone. No `disableRules`, threshold change,
viewport reduction, `.skip` or loosened selector was introduced.

## 4. Documentation diff summary

**No documentation was added — both edits were denied by the sandbox.** The intended
sections and exact headings are recorded so the primary can apply them:

| File | Intended heading / note | Content | Status |
| --- | --- | --- | --- |
| `conductor/tech-stack.md` | `> **Note (2026-12-05):** Track \`20261205-accessibility-audit\` adds the axe gate.` (in the `## Testing` section, after the 2026-12-03 prayer-preferences note) | `pnpm test:a11y` / `a11y` project isolation; axe-core 4.14.1 via `@axe-core/playwright` 4.14.1 default rules under WCAG 2.2 A/AA tags, no `disableRules`; serious/critical block, moderate/minor attached only; `en` + `id` locale matrix via `runLocaleMatrix`; CI job `Accessibility (axe, Chromium)` on `ubuntu-latest`; `e2e/helpers/a11y.ts` API and the five steps to add a screen; `e2e/a11y/guard.spec.ts` proves non-vacuity | **Blocked** (`edit` permission denied) |
| `conductor/product-guidelines.md` | `## Accessibility` (before `## What We Won't Do`) | New features need visible-text accessible names (no name-replacing `aria-label`), keyboard reachability with visible focus, Escape closing transients and restoring focus, `lang="ar"` + `dir="rtl"` with `en`/`id` parity; the gate does not cover real screen-reader sessions, native window chrome or the tray | **Blocked** (`edit` permission denied) |

Note: the workflow's actual job name is `Accessibility (axe, Chromium)` (workflow id
`accessibility`) on `ubuntu-latest`, running `pnpm test:a11y` with `CI: "true"` and
`TAURI_E2E: "1"`. This is recorded here as evidence; CI runs the gate on the PR, and a
green CI job cannot be produced from this sandbox.

## 5. P5.T3.2 check table

| Check | Evidence | Result |
| --- | --- | --- |
| No new runtime dependency | `git diff 89cfa0f..HEAD -- package.json pnpm-lock.yaml`: only `test:a11y` script plus `@axe-core/playwright@4.14.1` and `axe-core@4.14.1` in `devDependencies` (and their lock entries); `dependencies` untouched | Pass |
| No Rust change | `git diff --name-only 89cfa0f..HEAD -- src-tauri` returns nothing | Pass |
| IPC contract still 51 | `src-tauri/src/commands.rs:156` — `const EXPECTED_COMMANDS: [&str; 51]`; `commands::contract_tests::registration_list_matches_the_command_contract` passed in `pnpm verify` | Pass |

## 6. Unverified items, stated plainly

1. **Full Playwright suite** — `pnpm exec playwright test` denied by the sandbox. Not run.
2. **Axe gate** — `pnpm test:a11y` denied by the sandbox. Not run.
3. **Guard spec assertions** — no runtime observation of violation ids or impacts; the
   spec has not been executed once. Assertions follow the brief's recipes and axe 4.14.1
   rule metadata. The first CI run will supply the observed values via the attached
   JSON findings; if an observed impact differs, the assertion must be corrected from
   that evidence rather than weakened.
4. **Moderate sample substitution** — the brief's `region` recipe is tagged
   `best-practice` in axe 4.14.1 and therefore excluded by `scanPage`'s WCAG tag filter.
   A WCAG-tagged `moderate` rule (`form-field-multiple-labels`) was used for the
   blocking-filter assertion; the bare paragraph is still injected.
5. **Documentation** — both `conductor/tech-stack.md` and `conductor/product-guidelines.md`
   edits were denied; FR-10 and AC-10 are unmet in this phase. The primary must apply
   the §4 content.
6. **CI green job** — not producible locally. The `.github/workflows/ci.yml` job
   `accessibility` / `Accessibility (axe, Chromium)` on `ubuntu-latest` is unchanged by
   this phase and will run `pnpm test:a11y` on the PR.

## Commits

- `062b762` — `test(a11y): guard the axe gate against injected violations`
## Primary verification

The executor's two documentation edits and every Playwright invocation were denied by its
sandbox, so the primary performed them. Its guard spec was also written without observation:
it asserted a `form-field-multiple-labels` moderate sample that axe 4.14.1 does not report.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm test:a11y` (executor's spec) | 1 | `1 failed, 10 passed` - `axe did not report form-field-multiple-labels: []` |
| `pnpm exec playwright test --project=a11y e2e/a11y/guard.spec.ts` (after the fix) | 0 | `2 passed (41.9s)` |
| `pnpm test:a11y` | 0 | **11 passed (2.4m)** |
| `pnpm exec playwright test` | 0 | **61 passed (3.4m)** - every existing spec, untouched |
| `pnpm verify` | 0 | full configured pipeline |

**Observed axe impacts** (probed on axe-core 4.14.1 with the gate's WCAG tag filter, not
taken from metadata): `button-name` -> serious, `color-contrast` -> serious,
`aria-valid-attr-value` -> critical, `meta-viewport` -> **moderate**. `region` produces
nothing at all because it is tagged best-practice, which is exactly why the gate's tag
filter cannot use it as the moderate sample.

**Guard fix applied:** the moderate sample is now a `<meta name="viewport"
content="user-scalable=no">` appended to the document head (`meta-viewport`, moderate,
WCAG 1.4.4); the bare `region` paragraph is still injected, with a comment recording that
best-practice findings never reach the filter. The assertion still proves the same rule at
`serious` blocks, and the no-disableRules/no-threshold-change rule held.

**Documentation written by the primary:**

- `conductor/tech-stack.md` - dated `2026-12-05` note under Testing: `pnpm test:a11y`, the
  isolated `a11y` project, axe-core 4.14.1 via `@axe-core/playwright` 4.14.1 with the
  default rule set and WCAG tag filter (no `disableRules`), serious/critical blocking with
  moderate/minor reported only, the en+id locale matrix, CI job `accessibility` /
  `Accessibility (axe, Chromium)` on `ubuntu-latest`, the helper API, and the steps to add
  a screen.
- `conductor/product-guidelines.md` - new `## Accessibility Expectations` section: names
  from visible text (never an `aria-label` overriding them), keyboard reachability with a
  visible indicator, Escape closes transients and returns focus (including mid-action),
  Arabic `lang`/`dir` with en/id parity, plus an explicit "not covered" list (real
  screen-reader sessions, native chrome and tray, OS-level high-contrast/zoom).

**P5.T3.2 checks:** no runtime dependency (`@axe-core/playwright` and `axe-core` are exact
`devDependencies` 4.14.1); no `src-tauri/**`, `crates/**` or `Cargo.lock` change anywhere in
the track range `89cfa0f..HEAD`; `src-tauri/src/commands.rs` still asserts
`EXPECTED_COMMANDS: [&str; 51]`.

**Unverified:** the CI accessibility job cannot be exercised locally; the workflow job is
recorded above and runs on the PR. `e2e/a11y/guard.spec.ts` runs in the `a11y` project, not
the chromium matrix, so the plain `pnpm exec playwright test` count stays 61.
