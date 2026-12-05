/**
 * Shared native-smoke CLI flags and host gating.
 *
 * Every OS entry parses the same flags; unknown flags are rejected so a typo
 * cannot silently skip a check.
 */

/** Default evidence root, relative to the repository. */
export const DEFAULT_ARTIFACTS_DIR = '.conductor/evidence';

/** Node platform id to the label used in the skip message. */
export const PLATFORM_LABELS = Object.freeze({
  win32: 'Windows',
  darwin: 'macOS',
  linux: 'Linux',
});

/**
 * Parses CLI flags. Unknown flags are rejected so a typo cannot silently skip
 * a check.
 *
 * @param {string[]} argv
 * @returns {{skipBuild: boolean, keepData: boolean, artifacts: string, platform: string | null}}
 */
export function parseArgs(argv) {
  const options = {
    skipBuild: false,
    keepData: false,
    artifacts: DEFAULT_ARTIFACTS_DIR,
    platform: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--skip-build') {
      options.skipBuild = true;
    } else if (arg === '--keep-data') {
      options.keepData = true;
    } else if (arg === '--artifacts') {
      const value = argv[index + 1];
      if (!value) throw new Error('--artifacts requires a directory');
      options.artifacts = value;
      index += 1;
    } else if (arg === '--platform') {
      const value = argv[index + 1];
      if (!value) throw new Error('--platform requires a platform');
      options.platform = value;
      index += 1;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return options;
}

/**
 * Decides whether an entry should run on the current host. Callers print
 * `message` and exit 0 when `skip` is true.
 *
 * @param {string} platform Target Node platform id (`win32`, `darwin`, `linux`).
 * @param {string} current Current Node platform id.
 * @returns {{skip: boolean, message: string | null}}
 */
export function platformGate(platform, current) {
  if (platform === current) return { skip: false, message: null };
  const label = PLATFORM_LABELS[platform] ?? platform;
  return { skip: true, message: `native-smoke: skipped (${label} only)` };
}
