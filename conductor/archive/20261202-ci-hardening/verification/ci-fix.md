# CI follow-up: Windows native smoke CDP startup

Date: 2026-12-03

## Failure

PR #7 run `46855074460`, job `Windows native smoke (migration + IPC)`:

- Both app launches timed out after 120000 ms waiting for WebView2 CDP:
  `TypeError: fetch failed`.
- `app.log` / `app-retry.log` were empty; `result.json` had
  `ok: false`, `startupAttempts: []`, no console/page errors.
- Retry restored the schema-v2 seed correctly.

The harness passed locally with the same code, so the launch mechanism, not the
migration assertions, was the difference.

## Cause

`src-tauri/tauri.conf.json` already sets an explicit window
`additionalBrowserArgs` (`--autoplay-policy=no-user-gesture-required`). Wry
passes that explicit value to the WebView2 environment and does not merge the
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` environment variable. Current WebView2
builds, including elevated/hosted hosts, also ignore the environment variable
for remote debugging. The requested CDP port therefore never opened on CI.

## Fix

`scripts/native-smoke.mjs` now:

1. picks one free port before building;
2. writes a temporary Tauri config into the run's artifact directory that copies
   the base `app.windows` array (arrays merge by replacement) and appends
   `--remote-debugging-port=<port>` to each window's explicit
   `additionalBrowserArgs`;
3. builds with `pnpm tauri build --config <generated> --no-bundle`;
4. launches and retries on that port, with the WebView2 profile still isolated by
   `WEBVIEW2_USER_DATA_FOLDER`.

The obsolete environment-variable mechanism was removed. `e2e/README.md` now
describes the generated config and the retained-port retry.

## Verification

- `pnpm test:native-smoke`: 18/18.
- `pnpm native:smoke` (env variable absent): build plus first run and restart
  passed; CDP attached on the generated port, schema 2 -> 3, six Today rows,
  real `log_prayer`, restart read-back, zero console/page errors, cleanup
  `deleted=true`.
- `pnpm check:ui`: Biome 158 files clean; tsc clean.

The hosted Windows job is the final proof; this file records the local fix and
the PR check result is tracked on PR #7.
