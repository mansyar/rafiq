# Phase 1 verification — Prune stale worktrees and local branches

- **Track:** `20261210-prune-stale-worktrees`
- **Phase:** 1 (Inventory, prove, and prune)
- **Date:** 2026-12-10
- **Branch:** `chore/20261210-prune-stale-worktrees`
- **Base:** `main` @ `d3ebce6be9ad3b71297a65ff6ea97fef02557712` (= `origin/main`)
- **Head at snapshot:** `2032c5cacf1da44cc8910c564a0bb1fcd5400666` (`1303d04` evidence commit, then this closeout update, on top)
- **Result:** **verified** — removal work (FR-1..FR-5) complete and AC-4 (`pnpm verify`) passes on the primary's foreground re-run (run 2: exit 0, 10/10 steps). Earlier failures were load-sensitive flakes under saturated concurrent lanes; no code was changed by this track. See the full sequence in (d) / AC-4.

## Methods

Pass-1 inventory (phase subagent, permitted tools only):

- Directory / `.git` inventory via `read` on the T3 root, each candidate dir, each `.git` file (`gitdir: D:/Projects/muslim-companion/.git/worktrees/<name>`), and `.git/worktrees/`.
- HEAD / attachment / cleanliness per candidate: `git rev-parse HEAD; git status --porcelain -b` in that worktree.
- Ancestor of `origin/main`: `git branch -r --contains <sha>` — PASS iff `origin/main` listed, FAIL iff empty. (Brief-authorized approximation; primary re-verified literally, below.)
- Remote existence: `git ls-remote --heads origin` — only `main` and `chore/20261209-enforce-min-app-version` exist.
- Locked: no `locked` file in any of the 17 metadata dirs under `.git/worktrees/` (primary re-verified with `git worktree list --porcelain`).

Primary re-verification and execution: literal `git merge-base --is-ancestor <head> origin/main`, porcelain cleanliness, `git worktree list --porcelain` locked check, and `git ls-remote --heads origin` for every REMOVE verdict — all passed. Logs: `.conductor/runs/20261210-prune-stale-worktrees/primary-prune.log`, `primary-rmdir.log`.

## Live-track check

`D:/Projects/muslim-companion/.conductor/control-tower.json` re-read at inventory time: every tower track is `cleaned` except `20261210-prune-stale-worktrees` (`running`, this track, worktree `t3-fb1bb244-5083768a913c340a`). No other worktree/branch required exclusion. Exclusions honoured throughout: main worktree `D:/Projects/muslim-companion`, this track's own worktree, anything outside the T3 root.

## (a) Pass-1 proof table — directories (19 under T3 root)

All 17 registered dirs: porcelain clean, not locked. `origin/main` = `d3ebce6be9ad3b71297a65ff6ea97fef02557712`.

| Directory | HEAD | Attached / detached | Clean? | Remote ref? | Ancestor of origin/main? | Excluded-live? | Verdict |
|---|---|---|---|---|---|---|---|
| t3-02f96b6c-9bece9b0084e7f4f | 1a9bd645ef4ede7c1cb4c08d9c96a8b6f888e9a9 | detached | clean | n/a (detached) | PASS | no | REMOVE |
| t3-05e45709-251ef152d68cee98 | 0692661af4600de861321ff457e077257f3d5c03 | bugfix/20261209-fix-installed-baseline | clean | no (gone) | PASS | no | REMOVE |
| t3-2691717f-35951632241901de | db52284f7f4465cffa26071455d59aaae0c0f15d | detached | clean | n/a | PASS | no | REMOVE |
| t3-284e5f9b-be025495415c7628 | 6d7d6abfe1ec365666af9c15347dc3a99f92226b | detached | clean | n/a | PASS | no | REMOVE |
| t3-3d59a949-6c78f56dd889d69b | 2464e29f8e091d98cd0917bf14aa48c1a42946c3 | detached | clean | n/a | PASS | no | REMOVE |
| t3-4ee2247b-ccf44033f87b279f | d40ddfdc15538b85b7c4d5326de04eb3c80e54fa | detached | clean | n/a | PASS | no | REMOVE |
| t3-5d8f0e54-8a16f35836cf3b5c | 3c7bb4941d0d92375ab193b09b32ffa67caa77d3 | detached | clean | n/a | **FAIL** | no | KEEP — ancestor proof fails |
| t3-5f0743ac-a30b3e6c2c0a73bd | 2ac598cd3d324ed38a31978fd4a34c615dedfeaf | chore/20261210-ci-walltime-linux-smoke | clean | no | PASS | no | REMOVE |
| t3-6c770d31-3da880c34ad6c44a | e5d6595a5eebffddeb030d03359a419c43608051 | detached | clean | n/a | PASS | no | REMOVE |
| t3-801292e8-0ae095c31e8e91a4 | d3ebce6be9ad3b71297a65ff6ea97fef02557712 (=origin/main) | detached | clean | n/a | PASS (equal) | no | REMOVE |
| t3-80ff762f-6b01e609c9ad4f2f | 9ef0a83aa83359a076e689e98b8579e539a30051 | detached | clean | n/a | PASS | no | REMOVE |
| t3-8eba8dd6-49de017c378aac03 | none — no `.git`, no metadata dir | none (orphan) | empty: 0 entries | n/a | n/a (no HEAD; vacuous — 0 files) | no | REMOVE (FR-4 orphan) |
| t3-9e918f85-0a18a130ab281cbe | 5fca3d79fe205714c28f3431ec6dd7161f2eb40f | detached | clean | n/a | PASS | no | REMOVE |
| t3-b47bcf8e-3d78222ce75f72ed | 0c4959bd53b282976d0991b7b87a225ca02be274 | detached | clean | n/a | PASS | no | REMOVE |
| t3-c3b61452-df2cb9da408aee87 | 1dc6494e2377bcece19437f0dbe965b7eedb44a0 | detached | clean | n/a | PASS | no | REMOVE |
| t3-ccb775ca-24b9a41dfcb8f16c | 7fb30217527deb579da6dba030fdef7c79b5c68e | chore/20261209-ci-packaged-smoke | clean | no (gone) | **FAIL** | no | KEEP — ancestor proof fails |
| t3-e26067e3-eb4abdb8ff97f4a6 | a5156c230e405e52fc80a90fa9af96158de8f49d | detached | clean | n/a | **FAIL** | no | KEEP — ancestor proof fails |
| t3-fb1bb244-5083768a913c340a | 2032c5cacf1da44cc8910c564a0bb1fcd5400666 | chore/20261210-prune-stale-worktrees | clean | no | FAIL | **YES — this track** | KEEP — excluded-as-live |
| t3-fb60532b-45606c4f6208323c | none — no `.git`, no metadata dir | none (orphan) | empty: 0 entries | n/a | n/a (no HEAD; vacuous — 0 files) | no | REMOVE (FR-4 orphan) |

## (a) Pass-1 proof table — local branches (18)

| Branch | Tip | Attached to | Remote ref? | Ancestor of origin/main? | Verdict |
|---|---|---|---|---|---|
| bugfix/20261209-fix-installed-baseline | 0692661af4600de861321ff457e077257f3d5c03 | t3-05e45709 | no (gone) | PASS | REMOVE (`branch -d` after worktree) |
| chore/20261209-ci-packaged-smoke | 7fb30217527deb579da6dba030fdef7c79b5c68e | t3-ccb775ca | no (gone) | **FAIL** | KEEP — ancestor proof fails |
| chore/20261209-enforce-min-app-version | 7752ee819a970b657ccdc64d06999d789d694198 | none | **YES** | PASS | KEEP — remote-ref-exists proof fails |
| chore/20261210-ci-walltime-linux-smoke | 2ac598cd3d324ed38a31978fd4a34c615dedfeaf | t3-5f0743ac | no | PASS | REMOVE (`branch -d` after worktree) |
| chore/20261210-prune-stale-worktrees | 2032c5cacf1da44cc8910c564a0bb1fcd5400666 | t3-fb1bb244 (this) | no | FAIL | KEEP — excluded-as-live |
| main | d3ebce6be9ad3b71297a65ff6ea97fef02557712 | D:/Projects/muslim-companion | YES (itself) | PASS (equal) | KEEP — excluded (main worktree) |
| t3/02f96b6c | 1145813fe115475580a6a9838d35a8acea694002 | none | no | PASS | REMOVE (`branch -d`) |
| t3/20261209-ci-packaged-smoke | 7e22aa9d5afe73248b570d474967355832b80d50 | none | no | **FAIL** | KEEP — ancestor proof fails |
| t3/2691717f | 4ad6a0191bbc34dcb647ed8449096f5f0e789bb5 | none | no | PASS | REMOVE (`branch -d`) |
| t3/ci-walltime-linux-smoke | cdc06b3060ba078d02a6a5eaf626c79725d9c70a | none | no | **FAIL** | KEEP — ancestor proof fails |
| t3/ci-walltime-macos-smoke | 323179e0a2e70af7bfac31de250f1688c510477e | none | no | PASS | REMOVE (`branch -d`) |
| t3/ci-walltime-rust-job-split | 3f11ea1cbac113ea36afcaa7e57731041b45f12a | none | no | **FAIL** | KEEP — ancestor proof fails |
| t3/dev-majors-upgrade | 876abc9270fe50b003f347197eedc22da8841427 | none | no | **FAIL** | KEEP — ancestor proof fails |
| t3/expand-test-coverage | bfdf0c132ca03a9239a38b255846c9e7f0a3935a | none | no | PASS | REMOVE (`branch -d`) |
| t3/fix-a11y-calendar-contrast | 2701d8005634203376d152614c14f53c01d55c12 | none | no | PASS | REMOVE (`branch -d`) |
| t3/fix-installed-baseline | c56c645255460857ab54ef4ccfb107b1b71a01f1 | none | no | PASS | REMOVE (`branch -d`) |
| t3/parallel-verify-lanes | d5b5865047ce5ce10e6b3cb0846ec801acbbce35 | none | no | **FAIL** | KEEP — ancestor proof fails |
| t3/reduce-e2e-ci-walltime | 5d3a0eca6afa354a114a4ffe08e1b6de802b7851 | none | no | PASS | REMOVE (`branch -d`) |

## (b) Primary re-verification and removal results

Primary re-verified every REMOVE entry with literal `git merge-base --is-ancestor`, porcelain, `git worktree list --porcelain` locked check, and `git ls-remote` — all passed (log `PROOF … ancestor=True clean=True locked=False remoteFree=True => REMOVE`).

- **13 registered worktrees** (`git worktree remove`, no `--force`): all 13 deregistered. 12 exited 255 ("Directory not empty" — ignored-file remnants) → FR-4 path; 1 (`t3-5f0743ac-a30b3e6c2c0a73bd`) removed fully, no remnant. (The first scripted `rmdir` pass in `primary-prune.log` misparsed paths — "Invalid switch"; the follow-up pass in `primary-rmdir.log` completed the FR-4 deletions.)
- **FR-4 `rmdir /s /q` remnants:** 11 deleted in total. First pass (`primary-rmdir.log`, exit 0): 10 remnants — t3-02f96b6c, t3-05e45709, t3-2691717f, t3-284e5f9b, t3-3d59a949, t3-4ee2247b, t3-6c770d31, t3-80ff762f, t3-b47bcf8e, t3-c3b61452. The 11th remnant, `t3-9e918f85-0a18a130ab281cbe`, initially exited 32 and was deleted on the primary's later retry (exit 0; see next-but-one bullet). The 2 empty orphan dirs are separate (next bullet).
- **2 FR-4 orphan dirs** (`t3-8eba8dd6-49de017c378aac03`, `t3-fb60532b-45606c4f6208323c`): removed (exit 0).
- **Remnants kept as empty directories (exit-32)** — `t3-801292e8-0ae095c31e8e91a4` and `t3-9e918f85-0a18a130ab281cbe`: contents fully deleted and deregistered from git, but initial `rmdir` exit 32 ("being used by another process" — in-use handle). On the primary's later retry, `t3-9e918f85-0a18a130ab281cbe` was removed (exit 0); `t3-801292e8-0ae095c31e8e91a4` still exists as an empty dir (confirmed 0 entries at closeout) with `rmdir` exit 32. **KEEP — failing step: removal blocked by in-use handle despite passing proofs.** Retry `rmdir` once the handle is released.
- **9 local branches** deleted with `git branch -d` only (exit 0 each): `bugfix/20261209-fix-installed-baseline`, `chore/20261210-ci-walltime-linux-smoke`, `t3/02f96b6c`, `t3/2691717f`, `t3/ci-walltime-macos-smoke`, `t3/expand-test-coverage`, `t3/fix-a11y-calendar-contrast`, `t3/fix-installed-baseline`, `t3/reduce-e2e-ci-walltime`. No `-D`, no `--force`, no remote deletions anywhere (NFR-1).

## (c) Post-state snapshot (independently re-snapshotted this pass)

Registered worktrees (`git worktree list --porcelain`, from `primary-rmdir.log` POST section, matches on-disk checks below):

- `D:/Projects/muslim-companion` — HEAD `d3ebce6…`, branch `main`
- `t3-5d8f0e54-8a16f35836cf3b5c` — HEAD `3c7bb494…`, detached — **keep: ancestor FAIL**
- `t3-ccb775ca-24b9a41dfcb8f16c` — HEAD `7fb30217…`, branch `chore/20261209-ci-packaged-smoke` — **keep: ancestor FAIL**
- `t3-e26067e3-eb4abdb8ff97f4a6` — HEAD `a5156c23…`, detached — **keep: ancestor FAIL**
- `t3-fb1bb244-5083768a913c340a` — HEAD `2032c5ca…`, branch `chore/20261210-prune-stale-worktrees` — this track

T3 root listing (`read` at closeout, 5 dirs): `t3-5d8f0e54…`, `t3-801292e8…` (empty, 0 entries, exit-32 keep), `t3-ccb775ca…`, `t3-e26067e3…`, `t3-fb1bb244…`. (`t3-9e918f85…` was removed on the primary's rmdir retry; the completion-pass snapshot had shown 6 dirs.)

Local branches (`git branch -vv` this pass, 9): `main`, `chore/20261210-prune-stale-worktrees` (this track), `chore/20261209-ci-packaged-smoke` (ancestor FAIL), `chore/20261209-enforce-min-app-version` (remote ref exists), `t3/20261209-ci-packaged-smoke`, `t3/ci-walltime-linux-smoke`, `t3/ci-walltime-rust-job-split`, `t3/dev-majors-upgrade`, `t3/parallel-verify-lanes` (all ancestor FAIL).

Kept registered worktrees re-confirmed on disk this pass with unchanged HEADs and clean porcelain: `t3-5d8f0e54` (`3c7bb494…`, detached), `t3-ccb775ca` (`7fb30217…`, on `chore/20261209-ci-packaged-smoke`), `t3-e26067e3` (`a5156c23…`, detached). This worktree: `git status --porcelain` empty, `git diff --stat` empty before the evidence write.

## (d) Commands run

| Command | Exit | Summary |
|---|---|---|
| `pnpm verify` (run 1) | 1 | Lane A `pnpm test` FAILED: 50 files / 504 tests passed but 15 Vitest worker-start timeouts ("Timeout waiting for worker to respond") during concurrent cold Rust compile. Other executed steps passed. |
| `pnpm verify` (run 2, retry 1) | 1 | Lane A `pnpm test` FAILED: 732/733 tests passed; 1 flaky focus assertion (`content-packs-section.test.tsx:206` — expected opener focused, got `<body>`). Lane B passed. |
| `pnpm verify` (run 3, retry 2) | 1 | 9/10 steps passed incl. `pnpm test` (733/733); Lane B `cargo test` FAILED on 1 timing test: `exporting_ten_thousand_prayer_log_rows_stays_under_one_second` took 2.01s vs 1s budget under parallel Vitest load. |
| `pnpm verify` (primary run 1) | 1 | 9/10 steps passed (733/733 Vitest, all Lane A green); sole failure again the same `cargo test --workspace` timing test at 1.92s vs 1s budget while lanes ran concurrently on a saturated machine. Log: `pnpm-verify-primary.log`. |
| `cargo test -p rafiq-core exporting_ten_thousand` (isolated) | 0 | Same timing test passed in isolation; test binary finished in 0.31s. |
| `pnpm verify` (primary run 2) | 0 | **10/10 steps passed in 53.92s** (`[verify] summary: 10/10 steps passed in 53.92s`). Log: `pnpm-verify-primary2.log`. |

No fixes were made (no code changes in this phase by design). Conclusion: the failures were a load-sensitive timing flake under full-machine saturation with verify's two lanes running concurrently — different steps failed across runs while effectively all tests passed, the implicated timing test passes isolated in 0.31s, and a full foreground re-run passes 10/10. Nothing in this track's diff (conductor evidence only) affects the failing steps. The subagent did not re-run `pnpm verify` in the closeout pass (per brief); AC-4 rests on the primary's run 2.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | Evidence lists every candidate with HEAD, cleanliness, remote existence, per-entry proofs; every keep names its failing proof | Proof tables above (19 dirs + 18 branches); keeps named: ancestor FAIL (3 dirs, 6 branches), remote-ref-exists (enforce branch), excluded-live (this track dir/branch, `main`), exit-32 in-use handle (1 remaining empty dir `t3-801292e8…`; `t3-9e918f85…` removed on retry) | PASS |
| AC-2 | Post-pass worktree list / root / branches show only `main` (+ reported keeps) | Post-state snapshot above: main + 3 ancestor-FAIL registered keeps + this track; root additionally holds 1 empty deregistered exit-32 dir (`t3-801292e8…`, reported keep); branches: main + this track + 7 reported keeps | PASS (with reported keeps) |
| AC-3 | Committed diff confined to `conductor/**` | Only tracked change this phase is this evidence file under `conductor/tracks/20261210-prune-stale-worktrees/verification/`; removals are untracked local git state | PASS |
| AC-4 | `pnpm verify` exits 0 | Full sequence in (d): subagent runs 1–3 exit 1 (Vitest worker-start timeouts; flaky focus assertion; cargo timing test 2.01s) → primary run 1 exit 1 (same timing test 1.92s, 9/10) → isolated timing test pass (0.31s) → primary run 2 **exit 0, 10/10 in 53.92s**. Load-sensitive timing flake under saturation; no code changed by this track | PASS |

## Deviations

None. Pass-1 ancestor/locked approximations were brief-authorized and the primary re-verified every removal with the literal commands before executing.

## Notes

- `t3-9e918f85…` was removed on retry (rmdir exit 0). `t3-801292e8…` remains as an empty, deregistered directory (0 entries confirmed at closeout); delete with `rmdir /s /q` once its in-use handle is released.
- AC-4 closed by the primary's foreground re-run (exit 0, 10/10, 53.92s) after the isolated timing-test pass; the earlier failures are recorded above as-run for honesty.

## Primary verification

Independent primary verification (2026-12-10), not trusting the subagent report:

- Working tree clean (`git status --porcelain` empty outside ignored `.conductor/`); diff vs base `d3ebce6` confined to `conductor/**` (track setup + this evidence file); no secret files touched.
- Deterministic phase guard run by the primary: `ok: true`, no state/secret violations, no files outside phase touches, evidence present; squash guard `can_squash: true` (fallback range `1303d04..5739587`). The two phase evidence commits were squashed into checkpoint `d419ae9`.
- `pnpm verify` (primary run 2, foreground): exit 0 — `10/10 steps passed in 53.92s` (log `pnpm-verify-primary2.log`). Earlier primary run 1 and the subagent's three runs failed only on load-sensitive flakes (see (d)); no code was changed by this track.
- Post-state spot-check by the primary: registered worktrees = `main` (`D:/Projects/muslim-companion`) + keeps `t3-5d8f0e54`, `t3-ccb775ca`, `t3-e26067e3` + this track; T3 root additionally holds only the empty in-use `t3-801292e8…` dir; local branches = `main`, this track, and the 7 reported keeps.
