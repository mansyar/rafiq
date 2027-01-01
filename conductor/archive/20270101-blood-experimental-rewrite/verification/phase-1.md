# Phase 1 Verification — Blood package scaffold, locked deps, reused content, parity fixtures

- **Track:** `20270101-blood-experimental-rewrite`
- **Phase:** 1
- **Date:** 2027-01-01
- **Branch:** `refactor/20270101-blood-experimental-rewrite`
- **Base commit:** `56354f294a68ded7b56aefa39401199b42351ec1`
- **Head commit:** `1448c859dcf471c8a6834051fc9f10c1d5952a71`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| deps | `blood pkg lock` (in `blood/`) | 0 | 26 verified dependencies (`ui`: ffi 13 c_sources/20 libs; `ui.app`: ffi via `ui`) |
| deps | `blood pkg fetch` | 0 | Same 26 verified; fetched at compiler tag `v0.0.26` |
| deps | `blood pkg why ui` / `sql.sqlite` / `http.tls` | 0 | All sources `https://github.com/anomalyco/blood.git`, tag `v0.0.26`, rev `5e39bf1df33b`; caps/FFI as declared in `package.blood` |
| gate | `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe` | 0 | `ok: check`; `ok: 0 lint findings`; `picked=8 executed=7 passed=8 failed=0 refused=0 cached=1`; `ok: built rafiq.main -> build/rafiq.exe` |
| smoke | `.\build\rafiq.exe` | 0 | Prints `hello from rafiq` |
| fixtures | PowerShell `ConvertFrom-Json` over `testdata/*.json` + SHA-256 of `backup.json` canonical string | 0 | All 6 fixtures parse; hash match `True` (independent known-answer check) |

## Acceptance criteria

| ID | Criterion (Phase 1 slice) | Evidence | Status |
| --- | --- | --- | --- |
| FR-3 | Reused bundled content present under `blood/assets` with attribution preserved | `blood/assets/**` copies (quran, cities, daily, hijri-events, icons); `blood/assets/ATTRIBUTION.md` + `blood/assets/quran/ATTRIBUTION.md` point at canonical root record | met (loader itself is a later phase) |
| FR-20 | FFI only via first-party packages behind declared authority; no app-level `std.Unsafe` | `package.blood` declares `allow_ffi` only on `ui`/`ui.app` Deps; no `.blood` FFI in app code | met for scaffold |
| NFR-1 | Zero third-party dependencies; only Blood std + first-party `anomalyco/blood` + local `blood/` code | `blood pkg why` spot checks + `package.lock`: all sources `anomalyco/blood.git` @ `v0.0.26`; no `.Git`/`.Path` deps; `blood/` has no npm/Cargo manifests or C/JS/TS/RS app sources | met |
| NFR-4 | Gates run non-interactively; tests exist for fixtures | Exact gate command exit 0 (above); 7 new fixture tests in `blood/main_tests.blood` + 1 inline scaffold test, all passing | met for scaffold |
| NFR-5 | No `blood lint` warnings; minimal caps | `ok: 0 lint findings`; per-dep caps copied exactly from each package's printed authority requirement; grants only for `http`→`schedule`/`tls`/`tls.io` | met |
| NFR-7 | Attribution retained; experimental status/provenance documented | Root `ATTRIBUTION.md` remains canonical and is referenced from `blood/assets/ATTRIBUTION.md`, `blood/assets/quran/ATTRIBUTION.md`, and `blood/README.md` | met |
| AC-3 | Quran invariants encoded as test vectors (114 surahs, 6236 ayahs, search/clamp cases) | `blood/testdata/quran.json` transcribed from `crates/rafiq-core/src/quran/{mod,search}.rs` tests; counts asserted by `main_tests.blood` | fixture-level met; behavioural proof lands with the Quran phase |
| AC-10 | Dependency audit clean; `blood build` links only allowed OS libs and produces a runnable Windows binary | `blood pkg why`/`package.lock` audit (above); gate build exit 0; `build/rafiq.exe` smoke-run prints greeting | met for minimal entry |
| AC-13 | `blood build` from clean checkout after `blood pkg fetch` with only Blood commands; README in `blood/` | Gate run uses only `blood` commands after `blood pkg fetch`; `blood/README.md` documents layout/commands/policy/gotchas. Full parity matrix and root doc sync are later-phase/integration work | partial (Phase 1 slice met) |

## Evidence paths

- `D:\Projects\muslim-companion\blood\package.blood`
- `D:\Projects\muslim-companion\blood\package.lock`
- `D:\Projects\muslim-companion\blood\main.blood`
- `D:\Projects\muslim-companion\blood\main_tests.blood`
- `D:\Projects\muslim-companion\blood\README.md`
- `D:\Projects\muslim-companion\blood\assets\` (13 files incl. icons and attribution pointers)
- `D:\Projects\muslim-companion\blood\testdata\` (`prayer.json`, `hijri.json`, `daily.json`, `quran.json`, `log.json`, `backup.json`)
- Commits: `ac1f4982a3f7c154561f00a953b1ea1e15536426` (P1.T1), `5c88fe8c45466af773d2a1364e16c09c6ade8042` (P1.T2), `623456b1452fda01daec9a235a1ef26837309c60` (P1.T3), `6fec7baf1cc261eb73cac61070702cd6d25547cd` (P1.T4), `1448c859dcf471c8a6834051fc9f10c1d5952a71` (docs/.gitattributes follow-up)

## Deviations

- `blood/package.blood` — `ui.desktop` is intentionally absent from the Phase 1 manifest/lock. At Blood 0.0.26 it locks, fetches, type-checks and passes `blood test --engine vm`, but native emit (`blood test`, `blood build`) refuses its `desktop_win.c` on this Windows host (`__asm__` in MSVC-target Windows SDK headers during the C scan; `--target windows-x64` fails identically, GNU triples are unrecognized). Keeping it would break the mandated green native gate on the minimal entry. Re-add in the phase that first needs clipboard/links/dialogs via `blood pkg add ui.desktop --allow-ffi && blood pkg lock`; that phase must solve or upgrade past the refusal. Documented in `blood/README.md`.
- `blood/main_tests.blood` — fixture sanity test file under `blood/**` but not one of the named Touches paths (brief anticipated this shape, e.g. `main_tests.blood`/`fixtures.blood`).
- `blood/.gitattributes` — tooling-generated (`* text=auto eol=lf`, written by Blood auto-sync during check/test); committed so later phases do not see perpetual untracked noise.
- `blood/assets/quran/quran.json` — lefthook/biome pre-commit added one trailing LF byte; all other bytes identical to `src-tauri/assets/quran/quran.json` (verified byte-prefix + parsed-content equality: 114 surahs, per-surah ayah counts equal). Wording in `blood/README.md` and `blood/assets/ATTRIBUTION.md` corrected accordingly.

## Notes

- `ui.app` Dep carries `allow_ffi: true` even though `blood pkg add ui.app` prints it without one; without it `blood check` rejects 38 definitions (`service_wiring`, missing `ui.WindowHost` FFI service). Recorded in `blood/README.md`.
- Transitive authority grants have no `blood pkg add` flag: printed `Grant { via: [...] }` lines were hand-edited into `package.blood`, then `blood pkg lock` re-verified (26 deps). Direct Deps for `sql`, `sql.sqlite`, `bsqlite`, `http`, `http.tls` cover their own edges, so only the three `http` grants remain.
- Backup fixture known-answer: `payload_sha256 = fb65e449984176596733f840bc093081f3cbcb5da2d57d2df61d3ecd932be543` over the sorted-key canonical JSON of the seeded example (Rust `seeded_conn` rows), computed independently in PowerShell and re-verified from the committed file.
- `src-tauri/` untouched (`git status` showed only `blood/`); `.rafiqpack` files deliberately not copied; `blood/build/` and `blood/.blood/` remain gitignored and uncommitted.
- This evidence file is left uncommitted for the primary agent, per executor contract.

## Primary verification

- **Primary verified:** 2027-01-01
- **Command:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe`
- **Exit code:** 0
- **Result:** `ok: check`; `ok: 0 lint findings`; `ok listed=0 picked=8 executed=7 passed=8 failed=0 skipped=0 refused=0 cached=1`; `ok: built rafiq.main -> build/rafiq.exe`
- **Working tree:** clean apart from this evidence file (now staged with the phase state commit)
- **Diff vs base:** 27 files, all under `blood/`; outside-Touches deviations accepted: `blood/.gitattributes` (tooling-generated), `blood/AGENTS.md` (package scaffold from `blood new`), `blood/main_tests.blood` (fixture tests required by P1.T3.3). No state or secret violations.
- **Squash:** allowed (`can_squash: true`), all 5 reported commits squashed into the phase checkpoint.
- **Acceptance:** Phase 1 slice of covered ACs/FRs accepted; full AC-3/AC-13 behavioural/parity completion remains scheduled for later phases.
