# Phase 1 Verification — Gate foundation

- Track: `20261205-accessibility-audit`
- Phase: 1 — Gate foundation
- Date: 2026-12-05
- Branch: `chore/20261205-accessibility-audit`
- Base commit: `b6b2765c2a00f25f113dd22e7a3955ae54375c68`
- Head commit: task commits on top of the base (listed below); no primary state commit yet
- Result: **blocked (awaiting re-run)** — the primary's aggregate `pnpm test:a11y` run
  reported one real structural defect (`aria-valid-attr-value`, critical, on
  `#onboarding-city-search`), now fixed in `src/components/location-picker.tsx`, plus
  transition/disabled-state color-contrast artifacts that were non-deterministic. Scan
  settling is now deterministic (reduced motion, CSS animation/transition freeze, two frames)
  and the method step waits for its buttons to be enabled. The primary must re-run
  `pnpm test:a11y` to confirm exit 0; this agent was instructed not to run it.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Dependencies | `pnpm install --lockfile-only` (temporary `latest` specifiers) | 0 | Resolved currently published versions: `@axe-core/playwright` 4.14.1, `axe-core` 4.14.1. |
| Dependencies | `pnpm install --lockfile-only` (exact pins) | 0 | Lockfile importer now records `specifier: 4.14.1` for both packages; no runtime deps added. |
| Dependencies | `pnpm install --frozen-lockfile` | 0 | Installed only the two new dev packages (+2); lockfile passes supply-chain policies (598 entries). |
| Static | lefthook `pre-commit` on task commits (Biome + `tsc`) | 0 | Both checks passed for the staged TS/code files (hooks reported `✔️ biome`, `✔️ tsc`). Full `pnpm check:ui` is outside this phase's shell scope and is left to CI. Types were also checked against installed `axe.d.ts` and `@axe-core/playwright/dist/index.d.ts`. |
| Gate | `pnpm test:a11y` (agent attempt) | denied (null) | `Permission denied: shell` — see blocker in the phase report. |
| Gate | `pnpm test:a11y` (primary run, pre-fix) | 1 | Failed as designed: `serious: target-size -> button[aria-label="Go to slide 2"], button[aria-label="Go to slide 3"]` on the welcome step. Fixed in commit `426200f`. |
| Gate | `pnpm test:a11y` (primary aggregate run, pre-ARIA-fix) | 1 | All four steps reported: `location` had `aria-valid-attr-value` (critical) on `#onboarding-city-search`; other steps showed intermittent color-contrast artifacts. |
| Probe | primary's throwaway settled scan (deleted) | n/a | With motion/animations disabled and method buttons enabled: `welcome: []`, `language: []`, `location: [aria-valid-attr-value critical #onboarding-city-search]`, `method-enabled: []`. This is the baseline below. |
| Static | `pnpm exec tsc --noEmit` | 0 | No type errors after the settle, ARIA and method-wait changes. |
| Static | `pnpm check` (Biome) | 0 | 191 files checked, no fixes applied. |
| Gate | `pnpm test:a11y` (primary re-run) | pending | Must be run by the primary after the ARIA fix and deterministic settling; expected exit 0 with all four step scans reported. |
| Git | `git status --short`, `git diff --stat`, `git rev-parse --short HEAD` | 0 | Confirmed only the Touch files plus this evidence file; working tree clean after each task commit. |

## Acceptance criteria (Phase 1 scope)

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `pnpm test:a11y` exits 0 with zero serious/critical findings on the wired surface (en). | `expectNoBlockingViolations` in `e2e/helpers/a11y.ts`; onboarding spec asserts once after all four step scans. `target-size` fixed (`426200f`), dangling `aria-controls` fixed (`location-picker.tsx`), scans made deterministic; exit 0 pending the primary's re-run. | partial / blocked |
| AC-5 | Document `lang` matches the active locale during the audit. | `onboarding.a11y.spec.ts` asserts `html[lang="en"]` for the en-only Phase 1 gate. The `id` matrix is explicitly Phase 3 (P3.T1.3). | partial (en only) |
| AC-6 | CI job runs on pull requests and main pushes and is required alongside existing checks. | New `accessibility` job in `.github/workflows/ci.yml` inherits the workflow's `push: main` + `pull_request` triggers and `contents: read` permission; it is a normal job with no `if:` guard. | done (config) |
| AC-7 | Gate fails on a violation (rule id + targets in the message). | Proven by the primary's pre-fix run: the gate failed with `serious: target-size -> button[aria-label="Go to slide 2"], button[aria-label="Go to slide 3"]`. `expectNoBlockingViolations` filters `serious`/`critical`, prefixes the step, and formats `impact: id -> targets`. | done |

Other implementation criteria, verified by inspection:

- FR-1 / NFR-5: axe scans use tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`;
  both packages are exact pins (`4.14.1`) and live in `devDependencies`.
- NFR-2: no runtime dependency added; lockfile diff touches only the two dev packages.
- FR-8 / NFR-1: `pnpm test:a11y` entry point added; CI job is `ubuntu-latest`, mirrors the
  pnpm/Node 22 cache setup and `npx playwright install --with-deps chromium` from the E2E job.
  Expected wall clock **< 3 minutes**. The job's `timeout-minutes: 10` is a generous CI budget,
  deliberately above that target; it does not add a Playwright timeout or hide a hang (the
  existing config `timeout: 30_000` was not changed).
- E2E isolation: the `chromium` project sets `testIgnore: '**/a11y/**'`; the `a11y` project
  (`testDir: './e2e/a11y'`) matches files only when invoked via `--project=a11y`, which is how
  `pnpm test:a11y` calls it. Unfiltered `pnpm e2e` therefore still runs exactly the existing
  12 specs.
- NFR-3 determinism: `waitForSettled` emulates `reducedMotion: 'reduce'`, injects a style that
  disables transitions/animations, polls the caller `Locator` and `aria-busy="true"`, then
  waits two `requestAnimationFrame`s before returning. No fixed sleeps. The method step also
  waits for `button[aria-pressed]` to be visible with none still `disabled`, so the query's
  loading state is never scanned.
- AC-7 evidence includes both real failures found by the primary's runs: `target-size` on the
  welcome dots and `aria-valid-attr-value` on `#onboarding-city-search`.

## Baseline violation inventory (onboarding)

The real settled-state baseline (from the primary's throwaway probe, which was deleted) is
four steps, with one genuine defect:

| Step | Impact | Rule id | Targets | Disposition |
| --- | --- | --- | --- | --- |
| welcome | — | none (`[]`) | — | Clean after `426200f` (24×24 px dot hit areas). |
| language | — | none (`[]`) | — | Clean once the page is settled. |
| location | critical (blocking) | `aria-valid-attr-value` | `#onboarding-city-search` | **Fixed**: `aria-controls` is now emitted only when the results container exists. |
| method (buttons enabled) | — | none (`[]`) | — | Clean; the spec now waits for `button[aria-pressed]` to be enabled before scanning. |

The earlier `color-contrast` findings on `language` and `method` were **not** real defects:
they appeared and disappeared depending on the frame the scan landed on (mid-transition) or
because the method buttons were still `disabled` while `methodQuery.isLoading`. `waitForSettled`
now freezes motion globally (`prefers-reduced-motion`, CSS transition/animation disable, two
animation frames) and the method step waits for the interactive state, so those artifacts are
gone from the baseline.

The welcome `target-size` finding from the first run was real and was fixed in `426200f`:
inactive dots were 8×8 px and the active pill only 8 px tall; each button now has a 24×24 px
hit area with the unchanged visual pill in an inner `aria-hidden` `<span>`. `aria-label`,
`aria-current`, click and arrow-key behaviour are unchanged.

`auditStep()` attaches the complete axe result for each step as
`test-results/<step>-violations.json` with `{ id, impact, targets }[]` for **every** impact
level (not only blocking ones). All four attachments are produced even when the gate assertion
fails. The primary should append the post-fix re-run exit code above before Phase 2 begins.

## Evidence paths

- `e2e/helpers/a11y.ts` — scan, gate and settle helpers.
- `e2e/a11y/onboarding.a11y.spec.ts` — en onboarding gate with per-step inventory attachments.
- `playwright.config.ts` — `a11y` project and default-project isolation.
- `package.json`, `pnpm-lock.yaml` — pinned dev deps and `test:a11y` script.
- `.github/workflows/ci.yml` — `accessibility` job.
- `src/components/onboarding/welcome-step.tsx` — fixed 24×24 px dot hit areas (deviation).
- `src/components/location-picker.tsx` — conditional `aria-controls` on the city search (deviation).

## Deviations

- No lockfile was hand-edited: versions were resolved with the permitted
  `pnpm install --lockfile-only` (temporarily using `latest`, then repinned to `4.14.1`), so
  the committed lockfile is pnpm-generated.
- The `a11y` project is gated on `--project=a11y` in `playwright.config.ts` because Playwright
  runs *all* registered projects for an unfiltered `pnpm e2e`. Without this guard the 3-OS E2E
  job would pick up the a11y spec, violating the "exactly the existing 12 specs" requirement.
- `src/components/onboarding/welcome-step.tsx` is outside the phase's `Touches`: required for
  the phase verification to pass; the finding is a real WCAG 2.2 AA failure the gate is meant
  to catch.
- `src/components/location-picker.tsx` is outside the phase's `Touches`: real ARIA defect the
  gate found; shared with Settings.

## Notes

- `@axe-core/playwright@4.14.1` bundles `axe-core@4.14.1`, so pinning both to the same version
  avoids a duplicate axe copy in the graph.
- `index.html` already hardcodes `<html lang="en">`; dynamic locale/`lang` syncing is Phase 3.
- No component test exists for `welcome-step` (grep under `src` found only its own definition
  and its import in `src/pages/onboarding.tsx`). No new assertion was added: the axe gate scans
  the welcome step directly and is what surfaced the `target-size` failure, so the fix is
  already covered by the gate; adding a duplicate unit assertion would be redundant.
- `expectNoBlockingViolations` gained an optional `step` label on findings so the aggregated
  assertion names the surface for each failure. All four scans complete before that single
  assertion; `waitForSettled`, the `lang` assertion and the default `en` locale are unchanged.
- `pnpm exec tsc --noEmit` and `pnpm check` (Biome) both exited 0 after the final changes;
  the agent did not run `pnpm test:a11y` in this round per instruction.
- No product or design decision was required. No timeouts were added that could mask a hang.

## Primary verification

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| Phase gate | `pnpm test:a11y` | 0 | 1 passed (6.5s); onboarding welcome/language/location/method scan clean |
| Full gate | `pnpm verify` | 0 | check:versions, check:ui, test (44 files/439), test:audit, diff-coverage, native-smoke, check:rust, schema-compat, cargo test --workspace (260 core + 162 app) all passed |

Independent checks by the primary: `git status --porcelain` empty; diff
`b6b2765..HEAD` is the six Touched files plus `verification/phase-1.md` and the
two accepted deviations (`welcome-step.tsx`, `location-picker.tsx`).

Accepted deviations: both are real WCAG/ARIA defects the gate existed to find —
the 8x8 px carousel dots (2.5.8 target size) and the dangling `aria-controls`
on the shared city search. Rework rounds: 2 of 2.

Baseline recorded for later phases: settling the page (reduced motion, no
transitions, two frames) removed all transition-state contrast noise; only the
location `aria-valid-attr-value` finding was real.
