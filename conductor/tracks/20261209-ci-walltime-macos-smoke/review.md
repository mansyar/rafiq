# Review — CI wall time: cut the macOS native-smoke job (`20261209-ci-walltime-macos-smoke`)

- **Range reviewed:** `6352f04..6691120` (code diff excluding `conductor/`: 2 files, 61 insertions, 4 deletions — `.github/workflows/ci.yml`, `scripts/native-smoke-macos.mjs`), plus the primary's F3 fix commit `57e7b36` on top.
- **Reviewer:** delegated read-only review, round 1 (native `conductor-reviewer` subagent, inherit target, session `ses_da5feaa63ffehwm0yixLn0e55Z`).
- **Verdict:** PASS WITH FINDINGS — no BLOCK findings. F3 fixed by the primary before PR; F2 wording corrected in evidence; F1/F4 are measurement items for PR CI (below).
- **Checks reused:** primary local verification (`verification/phase-1.md` → "Primary verification (local)"): phase guard `ok: true`, `pnpm test:native-smoke` 89/89 (re-run by reviewer and again by primary after the F3 fix), `pnpm verify` exit 0, ci.yml YAML OK. Reviewer independently confirmed confinement (macos job only), proof-semantics preservation (`validateMacosResult` byte-identical, build command unchanged), cache ordering/keying, and that no `[profile.release]` exists anywhere.

## Findings

### F1 (Medium) — cold first PR run vs warm steady state — ACCEPTED as measurement protocol

The first PR run is necessarily sccache-cold, so ≤8 min plausibly depends on warm dependency hits (setup ~2.05 min + launch/migration ~10 s leave ≤ ~5.7 min for the build step; the warm state fits, a purely cold opt-1 run may land above 8 min). Disposition: the primary records cold vs warm explicitly per run (including `sccache --show-stats`) and judges AC-2 on a warm run on the same PR branch; the first-post-merge-main cold caveat goes into the tech-stack note. Protocol recorded in `verification/phase-1.md` → "Post-change CI".

### F2 (Low) — overstated cache-invalidation claim in evidence — FIXED by primary

`phase-1.md` claimed the lockfile hash "invalidates" the sccache cache; the generic-prefix fallback restore-key still restores the prior content-addressed store (harmless misses, no safety impact). Evidence reworded to match the config.

### F3 (Low) — timings lost on failure paths — FIXED by primary (`57e7b36`)

`launchToMigrationMs`/`sigtermMs` were assigned after their `check()` calls, so a migration timeout or SIGTERM escalation threw and left them null. Both assignments now precede the checks (immediately after poll/wait return). `pnpm test:native-smoke` still 89/89.

### F4 (Low) — 6G sccache + per-run saves vs shared 10GB repo cache quota — MEASURE at PR CI

Repeated fresh saves may evict other jobs' Swatinem/pnpm caches (LRU), an NFR-3 duration risk definitions alone don't show. Disposition: after the first warm PR run, inspect the actual sccache entry size / repo cache usage; if it approaches the cap, lower `SCCACHE_CACHE_SIZE` to the measured hot set.

## Requirements coverage (reviewer table, primary-validated)

FR-1/AC-1 covered; FR-2/AC-2 partial and FR-3/AC-3 partial pending PR CI measurement (by design — the plan's Verification is the track PR CI); NFR-1, NFR-2, NFR-3 (definitions), NFR-4 and AC-4 covered locally. No finding against the proof path, the Swatinem step, or the env-scoped profile approach; reviewer judged ≤8 min plausibly reachable warm (dependency-crate hits remove most of the 13m30s compile; remaining app-crate compile/link + bundling fits the ~5.7-min step budget).
