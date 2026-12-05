import { useEffect } from 'react';

export interface GlobalShortcutHandlers {
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
}

const TEXT_ENTRY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * One window-level keydown listener for the two app-wide shortcuts. Mounted by
 * the authenticated layout so the bindings work on every route.
 */
export function useGlobalShortcuts({
  onOpenPalette,
  onOpenShortcuts,
}: GlobalShortcutHandlers): void {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.isComposing) return;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        // FR-10: a shortcut must never pull focus out of an open dialog, nor
        // stack the palette on top of the (non-modal) prayer prompt.
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        if (document.querySelector('[data-prayer-prompt]')) return;
        event.preventDefault();
        onOpenPalette();
        return;
      }

      if (event.key !== '?') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (TEXT_ENTRY_TAGS.has(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      onOpenShortcuts();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenPalette, onOpenShortcuts]);
}
