// Shared Vitest setup: registers jest-dom matchers (toBeInTheDocument,
// toBeDisabled, ...) and unmounts rendered trees between tests. Loaded via
// `setupFiles` in vite.config.ts. The DOM-only imports are loaded lazily
// and only in a DOM environment, so pure-node suites (the majority) do not
// pay the React Testing Library import cost per isolated file.

import { afterEach, vi } from 'vitest';

// jsdom's HTMLMediaElement is a stub that reports every play/pause call as
// "Not implemented", which floods test output and can hide real media errors.
// Install inert implementations so audio-driven tests stay quiet; tests that
// need to assert playback can still spy on these functions.
if (typeof HTMLMediaElement !== 'undefined') {
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
}

if (typeof window !== 'undefined') {
  const [{ cleanup }] = await Promise.all([
    import('@testing-library/react'),
    import('@testing-library/jest-dom/vitest'),
  ]);
  afterEach(() => {
    cleanup();
  });
}
