# Review: Enforce min_app_version in verify_contents for quran/cities packs

- Track: 20261209-enforce-min-app-version
- Type: chore
- Branch: t3/enforce-min-app-version
- Range: 4a23b34..2a28995 (product delta ends fb08d2b)
- Date: 2026-12-09
- Verdict: PASS

## Summary

Round 1 returned **PASS** with zero findings (Critical 0 · High 0 · Medium 0 · Low 0, no `needs`). The reviewer independently confirmed gate placement (after manifest parse, signature, SHA-256 checksum, and byte-length; before the `pack_id` match and payload validation), fail-closed `Ordering::Greater`-only rejection as `PackError::Domain`, daily-hijri message byte-identity via `PackId` Display, and fixture soundness (high fixtures can only return `Domain` after signature+checksum pass). No fix rounds were required.

## Verification

| Layer | Command | Result | Evidence |
|---|---|---|---|
| Static | `pnpm check:versions` | pass | `verification/integrated.md` (`66636ae`, freshness-reused) |
| Static | `pnpm check:ui` | pass | `verification/integrated.md` |
| Unit | `pnpm test` | pass (589) | `verification/integrated.md` |
| Unit | `pnpm test:packs` | pass (7) | `verification/integrated.md` |
| Audit | `pnpm test:audit` | pass (29) | `verification/integrated.md` |
| Coverage-adjacent gates | `pnpm test:diff-coverage` | pass (21) | `verification/integrated.md` |
| Native smoke | `pnpm test:native-smoke` | pass (79) | `verification/integrated.md` |
| Schema compat | `pnpm test:schema-compat` | pass (13) | `verification/integrated.md` |
| Rust | `pnpm check:rust` | pass (fmt + clippy `-D warnings`, after `fb08d2b`) | `verification/integrated.md` |
| Rust tests | `cargo test --workspace` | pass (194 + 6 + 299) | `verification/integrated.md` |
| Build | `pnpm build` | pass | `verification/integrated.md` |
| E2E | `pnpm e2e` | pass (70) | `verification/integrated.md` |
| Coverage | `pnpm test:coverage` | pass (exit 0; Statements 79.6%, Branches 74.91%, Functions 73.07%, Lines 82.15%) | ran fresh for this review; changed-lines gate is `test:diff-coverage` above |

## Requirements

| ID | Implemented by | Verified by | Status |
|---|---|---|---|
| FR-1 | `bdbafed` (shared gate above `pack_id` match, `verify.rs` only) | `da5c00b` quran/cities high fixtures; review | covered |
| FR-2 | `bdbafed` (only `Ordering::Greater` rejects) | equal/lower fixtures in `da5c00b`; review | covered |
| FR-3 | `bdbafed` (placement after signature/checksum/byte-length, before payload validation) | reviewer placement audit; fixtures | covered |
| FR-4 | unchanged baseline path | `embedded_key_verifies_real_baseline_packs` (all 3 packs) | covered |
| NFR-1 | diff limited to `crates/rafiq-core/src/packs/verify.rs` | `git diff --stat 4a23b34..HEAD -- . ':!conductor'` | covered |
| NFR-2 | fail-closed above match | review (all manager/embedded paths route through `verify_contents`) | covered |
| NFR-3 | `compare_versions` untouched | diff + review | covered |
| AC-1 | `da5c00b` quran 99.0.0 fixture | `cargo test -p rafiq-core` 299 pass | covered |
| AC-2 | `da5c00b` cities 99.0.0 fixture | `cargo test -p rafiq-core` 299 pass | covered |
| AC-3 | equal 1.6.1 / lower 1.0.0 fixtures | `cargo test -p rafiq-core` 299 pass | covered |
| AC-4 | unchanged daily-hijri test | `cargo test -p rafiq-core` 299 pass | covered |
| AC-5 | baseline test | `cargo test -p rafiq-core` 299 pass | covered |
| AC-6 | single-file product diff | `git diff --stat` + `cargo test -p rafiq-core` | covered |

## Findings

### Critical

-none-

### High

-none-

### Medium

-none-

### Low

-none-

## Overrides

-none-

## Plan compliance

Phase 1 completed as planned: gate hoisted within `PackVerifier::verify_contents` only, message built from `PackId` Display, signed quran/cities fixtures added; `compare_versions`, manifest schema, IPC, and frontend untouched. One recorded in-phase deviation: primary-applied `cargo fmt --all` commit `fb08d2b` after integrated `check:rust` flagged fixture formatting (formatting only, byte-level verified; see `verification/integrated.md` Deviations).

## Out of scope

- No manifest-schema version bump, no IPC/frontend change, no `compare_versions` change (per spec NFR-1/NFR-3).
- Future pack types inherit the gate by construction; no per-type registry change listed or needed.

## Debt

No new debt recorded. Fixture keys: `MINAPP2_KEY` public half committed as a test constant; private key was discarded (throwaway sign-only, deleted before commit) — matches the existing `MINAPP_*` pattern.

## Doc sync

updated — pre-review sync `2a28995` added the dated `conductor/tech-stack.md` note (RM-21, shared fail-closed gate); `conductor/product.md` and `conductor/product-guidelines.md` carry no pack-verification behavior statements, so no product/guideline change was warranted. Post-review sync flips `metadata.doc_sync` to `updated`.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
|---|---|---|---|---|---|---|
| 1 | PASS | 0 | 0 | 0 | 0 | n/a |
