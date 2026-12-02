# Integrated Verification: Release 1.3.0 - Trust

- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-130`
- **Base:** `fe60988`
- **Code HEAD verified:** `be79409`; packaging re-run at `19c2b18` with the tracked overlay
- **Evidence HEAD:** `64a8255`
- **Result:** passed for all pre-tag requirements

## Command

```text
pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json
```

Exit 0 with `VERIFY=0 BUILD=0 E2E=0 TAURI=0`. Log: `.conductor/evidence/release-130-phase2-gate.log`.

The pre-merge code state was verified at `be79409` by the full gate above. Review fixes then added tracked release tooling and corrected documentation: `7f40b66` (version check, tracked overlay, CI step, changelog) and `36542aa` (Biome scope, changelog note removal). `pnpm verify` was re-run at `7f40b66` and at the R2 HEAD (293 Vitest, 300 Rust, 153 Biome files); unsigned packaging was re-run at `19c2b18` with `scripts/tauri-unsigned.json`. No application source, schema, command, or CSP change followed `be79409`.

## Results

- Biome: 151 files, only the pre-existing `e2e/recitation.spec.ts:285` warning.
- `tsc --noEmit`: clean.
- Vitest: 36 files, 293 tests passed.
- Rust: 300 tests passed (121 app + 6 integration + 173 core).
- Playwright: 46 tests passed.
- Unsigned desktop packages: MSI 10,010,624 bytes; NSIS 7,533,884 bytes.
- Version check: package, Tauri config, app Cargo, core Cargo, and both lockfile entries all `1.3.0`.
- `git diff --check`: clean.

## Pre-tag acceptance matrix

| ID | Result | Evidence |
| --- | --- | --- |
| FR-1 / AC-1 | met | `pnpm check:versions` printed `ok: true` with six `1.3.0` values. |
| FR-2 / FR-3 / AC-2 | met | Dated `[1.3.0]` section, Trust summary, corrected marker wording, empty `Unreleased`. |
| FR-4 / AC-3 | pending release | The workflow extracts the matching `[1.3.0]` section; proven when the tag runs. |
| FR-5 / AC-4 | met | Full gate and packaged smoke exited 0 at the verified HEAD. |
| FR-6 / AC-5 | pending release | `v1.3.0` tag, workflow, and three-OS matrix are performed in Phase 3. |
| FR-7 / FR-8 / AC-6 | pending release | Assets and signatures are inspected in Phase 3. |
| FR-9 / AC-7 | pending release | The published NSIS installer is smoke-tested in Phase 3. |
| FR-10 / AC-8 | met | Storage source is byte-identical to `v1.2.0`; schema 3; existing data opened with 4 prayer logs, 52 recitation rows, 11 settings rows. |
| FR-11 / AC-9 | pending archive | Phase 4 records PR and release URLs with asset evidence. |

## Deviations

- Desktop packaging used `scripts/tauri-unsigned.json` to disable updater-artifact creation; it was re-run at `19c2b18` with that tracked file (exit 0). The signing password is not available to the local non-interactive run. Updater signing is exercised by the tag-driven release workflow with repository secrets.

## Post-review verification

- **Reviewed code HEAD:** `7a8371d`
- **Review/docs HEAD:** `28b0a9b`
- **Command:** `pnpm verify`
- **Result:** exit 0 (2026-12-02)

```text
version: package/tauri/app/core/lock = 1.3.0, ok:true
Biome: 153 files, 1 pre-existing warning (e2e/recitation.spec.ts:285)
Vitest: 36 files, 293 tests passed
Rust: 300 passed (121 app + 6 integration + 173 rafiq-core)
```

The only changes after the reviewed code HEAD are documentation, review, PR
body, plan, metadata, and changelog text. No application source, CSP, schema,
command, or version value changed. The unsigned packaging run at `19c2b18`
remains valid; the tracked overlay is `scripts/tauri-unsigned.json`.

## Published release

- **PR:** `https://github.com/mansyar/rafiq/pull/5` (merge commit `72c4940`)
- **Tag:** `v1.3.0`
- **Release:** `https://github.com/mansyar/rafiq/releases/tag/v1.3.0`
- **Workflow:** run `46800093094`, all three OS jobs passed (Ubuntu 6m17s, macOS 7m42s, Windows 9m18s)
- **Assets:** `latest.json`, Windows NSIS + `.sig`, AppImage/deb/rpm + `.sig`, macOS DMG and `.app.tar.gz` + `.sig`
- **Published installer smoke:** NSIS 7,513,812 bytes, SHA-256 `1741F61F...A57022BC`, install exit 0, installed `rafiq.exe` 1.3.0, sidebar `Rafiq v1.3.0`, five prayer rows, credits, Quran, zero console/page errors.

Full evidence: `verification/phase-3.md`.