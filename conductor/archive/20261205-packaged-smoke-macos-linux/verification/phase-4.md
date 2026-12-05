# Phase 4 — CI jobs, dispatcher, tray checklist, full verification — Verification

- Track: `20261205-packaged-smoke-macos-linux`
- Phase: 4 — CI jobs, tray checklist, and full verification
- Date: 2026-12-05
- Branch: `chore/20261205-packaged-smoke-macos-linux` (never switched)
- Base: `7edb54e` (`chore(conductor): drop the completed RM-11 dependency from RM-13`)
- Phase 3 checkpoint: `48a6d55`
- Commits: `26c5d75` (dispatcher + self-tests + scripts), `48895a5` (CI jobs), `79831f7` (tray checklist)
- Result: **blocked** — the exact verification command `pnpm verify && pnpm test:native-smoke` was denied (`Permission denied: shell`) before execution, the narrower `node --test scripts/native/dispatch.test.mjs` was denied too, and the `conductor/tech-stack.md` edit was denied (`Permission denied: edit`). No check was failed or weakened; all P4.T4 no-product-change assertions ran and passed.

## What changed

- `scripts/native-smoke-dispatch.mjs` — plain-Node host dispatcher. Frozen `HOST_ENTRIES` table maps `win32` → `scripts/native-smoke.mjs` + `--experimental-sqlite`, `darwin` → `scripts/native-smoke-macos.mjs` + `--experimental-sqlite`, `linux` → `scripts/native-smoke-linux.mjs` + no flags. Pure exported `resolveEntry(platformId)` throws `native-smoke: unsupported platform <id>` for any other id; pure exported `spawnArgs(entry, forwarded, root)` builds `[...nodeFlags, <root>/entry, ...forwarded]`. Only `main()` imports/spawns, guarded by `import.meta.url === pathToFileURL(process.argv[1]).href`; stdio is inherited and the child's exit code/signal is propagated. The dispatcher itself never imports `node:sqlite`.
- `scripts/native/dispatch.test.mjs` — four table-driven `node:test` cases: every supported host maps to its own entry, Windows/macOS need the flag while Linux needs none, all forwarded arguments survive verbatim (including `--artifacts <dir>`), and three unsupported platforms produce the exact message. No process is spawned.
- `package.json` — `native:smoke` → `node scripts/native-smoke-dispatch.mjs`; added `native:smoke:windows` → `node --experimental-sqlite scripts/native-smoke.mjs`; `native:smoke:macos` / `:linux` unchanged; `scripts/native/dispatch.test.mjs` appended to `test:native-smoke`. No dependencies added.
- `.github/workflows/ci.yml` — appended two jobs at the end (no trigger, job order, or existing-job changes). Exact job keys and `name:` values:
  - `native-smoke-macos` — `name: macOS native smoke (launch + migration)`, `runs-on: macos-15-intel`, `timeout-minutes: 30`, `CARGO_INCREMENTAL: "0"`, checkout v7 / pnpm/action-setup v6 / setup-node v7 (Node 24, pnpm cache) / rust stable / `Swatinem/rust-cache@v2` (`workspaces: ". -> src-tauri/target"`, `cache-targets: "false"`, `save-if: "${{ github.ref == 'refs/heads/main' }}"`), `pnpm install --frozen-lockfile`, `pnpm test:native-smoke`, `pnpm native:smoke:macos`, failure-only artifact `native-smoke-macos-evidence`.
  - `native-smoke-linux` — `name: Linux native smoke (WebDriver, Xvfb)`, `runs-on: ubuntu-latest`, `timeout-minutes: 40`, same setup, the exact apt line from the brief (including `webkit2gtk-driver xvfb`), `actions/cache@v4` for `~/.cargo/bin/tauri-driver` + `~/.cargo/registry` keyed `${{ runner.os }}-tauri-cli-tauri-driver-v1`, `if: steps.cache-tauri-driver.outputs.cache-hit != 'true'` guard on `cargo install tauri-driver --locked`, `pnpm test:native-smoke`, then `pnpm native:smoke:linux` with `TAURI_DRIVER_PATH: /home/runner/.cargo/bin/tauri-driver`. No `tauri-cli` cargo install, no `xvfb-run` around the pnpm step. Both new uploads use `if: failure()`, `path: .conductor/evidence/native-smoke-*`, `retention-days: 7`, `include-hidden-files: true`. **Superseded by Phase R1:** the step is now wrapped once (`xvfb-run -a pnpm native:smoke:linux`) and both uploads are `if: always()` with `if-no-files-found: ignore`.
- `e2e/README.md` — new `### Manual tray checklist (macOS and Linux)` subsection immediately after the unchanged Windows section, before `## CI`: icon present in the menu bar / status area, menu labels **Show** / **Next prayer countdown** / **Quit**, countdown refreshes within a minute, Quit closes the window with no orphan process; states plainly that CI cannot cover these because a real notification-area interaction cannot be driven from WebDriver (and macOS has no Tauri WebDriver).
- `conductor/tech-stack.md` — **not changed**: the edit was denied. The exact note intended for the end of the Testing section is reproduced under "Primary hand-off" below.

## Commands

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| Phase verification (exact brief command, primary to run) | `pnpm verify && pnpm test:native-smoke` | denied | `Permission denied: shell` — neither step executed here; do **not** infer a pass. |
| Narrow self-test subset | `node --test scripts/native/dispatch.test.mjs` | denied | `Permission denied: shell` — node is outside the executor allowlist; no test was fabricated. |
| P4.T4.1 | `git diff --name-only 7edb54e..HEAD -- src-tauri crates src` | 0 | No output (empty) — no product source changed. |
| P4.T4.2 | `git diff 7edb54e..HEAD -- package.json` | 0 | Only the `scripts` block changed — full output below. |
| P4.T4.3 | `git diff 7edb54e..HEAD -- pnpm-lock.yaml` | 0 | No output (empty) — no dependency added. |
| P4.T4.4 | grep `EXPECTED_COMMANDS: \[&str; 51\]` in `src-tauri/src/commands.rs` | 0 | 1 match, line 156: `const EXPECTED_COMMANDS: [&str; 51] = [` — output below. |
| Branch / commits | `git status --short --branch`, `git add`, `git commit -m ...` | 0 | Stayed on `chore/20261205-packaged-smoke-macos-linux`; three conventional commits; pre-commit hooks ran (biome checked the staged `package.json`, no fixes), no `--no-verify`. |
| Docs note | `edit` → `D:\Projects\muslim-companion\conductor\tech-stack.md` | denied | `Permission denied: edit` — nothing written to that file. |

No assertion failed. The two denials are recorded, not worked around, and no check was weakened to get green. Because the executor could not run any node/pnpm command, the new dispatcher self-tests are **implemented but unexecuted locally**; the primary's `pnpm test:native-smoke` is the gate.

## P4.T4 — real outputs

```
$ git diff --name-only 7edb54e..HEAD -- src-tauri crates src
(no output; exit code 0)
```

```
$ git diff 7edb54e..HEAD -- package.json
diff --git a/package.json b/package.json
index 86d452b..5d77846 100644
--- a/package.json
+++ b/package.json
@@ -22,9 +22,12 @@
     "test:diff-coverage": "node --test scripts/diff-coverage.test.mjs",
     "test:watch": "vitest",
     "test:audit": "node --test scripts/audit-cargo.test.mjs scripts/audit-pnpm.test.mjs scripts/release-workflow.test.mjs",
-    "test:native-smoke": "node --experimental-sqlite --test scripts/native-smoke.test.mjs",
+    "test:native-smoke": "node --experimental-sqlite --test scripts/native-smoke.test.mjs scripts/native/macos.test.mjs scripts/native/webdriver.test.mjs scripts/native/linux.test.mjs scripts/native/dispatch.test.mjs",
     "test:schema-compat": "node --experimental-sqlite --test scripts/schema-compat.test.mjs",
-    "native:smoke": "node --experimental-sqlite scripts/native-smoke.mjs",
+    "native:smoke": "node scripts/native-smoke-dispatch.mjs",
+    "native:smoke:windows": "node --experimental-sqlite scripts/native-smoke.mjs",
+    "native:smoke:macos": "node --experimental-sqlite scripts/native-smoke-macos.mjs",
+    "native:smoke:linux": "node --experimental-sqlite scripts/native-smoke-linux.mjs",
     "native:compat": "node --experimental-sqlite scripts/schema-compat.mjs",
     "coverage:diff": "node scripts/diff-coverage.mjs",
     "test:ci": "pnpm test:coverage && pnpm test:diff-coverage",
```

> Superseded by Phase R1: `native:smoke:linux` is now
> `node scripts/native-smoke-linux.mjs` with no flag (the entry imports `node:sqlite`
> dynamically after the host gate), and `native:smoke:macos` keeps its flag. The block
> above is the captured P4 diff, not the current `package.json`.

```
$ git diff 7edb54e..HEAD -- pnpm-lock.yaml
(no output; exit code 0)
```

```
$ grep 'EXPECTED_COMMANDS: \[&str; 51\]' src-tauri/src/commands.rs
Found 1 matches
D:\Projects\muslim-companion\src-tauri\src\commands.rs:
  Line 156:     const EXPECTED_COMMANDS: [&str; 51] = [
```

All four P4.T4 assertions pass at final code HEAD `79831f7`; the only later change is this evidence file.

## FR / AC mapping

| ID | Requirement | Evidence in this phase | Status |
| --- | --- | --- | --- |
| FR-5 | Platform-neutral dispatcher selects the host entry and forwards flags/args | `scripts/native-smoke-dispatch.mjs` table + `resolveEntry`/`spawnArgs`; `scripts/native/dispatch.test.mjs` table-driven assertions; `package.json` `native:smoke` / `native:smoke:windows` | implemented; tests not executed (denied) |
| FR-7 | Both new smokes run on PRs | `native-smoke-macos` (`macos-15-intel`, 30 min) and `native-smoke-linux` (`ubuntu-latest`, 40 min) appended to `.github/workflows/ci.yml`; existing `pull_request` + `main` push triggers untouched | implemented; CI pass unproven locally |
| FR-9 | Manual tray checklist for macOS and Linux | `e2e/README.md` new subsection with the four checks and the WebDriver limitation | implemented |
| FR-10 | No product code or IPC change | P4.T4 outputs: no `src-tauri`/`crates`/`src` diff, no lockfile diff, `EXPECTED_COMMANDS: [&str; 51]` intact | proved |
| NFR-1 | Bounded job time | `timeout-minutes: 30` (macOS) and `40` (Linux) in `ci.yml` | configured; runtime unproven locally |
| NFR-2 | `tauri-driver` is a CI tool, not a project dependency | `actions/cache@v4` + guarded `cargo install tauri-driver --locked`; no dependency in `package.json`, no lockfile diff, no `tauri-cli` install | proved statically |
| NFR-7 | Scripts/evidence outside `src/` and shipped bundle | New files live in `scripts/`; no product-source diff; evidence file lives in `conductor/tracks/.../verification/` | proved |
| AC-4 | `pnpm native:smoke` selects the host entry; non-host entries skip cleanly | Dispatcher table + package scripts + `dispatch.test.mjs`; plain-Node gate tests from previous phases remain wired | implemented; execution blocked (denied) |
| AC-5 | Failure leaves `result.json`, log and DB copies; CI upload configuration | Failure-only uploads configured on both new jobs; existing entries' artifact logic unchanged | configured; artifact not produced locally |
| AC-6 | Both new jobs appear on the PR and pass | Exact job keys/names above; primary verifies with `gh pr checks` at the pr-open gate | configured; PR check result pending primary |
| AC-9 | No IPC change, 51 commands, no new dependency | All four P4.T4 assertions above | proved |

## Primary hand-off

Denied commands (record verbatim, nothing worked around):

1. `pnpm verify && pnpm test:native-smoke` — `Permission denied: shell`. Needed to close the track with the full suite green; expected `verify` (versions, biome/tsc, vitest, audit, diff-coverage, native-smoke self-tests, schema-compat, rustfmt/clippy, cargo tests) and the repeated native-smoke self-tests to exit 0. Primary must run this exact command.
2. `node --test scripts/native/dispatch.test.mjs` — `Permission denied: shell`. Narrowest reliable subset asked for by the workflow fallback; expected four passing dispatcher tests. Primary can run it (or the full `pnpm test:native-smoke`) to confirm the new file.
3. `edit` → `D:\Projects\muslim-companion\conductor\tech-stack.md` — `Permission denied: edit`. Needed for the P4.T3 dated note; expected a single `> **Note (2026-12-05):**` paragraph inserted at the end of the Testing section, immediately before `## Distribution`, without rewriting existing notes. Primary should apply it verbatim:

> **Note (2026-12-05):** Track `20261205-packaged-smoke-macos-linux` adds two packaged-smoke layers alongside the existing Windows one. CI job `native-smoke-macos` / **macOS native smoke (launch + migration)** on `macos-15-intel` builds the `.app`, seeds a schema-v2 database and proves migration to v4, seeded-row survival and a clean SIGTERM exit; it is **launch-only** because Tauri 2 has no macOS WebDriver and WKWebView exposes no CDP, so there is no way to drive or observe the real UI there. CI job `native-smoke-linux` / **Linux native smoke (WebDriver, Xvfb)** on `ubuntu-latest` builds the release binary and drives the real UI and IPC through `tauri-driver` + `WebKitWebDriver` under `xvfb-run`, proving the logged prayer and the 2:255 bookmark survive a restart. `tauri-driver` is a cached cargo-installed CI tool, never a project dependency. The platform-neutral harness (flags, seeding, SQLite assertions, artifacts, process control, WebDriver client) lives in `scripts/native/`, imported by all three OS entries so no seed/assert/artifact logic is duplicated; `pnpm native:smoke` dispatches to the host entry and forwards its arguments. The Windows smoke still runs on every pull request. Tray icon/menu/countdown/Quit remain a **manual** per-OS checklist (see `e2e/README.md`) because a real notification-area interaction cannot be driven from WebDriver. No runtime dependency, IPC command or `src-tauri` behaviour changed; the contract stays at 51 commands.

Also pending the primary: commit that note as its own conventional commit, confirm the two new check names in `gh pr checks`, and confirm the macOS/Linux jobs pass on the PR.

## Deviations

None. The only paths changed are the brief's `Touches` paths plus this phase's evidence file; the `conductor/tech-stack.md` note was attempted within `Touches` but denied by permissions and is reported as a blocker, not silently dropped or relocated.

## Primary verification

Run by the primary on the Windows host, after applying the denied `tech-stack.md` note
(commit `024d060`, see below) on top of the executor head `5911d6f`.

| Command | Result |
| --- | --- |
| `node --test scripts/native/dispatch.test.mjs` | exit 0 - 4 tests, 4 pass (121 ms) |
| `pnpm test:native-smoke` | **exit 0 - 73 tests, 73 pass, 0 fail** (1.0 s; 69 from Phases 1-3 plus the 4 dispatcher cases) |
| `pnpm verify` | **exit 0** (versions, check:ui, 552 Vitest tests, audit, diff-coverage, native-smoke self-tests, schema-compat, rustfmt/clippy, cargo tests) |
| `git status --porcelain` | empty - tree clean |

### Applied on the primary's side

- `conductor/tech-stack.md`: the dated `> **Note (2026-12-05):**` paragraph from the
  hand-off section was inserted verbatim at the end of the Testing section, immediately
  before `## Distribution`, and committed as `docs(conductor): record the packaged smoke
  layers in the tech stack`. P4.T3 is therefore complete; the executor's `partial` status
  was a permissions artefact, not missing work.

### What is proven here vs. at the PR gate

- Proven locally: dispatcher table (win32/darwin get `--experimental-sqlite`, linux does
  not, unknown hosts exit 1 with `native-smoke: unsupported platform <id>`), argument
  forwarding, the whole self-test suite, `pnpm verify`, and all four P4.T4 assertions
  (no `src-tauri`/`crates`/`src` diff against base `7edb54e`, no `pnpm-lock.yaml` or
  `Cargo.lock` diff, `EXPECTED_COMMANDS: [&str; 51]` at `commands.rs:156`, package.json
  diff only in `scripts`).
- Not provable here: the two new CI jobs. `ci.yml` triggers on `pull_request` and pushes
  to `main`, so `native-smoke-macos` (macos-15-intel) and `native-smoke-linux`
  (ubuntu-latest) first execute on this branch's PR. AC-2, AC-3 and AC-6 are recorded
  from `gh pr checks` at the pr-open gate, not from this phase.
