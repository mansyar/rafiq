# 20261209-harden-pack-fallbacks — Harden pack fallbacks: gate cities/daily-hijri workspace paths

- **Type / Priority:** bugfix / low
- **Status:** in_progress
- **Branch:** `bugfix/20261209-harden-pack-fallbacks` (base `main` @ `9ab29e0`)
- **Depends on:** `20261209-fix-installed-baseline`

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 3 tasks)

## Summary

Follow-up to review F2 from the 1.7.1 fix track: the cities
(`city/mod.rs:25`) and daily-hijri (`hijri_events/mod.rs:155`) lazy loaders
still resolve packs via `CARGO_MANIFEST_DIR` workspace paths — the same
panic class that broke installed v1.7.0, currently unreachable only because
startup seeding runs first. This track cfg-gates both fallbacks to test/dev
(mirroring PR #41), audits every remaining `CARGO_MANIFEST_DIR` site, and
extends the startup-seeding regression tests. No version bump.
