# Phase R1 Verification - Review Fixes

- **Track:** `20261203-release-150`
- **Phase:** R1
- **Base:** `73b1715`
- **Result:** PASS
- **Checkpoint:** `df8f11f0ff4635f2aff4673147a759dea2fdef3f`
- **Gate:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`
- **Gate result:** exit 0

## Findings closed

- **F1 (High):** `.github/workflows/release.yml` now gives the extraction step
  `id: release_notes`, writes the extracted markdown to `$GITHUB_OUTPUT`, and
  passes `releaseBody: ${{ steps.release_notes.outputs.body }}` to
  `tauri-action@v1`. Updating the pre-created release no longer supplies an empty
  body. `scripts/release-workflow.test.mjs` asserts the step output, the
  `releaseBody` reference, the v1 action, removed-input absence, and the tag and
  signing-secret contract; it is wired into `pnpm test:audit`.
- **F2 (Low):** `verification/integrated.md` now labels AC-3 (i18n), AC-4
  (workflow/notes), AC-5 (gate/packaging), AC-6 (coverage), AC-7
  (registry/archive/PR merge), AC-8 (three-OS workflow), AC-9 (assets), and
  AC-10 (installer smoke) to the spec. `verification/phase-2.md` separates AC-5
  packaging from AC-6 coverage.
- **F3 (Low):** `conductor/tech-stack.md` now states that 1.5.0 moves to `v1`
  and its first tag validates the changed inputs and asset/`latest.json` naming.

## Gate evidence

| Layer | Result |
| --- | --- |
| Versions | six `1.5.0` values, `ok:true` |
| Biome / TypeScript | 179 files, 0 fixes; TypeScript clean |
| Vitest | 43 files / 429 tests |
| Audit guard | 28/28 tests, including 3 release-workflow tests |
| Coverage harness | 21/21 |
| Native-smoke harness | 23/23 |
| Schema-compat harness | 13/13 |
| Rust | fmt/clippy clean; 154 app + 0 main + 6 integration + 223 core |
| Advisories | 0 Cargo, 0 npm |
| Frontend build | one adhan asset, 2,465.16 kB |
| Playwright | 58/58 |
| Unsigned bundles | MSI 11.07 MiB; NSIS setup 8.52 MiB |
| Native smoke | `Rafiq v1.5.0`; v2 -> v4; IPC log/bookmark; restart read-back |

Native artifacts:
`.conductor/evidence/native-smoke-2026-12-03T13-32-04-762Z`.

`pnpm coverage:diff --base e15b968d5a911c470b4ff602ad7fe8aac538d9ca`
passed with “no coverage-relevant changes” (threshold 80%). The fix touches a
workflow, a test, package metadata, and documentation, not production source.

The release workflow parses as YAML (`python -c "import yaml..."` printed
`yaml-ok`).

## Commits

- `bc8dcb613e9a4e54b6b8d28bffb28d55a5020fd5` -
  `fix(release): preserve changelog notes when v1 action updates a release`
- `df8f11f0ff4635f2aff4673147a759dea2fdef3f` -
  `docs(conductor): correct release evidence traceability and v1 note`

## Manual exceptions

No new manual exception. The High defect is in the release workflow and cannot
be executed locally without pushing `v1.5.0`; it was verified by source
inspection against `tauri-action@v1` plus the guard test. Published-release
behavior remains Phase 4 evidence.
