# Phase R2 verification — CI package fix

Trigger: the `Linux native smoke (WebDriver, Xvfb)` job on PR #27 failed in 43 s, before the
smoke ran, at `Install WebKitGTK, WebDriver and Xvfb`:

```
E: Package 'webkit2gtk-driver' has no installation candidate
However the following packages replace it:
  webkitgtk-webdriver
```

`ubuntu-latest` now resolves to Ubuntu 24.04, where WebKitGTK 2.44 renamed the source package
and the WebDriver binary package is `webkitgtk-webdriver`; `webkit2gtk-driver` survives only as
a replaced name with no candidate. The 24.04 image already has `libwebkit2gtk-4.1-dev`, and the
install step failed on that single package name, so nothing else in the list was wrong.

## Fix

`.github/workflows/ci.yml`, Linux job install step:

```
- ... libgtk-3-dev webkit2gtk-driver xvfb
+ ... libgtk-3-dev webkitgtk-webdriver xvfb
```

No script change: `tauri-driver` discovers `WebKitWebDriver` on `PATH`, and the package installs
`/usr/bin/WebKitWebDriver`.

## Evidence

| Item | Before | After |
| --- | --- | --- |
| Linux job | run 47490346113 / job 145581412499 — `fail` 43 s, exit 100 at the apt step | recorded from `gh pr checks` after the fix push |
| Same workflow, other jobs | Windows `pass` 7m32s, macOS `pass` 9m16s, Rust/Frontend/Accessibility/coverage/audit/E2E all `pass` | unchanged |

The `## Amendments` section of `spec.md` gains A4: FR-7's "install the WebKit WebDriver" is
satisfied by `webkitgtk-webdriver`, the package that provides that binary on the runner image;
the requirement is about the binary being present, not the Debian package name.
