# Harden Release Configuration and Attribution — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track makes Rafiq's release configuration trustworthy before the 1.3.0
release. It moves the strict Content Security Policy (CSP) into the base Tauri
configuration, adds an explicit development-only CSP, replaces the hardcoded
sidebar version with the runtime application version, creates a single root
attribution document, and reconciles conflicting licensing statements for the
Quran text, translations, and recitation.

## Problem / Motivation

The release configuration currently has three trust gaps:

1. `src-tauri/tauri.conf.json` sets `"csp": null`; the only strict policy lives
   in `src-tauri/tauri.release.json`, which the release workflow merges. The
   policy's `connect-src 'self'` also omits the Tauri IPC origins required by
   packaged commands.
2. `src/components/layout.tsx` displays `Rafiq v0.1.0` while the application is
   `1.2.0`, so every release shows a false version.
3. Attribution is split across `src-tauri/assets/ATTRIBUTION.md`,
   `src-tauri/assets/quran/ATTRIBUTION.md`, and
   `src/assets/audio/ATTRIBUTION.md`. No root `ATTRIBUTION.md` exists, and the
   documents disagree: `product.md` calls the Arabic Quran text public domain
   while the Quran attribution credits Tanzil under CC BY 3.0; recitation terms
   differ between `product.md` and `tech-stack.md`.

Shipping 1.3.0 with a permissive base CSP, a visibly wrong version, or
contradictory licensing claims would undermine the release's "Trust" theme.

## Goals & Success Metrics

- **Goal:** The packaged application runs under one strict CSP defined in the
  base configuration, while development retains a documented, isolated
  relaxation for Vite HMR.
- **Goal:** The visible version always reflects the packaged application
  version.
- **Goal:** One root `ATTRIBUTION.md` is the canonical licensing record, and
  every bundled content item has a verifiable redistribution basis.
- **Metric:** Automated configuration tests assert the production and
  development CSP values, and the layout test renders the mocked runtime
  version.
- **Metric:** A repository search finds no contradictory Quran or recitation
  licensing claims outside archived historical tracks.
- **Metric:** A packaged unsigned build launches, navigates, loads prayer
  times, and plays a cached recitation asset under the strict CSP.

## Scope

### In Scope

- Base and development Tauri CSP configuration, including required Tauri IPC
  and `asset:` sources.
- Removing the release-only CSP overlay if it becomes redundant, and updating
  the release workflow accordingly.
- A documented development command that applies the development CSP.
- Runtime application version display using Tauri's `getVersion()`.
- A canonical root `ATTRIBUTION.md`.
- Converting asset-specific attribution files into pointers to the root
  document, including the Quran generator that currently writes one of them.
- Auditing and reconciling Quran text, Quran translation, recitation, font,
  audio, city-data, daily-content, and Hijri-content licensing statements.
- Replacing any bundled translation whose terms do not permit free bundled
  distribution.
- Updating `product.md`, `tech-stack.md`, `migration-report.md`, README, and
  scripts/comments that reference attribution paths.
- Tests and documentation needed to prove the above.

### Out of Scope

- Bumping the application version to 1.3.0, dating the changelog, tagging, or
  publishing a release.
- Code signing, updater key handling, or release secrets.
- Adding remote content sources or loosening CSP for future CDNs.
- Prayer-time, scheduler, Quran-reading, recitation, or storage behavior
  changes.
- Translation quality edits unrelated to licensing compliance.
- UI redesign beyond the sidebar version text.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `src-tauri/tauri.conf.json` defines a non-empty production CSP under `app.security.csp`; the application no longer ships with `"csp": null`. | must |
| FR-2 | The production CSP permits only required local resources: self, Tauri IPC, the recitation `asset:` protocol, and necessary `data:` image/font sources. It contains no remote script, style, font, or connect origin and no `script-src 'unsafe-eval'`. | must |
| FR-3 | A development-only Tauri configuration adds exactly the origins and directives Vite HMR and React refresh need (`http://localhost:1420`, `ws://localhost:1420`, and required inline/eval allowances). Production configuration does not contain them. | must |
| FR-4 | The repository provides a documented command that runs Tauri development with the development configuration; the configured phase and integration gates continue to use the tracked production configuration. | must |
| FR-5 | The sidebar version comes from Tauri `getVersion()` and renders as `Rafiq v<runtime version>`; no hardcoded semantic version remains in the layout. | must |
| FR-6 | The root `ATTRIBUTION.md` is the canonical record for the code license, city data, Quran Arabic text, Quran translations, recitation audio, bundled audio, fonts, daily content, and Hijri content. Each entry names its source, license or permission basis, and verification date. | must |
| FR-7 | Existing asset-specific attribution files become short pointers to the root document. `scripts/generate-quran.mjs` no longer regenerates a duplicate full attribution document, and references to old paths point to the root. | must |
| FR-8 | `product.md`, `tech-stack.md`, and `migration-report.md` state the same Quran-text and recitation licensing terms as the root attribution; the public-domain claim is corrected or substantiated. | must |
| FR-9 | Every bundled Quran translation has a recorded edition, source, license, and redistribution basis for a free bundled application. Any translation without a permissible basis is replaced by a clearly redistributable edition while preserving the `quran.json` schema and ayah references. | must |
| FR-10 | If a release-only CSP overlay remains, it may only repeat or strengthen the base policy; it is never the sole source of production CSP. The release workflow continues to build signed and unsigned bundles as configured. | must |
| FR-11 | Existing application behavior is preserved: no command signatures, database schema, prayer calculations, scheduler behavior, or content identifiers change except replacement translation text where FR-9 requires it. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | The packaged application remains usable under the strict CSP: navigation, Tauri commands, prayer data, and recitation playback work on Windows; macOS and Linux CI builds continue to pass. |
| NFR-2 | Automated CSP checks are deterministic and run without launching a webview or reading the host environment. |
| NFR-3 | The runtime version display handles a rejected or slow `getVersion()` without showing a stale or invented version. |
| NFR-4 | No new runtime dependency, network call, telemetry, or persisted data is introduced. |
| NFR-5 | Licensing statements cite a verifiable source and a verification date; no claim is asserted without evidence. |
| NFR-6 | The configured phase gate and full workflow gate pass, with existing test counts preserved or increased only by new tests. |
| NFR-7 | No secret, signing key, updater key, or environment-specific credential is added to the repository. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A configuration test reads `tauri.conf.json` and asserts a non-null production CSP containing the required IPC and asset directives. | FR-1, FR-2 |
| AC-2 | The production CSP contains no `unsafe-eval`, no localhost origin, and no remote `http`/`https`/`ws` origin. | FR-2 |
| AC-3 | The development CSP contains the localhost HTTP/WS origins needed by Vite, and the production CSP does not. | FR-3 |
| AC-4 | README and workflow documentation name the development command; the command resolves the development configuration and the production build does not. | FR-4 |
| AC-5 | A layout test mocks `getVersion()` to a non-1.2.0 value and asserts the rendered text; a rejected version renders no stale `v0.1.0`. | FR-5, NFR-3 |
| AC-6 | Repository search finds no `Rafiq v0.1.0` and no hardcoded version literal in the layout. | FR-5 |
| AC-7 | Root `ATTRIBUTION.md` exists and contains entries for every category listed in FR-6, each with source, license, and date. | FR-6 |
| AC-8 | The three existing asset attribution files contain pointers to the root, and running the Quran generator produces a pointer rather than a duplicate document. | FR-7 |
| AC-9 | `product.md`, `tech-stack.md`, and `migration-report.md` contain no contradictory Quran or recitation terms, and the migration report's open questions are marked resolved or narrowed. | FR-8 |
| AC-10 | A licensing table in the root document lists every bundled Quran translation with its edition and redistribution basis; any replacement preserves all existing Quran content tests and ayah counts. | FR-9 |
| AC-11 | An unsigned packaged Windows build launches under the strict CSP and passes a documented manual smoke test covering navigation, prayer times, and recitation; exact signed packaging remains an environment-gated exception. | NFR-1 |
| AC-12 | The configured phase gate and full integration gate pass: `pnpm check:ui`, `pnpm test`, `pnpm check:rust`, `cargo test --workspace`, `pnpm build`, and `pnpm e2e`. | FR-11, NFR-6 |

## Edge Cases

- Tauri IPC requires different CSP source spellings on Windows, macOS, and
  Linux; the policy must include the supported `ipc:` and
  `http://ipc.localhost` forms without opening unrelated origins.
- The recitation player uses `asset:` and `http://asset.localhost`; CSP must
  continue to allow cached audio while blocking arbitrary remote media.
- Vite HMR may reconnect over WebSocket after a reload; the development policy
  must allow the WebSocket origin and not leak into production.
- React or Tailwind may require inline styles; `style-src 'unsafe-inline'` is
  acceptable if required, but `script-src 'unsafe-inline'` is not acceptable in
  production unless a documented Tauri requirement proves otherwise.
- `getVersion()` may reject in browser-only tests or before Tauri is ready; the
  layout must render without a misleading version and without an unhandled
  rejection.
- A replacement translation must keep `surah` and `ayah` numbering and all
  schema fields stable; existing Quran tests and E2E fixtures must continue to
  resolve.
- A source may allow personal use but not redistribution; such content cannot
  remain bundled in a distributed installer without a compatible basis.
- Attribution files may be generated; hand edits that a generator overwrites
  are not durable.

## Dependencies

- **Tracks:** none.
- **External:** Official license and terms pages for Tanzil, alquran.cloud and
  the bundled translations, the reciter/provider, fonts, and other bundled
  assets. No credentials required.

## Open Questions & Assumptions

- **Assumption:** Rafiq distributions are free and non-commercial. If a paid
  build is planned, translation and recitation terms must be re-reviewed before
  distribution.
- **Assumption:** The Tauri 2 IPC origins are `ipc:` and
  `http://ipc.localhost`; implementation verifies them against the installed
  Tauri version and packaged Windows build.
- **Assumption:** If no clearly licensed replacement translation exists for an
  edition, the edition is removed rather than shipped under an unverified term.
- **Assumption:** The existing strict release overlay is removed if the base
  policy fully covers production; otherwise it remains as a non-weakening
  reinforcement.
- **Question:** Whether a font or audio asset has an unrecorded license is
  resolved during the audit; any unresolved asset is treated like an
  unverified translation.

## References

- `conductor/product.md` — 1.3.0 "Trust" scope and release-hygiene requirements.
- `conductor/tech-stack.md` — Tauri, CSP, content, and licensing notes.
- `conductor/migration-report.md` — open licensing contradictions.
- `src-tauri/assets/ATTRIBUTION.md` — current city, recitation, daily, and
  Hijri terms.
- `src-tauri/assets/quran/ATTRIBUTION.md` — current Quran terms.
- `src/assets/audio/ATTRIBUTION.md` — bundled audio terms.
- Tauri CSP documentation and the project's `src-tauri/tauri.release.json`.
- alquran.cloud terms, Tanzil terms, and translation publisher terms.
