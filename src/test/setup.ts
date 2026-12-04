// Shared Vitest setup: registers jest-dom matchers (toBeInTheDocument,
// toBeDisabled, ...) and unmounts rendered trees between tests. Loaded via
// `setupFiles` in vite.config.ts. Environment-agnostic — harmless for
// node-env lib tests.

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// jsdom's HTMLMediaElement is a stub that reports every play/pause call as
// "Not implemented", which floods test output and can hide real media errors.
// Install inert implementations so audio-driven tests stay quiet; tests that
// need to assert playback can still spy on these functions.
if (typeof HTMLMediaElement !== 'undefined') {
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
}

afterEach(() => {
  cleanup();
});
