import { type KeyboardEvent, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), ' + '[tabindex]:not([tabindex="-1"])';

const BINDING_IDS = ['palette', 'sheet', 'move', 'jump', 'run', 'close'] as const;

export interface ShortcutSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Presentation-only dialog listing the app-wide bindings. The shortcuts
 * themselves are registered by `useGlobalShortcuts` in the layout.
 */
export function ShortcutSheet({ open, onClose }: ShortcutSheetProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    // Focus the first control rather than the container so Shift+Tab cannot
    // escape the dialog before the Tab trap runs.
    const first = dialog?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? dialog)?.focus();
    return () => previous?.focus();
  }, [open]);

  if (!open) return null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || active === dialogRef.current)) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/40 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="w-full max-w-md space-y-3 rounded-lg border border-border bg-background p-4 shadow-lg focus:outline-none"
      >
        <h2 id={titleId} className="font-heading text-base font-semibold">
          {t('commands.sheet.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('commands.sheet.description')}</p>
        <dl className="divide-y text-sm">
          {BINDING_IDS.map((id) => (
            <div key={id} className="flex items-center justify-between gap-4 py-2">
              <dt>{t(`commands.sheet.keys.${id}`)}</dt>
              <dd className="shrink-0 rounded border border-border px-2 py-0.5 font-mono text-xs">
                {t(`commands.sheet.bindings.${id}`)}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex justify-end pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {t('commands.sheet.close')}
          </Button>
        </div>
      </div>
    </div>
  );
}
