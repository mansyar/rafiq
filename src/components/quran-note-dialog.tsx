import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BOOKMARK_NOTE_MAX_CHARS } from '@/lib/quran-notes';
import { cn } from '@/lib/utils';

export interface NoteEditorDialogProps {
  open: boolean;
  title: string;
  description?: string;
  initialNote: string | null;
  maxLength: number;
  /** The note query is still loading. */
  loading?: boolean;
  /** A save/clear mutation is running. */
  pending?: boolean;
  /** Localized mutation error. */
  error?: string | null;
  /** Localized query error; hides the editor when the note is unknown. */
  loadError?: string | null;
  testId?: string;
  onSave: (note: string) => void;
  onClear: () => void;
  onCancel: () => void;
}

const FOCUSABLE =
  'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Shared modal editor for ayah and surah notes. Traps focus, restores it on
 * close, cancels on Escape, and keeps Clear disabled when there is no note
 * (NFR-5, FR-3, FR-4).
 */
export function NoteEditorDialog({
  open,
  title,
  description,
  initialNote,
  maxLength,
  loading = false,
  pending = false,
  error = null,
  loadError = null,
  testId,
  onSave,
  onClear,
  onCancel,
}: NoteEditorDialogProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const draftEdited = useRef(false);
  const titleId = useId();
  const counterId = useId();

  // Seed the draft while it is untouched. A note that arrives after the dialog
  // opens (a pending snapshot resolving) must never replace typed text.
  useEffect(() => {
    if (!open) {
      draftEdited.current = false;
      return;
    }
    if (draftEdited.current) return;
    setDraft(initialNote ?? '');
  }, [open, initialNote]);

  // Move focus into the dialog whenever it opens and restore it on close.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const target = textareaRef.current ?? dialogRef.current;
    target?.focus();
    return () => previous?.focus();
  }, [open]);

  // A loading dialog holds focus on its only button, which unmounts when the
  // note arrives. Move focus into the editor as soon as it is ready.
  useEffect(() => {
    if (!open || loading || loadError !== null) return;
    textareaRef.current?.focus();
  }, [open, loading, loadError]);

  // While a save/clear mutation runs, Save and Clear disable and the browser
  // drops their focus to <body>. Keep keyboard focus inside the dialog (the
  // same pending-focus contract as ConfirmDialog) so Escape still cancels.
  useEffect(() => {
    if (!open || !pending || loading || loadError !== null) return;
    textareaRef.current?.focus();
  }, [open, pending, loading, loadError]);

  if (!open) return null;

  const hasNote = (initialNote ?? '').trim().length > 0;
  const unchanged = draft.trim() === (initialNote ?? '').trim();
  const notReady = loading || loadError !== null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    // A pending action disables the confirming controls: hold focus in place
    // like ConfirmDialog does instead of walking through a changing control set.
    if (pending) {
      event.preventDefault();
      return;
    }

    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/40 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={testId}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg rounded-xl border bg-card p-5 shadow-xl focus:outline-none"
      >
        <h2 id={titleId} className="font-heading text-lg">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}

        {notReady ? (
          <div className="mt-4 space-y-3">
            {loading && (
              <p role="status" className="text-sm text-muted-foreground">
                {t('quran.notes.loading')}
              </p>
            )}
            {loadError && (
              <p role="alert" className="text-sm text-destructive">
                {loadError}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <textarea
              ref={textareaRef}
              value={draft}
              maxLength={maxLength * 2}
              aria-label={title}
              aria-describedby={counterId}
              onChange={(event) => {
                draftEdited.current = true;
                setDraft(event.target.value);
              }}
              className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            <p id={counterId} className="text-right text-xs tabular-nums text-muted-foreground">
              {t('quran.notes.counter', { count: Array.from(draft).length, max: maxLength })}
            </p>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {hasNote && (
                <button
                  type="button"
                  onClick={onClear}
                  disabled={pending}
                  className={cn(
                    'mr-auto rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                    'hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
                    'disabled:cursor-not-allowed disabled:opacity-50',
                  )}
                >
                  {t('quran.notes.clear')}
                </button>
              )}
              <button
                type="button"
                onClick={onCancel}
                className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => onSave(draft)}
                disabled={unchanged || pending}
                className={cn(
                  'rounded-md bg-gold-500 px-3 py-1.5 text-sm font-medium text-white transition-colors',
                  'hover:bg-gold-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                )}
              >
                {pending ? t('quran.notes.saving') : t('quran.notes.save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export interface QuranNoteDialogProps {
  open: boolean;
  ayah: number;
  initialNote: string | null;
  pending?: boolean;
  error?: string | null;
  onSave: (note: string) => void;
  onClear: () => void;
  onCancel: () => void;
}

/** Ayah note editor with the 500-character bookmark-note limit. */
export function QuranNoteDialog({
  open,
  ayah,
  initialNote,
  pending = false,
  error = null,
  onSave,
  onClear,
  onCancel,
}: QuranNoteDialogProps) {
  const { t } = useTranslation();

  return (
    <NoteEditorDialog
      open={open}
      title={t('quran.notes.ayahTitle', { ayah })}
      description={t('quran.notes.ayahDescription')}
      initialNote={initialNote}
      maxLength={BOOKMARK_NOTE_MAX_CHARS}
      pending={pending}
      error={error}
      testId="quran-note-dialog"
      onSave={onSave}
      onClear={onClear}
      onCancel={onCancel}
    />
  );
}
