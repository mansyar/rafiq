# Integrated Verification — CI wall time: cut the macOS native-smoke job

- **Track:** `20261209-ci-walltime-macos-smoke`
- **Code tree:** phase commit `6691120` + review fix `57e7b36` (PR #47 head `348cc03` adds review docs only). No code changed after the PR head; all later commits are `conductor/**` prose.
- **Strategy:** `conductor/workflow.md` Verification Strategy layers.

| Layer | Source | Result |
| --- | --- | --- |
| static | `pnpm verify` legs `check:versions`, `check:ui` (Biome + tsc), `check:rust` (fmt + clippy) exit 0 locally; `ci.yml` YAML parse OK; phase guard `ok: true` | pass |
| unit | `pnpm test` (Vitest 614/614 in verify), `cargo test --workspace` (in verify), `pnpm test:native-smoke` 89/89 — re-run after the F3 fix | pass |
| coverage | `test:diff-coverage` in verify exit 0; PR CI changed-line coverage job green | pass |
| audit | `test:audit` in verify; PR CI audit job (36s) green | pass |
| native | PR CI (run 48265529912, both attempts 12/12 green): macOS job cold 628s / warm 214s with the same packaged launch + seeded-v2 migration + clean SIGTERM proof and `native-smoke-macos-evidence` artifact; Windows smoke 421s, Windows installed 432s, Linux 364s all green | pass |

Freshness: the full local `pnpm verify` ran on the phase tree (file contents identical to `6691120` after the pre-push squash). The only later code change is the two-line F3 timing move (`57e7b36`); `pnpm test:native-smoke` was re-run after it (89/89) and PR CI on head `348cc03` then exercised every layer — rust, frontend, audit, diff-coverage, accessibility, all four native-smoke jobs, e2e — green on both the cold and warm attempts. Reuse of the phase layers for the unchanged tree is therefore justified, with the native layer freshly measured on this PR.

Result: all layers pass. AC-2 met warm (214s ≤ 8 min; cold first run 628s with the caveat recorded in `phase-1.md`); AC-3 met (12/12 on both attempts, evidence artifact uploaded, proof semantics byte-identical).
