import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, NotebookPen } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { QuranNoteDialog } from '@/components/quran-note-dialog';
import { QuranSurahNoteDialog } from '@/components/quran-surah-note-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { listSurahs, type Surah } from '@/lib/quran';
import {
  getQuranSurahNote,
  groupBookmarksBySurah,
  listQuranBookmarks,
  normalizeBookmarkNote,
  normalizeSurahNote,
  type QuranBookmark,
  type QuranBookmarkGroup,
  quranNotesKeys,
  removeQuranBookmark,
  setQuranBookmarkNote,
  setQuranSurahNote,
} from '@/lib/quran-notes';

function formatDate(value: string, locale: 'en' | 'id'): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

interface BookmarkGroupProps {
  group: QuranBookmarkGroup;
  surah: Surah | undefined;
  locale: 'en' | 'id';
  onEditNote: (bookmark: QuranBookmark) => void;
  onDelete: (bookmark: QuranBookmark) => void;
  deletingKey: string | null;
}

/**
 * One Mushaf-order surah group. Kept as a component so its surah-note query
 * and mutation hooks are not called inside a loop (FR-8).
 */
function BookmarkGroup({
  group,
  surah,
  locale,
  onEditNote,
  onDelete,
  deletingKey,
}: BookmarkGroupProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const headingId = useId();
  const [noteOpen, setNoteOpen] = useState(false);

  const noteQuery = useQuery({
    queryKey: quranNotesKeys.surahNote(group.surahId),
    queryFn: () => getQuranSurahNote(group.surahId),
  });
  const noteMutation = useMutation({
    mutationFn: (note: string) => setQuranSurahNote(group.surahId, normalizeSurahNote(note)),
    onSuccess: () => {
      setNoteOpen(false);
      void queryClient.invalidateQueries({ queryKey: quranNotesKeys.surahNote(group.surahId) });
    },
  });

  const title = surah
    ? `${group.surahId}. ${surah.name_transliteration} — ${
        locale === 'id' ? surah.name_id : surah.name_en
      }`
    : `${group.surahId}`;
  const surahName = surah?.name_transliteration ?? String(group.surahId);
  const note = noteQuery.data?.note ?? null;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <h3 id={headingId} className="font-heading text-lg">
          {title}
        </h3>
        {surah && (
          <span
            dir="rtl"
            lang="ar"
            className="shrink-0 font-arabic text-lg leading-none text-ink-800 dark:text-ink-100"
          >
            {surah.name_ar}
          </span>
        )}
      </div>

      <div className="rounded-lg border bg-muted/20 p-3">
        {noteQuery.isLoading && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('quran.notes.loading')}
          </p>
        )}
        {noteQuery.isError && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-destructive" role="alert">
              {t('quran.notes.loadError', { message: String(noteQuery.error) })}
            </p>
            <button
              type="button"
              onClick={() => void noteQuery.refetch()}
              aria-label={t('quran.bookmarksView.retryNote', { surah: surahName })}
              className="rounded-md border bg-card px-2.5 py-1 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              {t('quran.notes.retry')}
            </button>
          </div>
        )}
        {!noteQuery.isLoading && !noteQuery.isError && (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t('quran.bookmarksView.surahNoteLabel')}
              </p>
              {note ? (
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink-800 dark:text-ink-100">
                  {note}
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t('quran.bookmarksView.surahNoNote')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              aria-label={
                note
                  ? t('quran.bookmarksView.surahEdit', { surah: surahName })
                  : t('quran.bookmarksView.surahAdd', { surah: surahName })
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              <NotebookPen className="size-4" aria-hidden="true" />
              {note ? t('quran.bookmarksView.editNoteShort') : t('quran.notes.surahAdd')}
            </button>
          </div>
        )}
      </div>

      <ul aria-label={title} className="divide-y divide-border rounded-lg border">
        {group.bookmarks.map((bookmark) => {
          const key = `${bookmark.surah_id}:${bookmark.ayah_number}`;
          const deleting = deletingKey === key;
          return (
            <li
              key={bookmark.ayah_number}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
              data-testid={`bookmark-${key}`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/quran/${bookmark.surah_id}?ayah=${bookmark.ayah_number}`}
                    aria-label={t('quran.bookmarksView.jump', {
                      surah: surahName,
                      ayah: bookmark.ayah_number,
                    })}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-gold-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 dark:text-gold-200"
                  >
                    <Bookmark className="size-3.5" aria-hidden="true" />
                    {t('quran.bookmarksView.ayah', { ayah: bookmark.ayah_number })}
                  </Link>
                  {bookmark.note && (
                    <span className="inline-flex items-center gap-1 rounded bg-gold-500/10 px-1.5 py-0.5 text-[0.65rem] font-medium text-gold-700 dark:text-gold-200">
                      <NotebookPen className="size-3" aria-hidden="true" />
                      {t('quran.notes.present')}
                    </span>
                  )}
                  <time
                    dateTime={bookmark.updated_at}
                    className="text-xs tabular-nums text-muted-foreground"
                  >
                    {formatDate(bookmark.updated_at, locale)}
                  </time>
                </div>
                {bookmark.note && (
                  <p className="whitespace-pre-wrap text-sm text-ink-800 dark:text-ink-100">
                    {bookmark.note}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEditNote(bookmark)}
                  disabled={deleting}
                  aria-label={t('quran.bookmarksView.editNote', {
                    surah: surahName,
                    ayah: bookmark.ayah_number,
                  })}
                  className="rounded-md border bg-card px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t('quran.bookmarksView.editNoteShort')}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(bookmark)}
                  disabled={deleting}
                  aria-label={t('quran.bookmarksView.delete', {
                    surah: surahName,
                    ayah: bookmark.ayah_number,
                  })}
                  className="rounded-md border border-destructive/40 bg-card px-2.5 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t('quran.bookmarksView.deleteShort')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <QuranSurahNoteDialog
        open={noteOpen}
        surahName={surahName}
        note={note}
        loading={noteQuery.isLoading}
        loadError={
          noteQuery.isError
            ? t('quran.notes.loadError', { message: String(noteQuery.error) })
            : null
        }
        pending={noteMutation.isPending}
        error={
          noteMutation.isError
            ? t('quran.notes.saveError', { message: String(noteMutation.error) })
            : null
        }
        onSave={(value) => noteMutation.mutate(value)}
        onClear={() => noteMutation.mutate('')}
        onCancel={() => {
          noteMutation.reset();
          setNoteOpen(false);
        }}
      />
    </section>
  );
}

export function QuranBookmarks() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const locale = i18n.language === 'id' ? 'id' : 'en';
  const [noteTarget, setNoteTarget] = useState<QuranBookmark | null>(null);

  const bookmarksQuery = useQuery({
    queryKey: quranNotesKeys.bookmarks(),
    queryFn: listQuranBookmarks,
  });

  const surahsQuery = useQuery({
    queryKey: ['quran-list'],
    queryFn: listSurahs,
    staleTime: 1000 * 60 * 60,
  });

  const deleteMutation = useMutation({
    mutationFn: (bookmark: QuranBookmark) =>
      removeQuranBookmark(bookmark.surah_id, bookmark.ayah_number),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: quranNotesKeys.bookmarks() });
    },
  });

  const noteMutation = useMutation({
    mutationFn: ({ bookmark, note }: { bookmark: QuranBookmark; note: string }) =>
      // Clearing sends an empty note, which keeps the bookmark (FR-3).
      setQuranBookmarkNote(
        bookmark.surah_id,
        bookmark.ayah_number,
        normalizeBookmarkNote(note) ?? '',
      ),
    onSuccess: () => {
      setNoteTarget(null);
      void queryClient.invalidateQueries({ queryKey: quranNotesKeys.bookmarks() });
    },
  });

  const groups = groupBookmarksBySurah(bookmarksQuery.data ?? []);
  const surahsById = new Map((surahsQuery.data ?? []).map((surah) => [surah.id, surah]));
  const retrying = bookmarksQuery.isFetching || surahsQuery.isFetching;

  return (
    <section aria-labelledby="page-quran-bookmarks" className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle id="page-quran-bookmarks" className="font-heading text-2xl">
                {t('quran.bookmarksView.title')}
              </CardTitle>
              <p className="text-sm text-muted-foreground">{t('quran.bookmarksView.subtitle')}</p>
            </div>
            <Link
              to="/quran"
              className="inline-flex shrink-0 items-center text-sm font-medium text-gold-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 dark:text-gold-200"
            >
              ← {t('quran.title')}
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {bookmarksQuery.isLoading && (
            <p role="status" className="text-sm text-muted-foreground">
              {t('quran.bookmarksView.loading')}
            </p>
          )}

          {bookmarksQuery.isError && (
            <div
              role="alert"
              data-testid="bookmarks-page-error"
              className="flex flex-col items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <p>
                {t('quran.bookmarksView.error', {
                  message: String(bookmarksQuery.error),
                })}
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={retrying}
                onClick={() => void bookmarksQuery.refetch()}
              >
                {retrying ? t('common.retrying') : t('quran.bookmarksView.retry')}
              </Button>
            </div>
          )}

          {deleteMutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t('quran.bookmarksView.deleteError', {
                message: String(deleteMutation.error),
              })}
            </p>
          )}

          {!bookmarksQuery.isLoading && !bookmarksQuery.isError && groups.length === 0 && (
            <div className="space-y-2 rounded-lg border border-dashed p-6 text-center">
              <p className="font-medium">{t('quran.bookmarksView.emptyTitle')}</p>
              <p className="text-sm text-muted-foreground">{t('quran.bookmarksView.emptyHint')}</p>
              <Link
                to="/quran"
                className="inline-flex text-sm font-medium text-gold-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 dark:text-gold-200"
              >
                {t('quran.bookmarksView.browse')}
              </Link>
            </div>
          )}

          {groups.length > 0 && (
            <div className="space-y-6">
              {groups.map((group, index) => (
                <div key={group.surahId} className="space-y-6">
                  {index > 0 && <Separator />}
                  <BookmarkGroup
                    group={group}
                    surah={surahsById.get(group.surahId)}
                    locale={locale}
                    onEditNote={setNoteTarget}
                    onDelete={(bookmark) => deleteMutation.mutate(bookmark)}
                    deletingKey={
                      deleteMutation.isPending && deleteMutation.variables
                        ? `${deleteMutation.variables.surah_id}:${deleteMutation.variables.ayah_number}`
                        : null
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {noteTarget && (
        <QuranNoteDialog
          open
          ayah={noteTarget.ayah_number}
          initialNote={noteTarget.note}
          pending={noteMutation.isPending}
          error={
            noteMutation.isError
              ? t('quran.notes.saveError', { message: String(noteMutation.error) })
              : null
          }
          onSave={(note) => noteMutation.mutate({ bookmark: noteTarget, note })}
          onClear={() => noteMutation.mutate({ bookmark: noteTarget, note: '' })}
          onCancel={() => {
            noteMutation.reset();
            setNoteTarget(null);
          }}
        />
      )}
    </section>
  );
}
