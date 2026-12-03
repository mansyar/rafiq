import { Bookmark, BookmarkCheck, NotebookPen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export interface QuranBookmarkControlProps {
  /** The ayah these controls belong to; part of every accessible name. */
  ayah: number;
  bookmarked: boolean;
  hasNote: boolean;
  /** A bookmark or note mutation is currently running for this ayah. */
  pending?: boolean;
  /** The persisted bookmark state is unknown (query loading or failed). */
  disabled?: boolean;
  onToggleBookmark: () => void;
  onEditNote: () => void;
}

/**
 * Two sibling icon buttons for one ayah: bookmark toggle and note editor.
 * Rendered in the card footer so they never sit inside the recitation button
 * and never overlap the Arabic text (FR-2, NFR-10).
 */
export function QuranBookmarkControl({
  ayah,
  bookmarked,
  hasNote,
  pending = false,
  disabled = false,
  onToggleBookmark,
  onEditNote,
}: QuranBookmarkControlProps) {
  const { t } = useTranslation();
  const actionsDisabled = disabled || pending;

  const bookmarkLabel = bookmarked
    ? t('quran.bookmarks.remove', { ayah })
    : t('quran.bookmarks.add', { ayah });
  const noteLabel = bookmarked
    ? t('quran.notes.editAction', { ayah })
    : t('quran.notes.addAction', { ayah });

  const buttonClass = cn(
    'inline-flex size-8 items-center justify-center rounded-md border bg-card transition-colors',
    'hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
    'disabled:cursor-not-allowed disabled:opacity-50',
  );

  return (
    <div className="flex items-center gap-1" data-testid={`ayah-bookmark-controls-${ayah}`}>
      {hasNote && (
        <span className="mr-1 inline-flex items-center gap-1 rounded bg-gold-500/10 px-1.5 py-0.5 text-[0.65rem] font-medium text-gold-700 dark:text-gold-200">
          <NotebookPen className="size-3" aria-hidden="true" />
          {t('quran.notes.present')}
        </span>
      )}
      <button
        type="button"
        onClick={onToggleBookmark}
        disabled={actionsDisabled}
        aria-pressed={bookmarked}
        aria-label={bookmarkLabel}
        className={cn(
          buttonClass,
          bookmarked && 'border-gold-500 text-gold-700 dark:text-gold-200',
        )}
      >
        {bookmarked ? (
          <BookmarkCheck className="size-4" aria-hidden="true" />
        ) : (
          <Bookmark className="size-4" aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        onClick={onEditNote}
        disabled={actionsDisabled}
        aria-label={noteLabel}
        className={cn(buttonClass, hasNote && 'border-gold-500 text-gold-700 dark:text-gold-200')}
      >
        <NotebookPen className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
