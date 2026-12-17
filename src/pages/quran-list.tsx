import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, BookOpen, NotebookPen } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { QuranSurahNoteDialog } from '@/components/quran-surah-note-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { type AyahSearchMatch, listSurahs, searchAyahs, searchSurahs } from '@/lib/quran';
import {
  getQuranLibrarySnapshot,
  getQuranReadingSummary,
  mostRecentlyRead,
  normalizeSurahNote,
  progressFraction,
  quranNotesKeys,
  setQuranSurahNote,
} from '@/lib/quran-notes';
import { buildAyahExcerpt, type HighlightSegment, tokenizeAyahQuery } from '@/lib/quran-search';

const AYAH_SEARCH_LIMIT = 50;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function renderExcerptSegments(segments: HighlightSegment[], isArabic: boolean): ReactNode[] {
  let offset = 0;
  return segments.map((segment) => {
    const key = `${offset}:${segment.highlighted ? 'mark' : 'text'}`;
    offset += segment.text.length;
    if (!segment.highlighted) return segment.text;
    return (
      <mark
        key={key}
        lang={isArabic ? 'ar' : undefined}
        dir={isArabic ? 'rtl' : undefined}
        className="rounded-sm bg-gold-200 px-0.5 text-ink-900 dark:bg-gold-800 dark:text-ink-50"
      >
        {segment.text}
      </mark>
    );
  });
}

interface AyahResultRowProps {
  match: AyahSearchMatch;
  locale: 'en' | 'id';
  tokens: readonly string[];
}

function AyahResultRow({ match, locale, tokens }: AyahResultRowProps) {
  const { t } = useTranslation();
  const localizedName = locale === 'id' ? match.surah_name_id : match.surah_name_en;

  return (
    <li className="space-y-2 px-4 py-3 hover:bg-muted/50">
      <Link
        to={`/quran/${match.surah_id}?ayah=${match.ayah_number}`}
        className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
      >
        <span className="rounded-full bg-gold-500/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-gold-700 ring-1 ring-gold-500/20 dark:text-gold-200">
          {match.surah_id}:{match.ayah_number}
        </span>
        <span className="text-sm font-medium">
          {match.surah_name_transliteration} — {localizedName}
        </span>
      </Link>
      <div className="space-y-1.5">
        {match.matched_fields.map((field) => {
          const isArabic = field.field === 'arabic';
          const segments = buildAyahExcerpt(field.text, tokens);
          return (
            <div key={field.field} className="space-y-0.5">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t(`quran.search.fields.${field.field}`)}
              </p>
              <p
                lang={isArabic ? 'ar' : undefined}
                dir={isArabic ? 'rtl' : undefined}
                className={
                  isArabic
                    ? 'font-arabic text-right text-lg leading-loose text-ink-900 dark:text-ink-50'
                    : 'text-sm text-ink-800 dark:text-ink-100'
                }
              >
                {renderExcerptSegments(segments, isArabic)}
              </p>
            </div>
          );
        })}
      </div>
    </li>
  );
}

export function QuranList() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [surahNoteTarget, setSurahNoteTarget] = useState<{
    surahId: number;
    surahName: string;
  } | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  const locale = i18n.language === 'id' ? 'id' : 'en';
  const isSearching = Array.from(debounced).length >= 2;

  const listQuery = useQuery({
    queryKey: ['quran-list'],
    queryFn: listSurahs,
    staleTime: 1000 * 60 * 60,
    enabled: !isSearching,
  });

  const searchQuery = useQuery({
    queryKey: ['quran-search', debounced],
    queryFn: () => searchSurahs(debounced, 20),
    enabled: isSearching,
  });

  const ayahSearchQuery = useQuery({
    queryKey: ['quran-ayah-search', debounced],
    queryFn: () => searchAyahs(debounced, AYAH_SEARCH_LIMIT),
    enabled: isSearching,
  });

  // FR-7: the most recently read surah only surfaces when its metadata is
  // already available, so a failed/slow list never blocks the list itself.
  const summaryQuery = useQuery({
    queryKey: quranNotesKeys.readingSummary(),
    queryFn: getQuranReadingSummary,
  });

  // FR-8: one snapshot backs the note indicator for every listed surah.
  const libraryQuery = useQuery({
    queryKey: quranNotesKeys.library(),
    queryFn: getQuranLibrarySnapshot,
  });

  const surahNoteMutation = useMutation({
    mutationFn: ({ surahId, note }: { surahId: number; note: string }) =>
      setQuranSurahNote(surahId, normalizeSurahNote(note)),
    onSuccess: () => {
      setSurahNoteTarget(null);
      void queryClient.invalidateQueries({ queryKey: quranNotesKeys.library() });
    },
  });

  const notesBySurah = useMemo(
    () => new Map((libraryQuery.data?.surah_notes ?? []).map((note) => [note.surah_id, note])),
    [libraryQuery.data],
  );
  const surahNoteTargetNote = surahNoteTarget
    ? (notesBySurah.get(surahNoteTarget.surahId)?.note ?? null)
    : null;

  const searchTokens = useMemo(() => tokenizeAyahQuery(debounced), [debounced]);

  const surahs = useMemo(() => {
    if (isSearching) return searchQuery.data ?? [];
    return listQuery.data ?? [];
  }, [isSearching, listQuery.data, searchQuery.data]);

  const ayahResponse = ayahSearchQuery.data ?? null;
  const ayahMatches = ayahResponse?.matches ?? [];

  const listErrorMessage = listQuery.error ? errorText(listQuery.error) : null;
  const surahSearchError = searchQuery.error ? errorText(searchQuery.error) : null;
  const ayahSearchError = ayahSearchQuery.error ? errorText(ayahSearchQuery.error) : null;

  const recent = mostRecentlyRead(summaryQuery.data ?? []);
  const recentSurah = recent
    ? (listQuery.data?.find((surah) => surah.id === recent.surah_id) ?? null)
    : null;
  const showContinue =
    !summaryQuery.isError &&
    !listQuery.isError &&
    recent !== null &&
    recent.last_ayah >= 1 &&
    recentSurah !== null;
  const recentName = recentSurah
    ? locale === 'id'
      ? recentSurah.name_id
      : recentSurah.name_en
    : '';

  const showSurahsSection = searchQuery.isLoading || searchQuery.isError || surahs.length > 0;
  const showAyahsSection =
    ayahSearchQuery.isLoading || ayahSearchQuery.isError || ayahMatches.length > 0;
  const searchSettledEmpty =
    !searchQuery.isLoading &&
    !searchQuery.isError &&
    !ayahSearchQuery.isLoading &&
    !ayahSearchQuery.isError &&
    surahs.length === 0 &&
    ayahMatches.length === 0;

  const surahList = (
    <ul
      aria-label={isSearching ? t('quran.search.surahs') : t('quran.title')}
      className="divide-y divide-border overflow-hidden rounded-lg border"
    >
      {surahs.map((s) => {
        const name = locale === 'id' ? s.name_id : s.name_en;
        const note = notesBySurah.get(s.id);
        return (
          <li
            key={s.id}
            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50"
          >
            <Link to={`/quran/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold-500/10 text-sm font-semibold tabular-nums text-gold-700 ring-1 ring-gold-500/20">
                {s.id}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {s.id}. {s.name_transliteration} — {name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t('quran.ayahs', { count: s.ayah_count })} •{' '}
                  {s.revelation_type === 'Meccan'
                    ? t('quran.revealedMeccan')
                    : t('quran.revealedMedinan')}
                </span>
              </span>
            </Link>
            {note && (
              <span
                data-testid={`surah-note-indicator-${s.id}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold-500/10 px-2 py-0.5 text-xs font-medium text-gold-700 dark:text-gold-200"
              >
                <NotebookPen className="size-3.5" aria-hidden="true" />
                {t('quran.notes.present')}
              </span>
            )}
            <button
              type="button"
              onClick={() =>
                setSurahNoteTarget({
                  surahId: s.id,
                  surahName: s.name_transliteration,
                })
              }
              disabled={!libraryQuery.isSuccess}
              aria-label={
                note
                  ? t('quran.bookmarksView.surahEdit', { surah: s.name_transliteration })
                  : t('quran.bookmarksView.surahAdd', { surah: s.name_transliteration })
              }
              title={note ? t('quran.notes.surahEdit') : t('quran.notes.surahAdd')}
              className="shrink-0 rounded-md border bg-card p-1.5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <NotebookPen className="size-4" aria-hidden="true" />
            </button>
            <span
              dir="rtl"
              lang="ar"
              className="shrink-0 font-arabic text-lg leading-none text-ink-800 dark:text-ink-100"
            >
              {s.name_ar}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section aria-labelledby="page-quran" className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle id="page-quran" className="font-heading text-2xl">
                {t('quran.title')}
              </CardTitle>
              <p className="text-sm text-muted-foreground">{t('quran.subtitle')}</p>
            </div>
            <Link
              to="/quran/bookmarks"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              <Bookmark className="size-4" aria-hidden="true" />
              {t('quran.bookmarksLink')}
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {showContinue && recent && recentSurah && (
            <Link
              to={`/quran/${recent.surah_id}?ayah=${recent.last_ayah}`}
              aria-label={t('quran.continue.action', {
                surah: recentSurah.name_transliteration,
                ayah: recent.last_ayah,
              })}
              data-testid="quran-list-continue"
              className="block rounded-lg border border-gold-200 bg-gold-50/70 p-4 transition-colors hover:bg-gold-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 dark:border-gold-900 dark:bg-gold-950/20 dark:hover:bg-gold-950/30"
            >
              <div className="flex items-start gap-3">
                <BookOpen
                  className="mt-0.5 size-5 shrink-0 text-gold-700 dark:text-gold-200"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-medium tracking-wide text-gold-700 uppercase dark:text-gold-200">
                    {t('quran.continue.title')}
                  </p>
                  <p className="truncate text-sm font-semibold">
                    {recentSurah.id}. {recentSurah.name_transliteration} — {recentName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('quran.continue.progress', {
                      ayah: recent.last_ayah,
                      total: recentSurah.ayah_count,
                    })}
                  </p>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={recentSurah.ayah_count}
                    aria-valuenow={Math.min(recent.last_ayah, recentSurah.ayah_count)}
                    aria-label={t('quran.continue.progressLabel', {
                      surah: recentSurah.name_transliteration,
                      ayah: recent.last_ayah,
                      total: recentSurah.ayah_count,
                    })}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-gold-500/20"
                  >
                    <div
                      className="h-full rounded-full bg-gold-500"
                      style={{
                        width: `${Math.round(
                          progressFraction(recent.last_ayah, recentSurah.ayah_count) * 100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </Link>
          )}

          <label htmlFor="quran-search" className="text-sm font-medium">
            {t('quran.search.label')}
          </label>
          <input
            id="quran-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('quran.search.placeholder')}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />

          {!isSearching ? (
            <>
              {listQuery.isLoading && (
                <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                  {t('quran.loading')}
                </p>
              )}
              {listQuery.isError && listErrorMessage && (
                <p className="text-sm text-destructive" role="alert">
                  {t('quran.error', { message: listErrorMessage })}
                </p>
              )}
              {surahList}

              {!listQuery.isLoading && surahs.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {surahs.length} / 114 {t('quran.surah')}
                </p>
              )}
            </>
          ) : (
            <div className="space-y-5">
              {showSurahsSection && (
                <section aria-labelledby="quran-search-surahs" className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 id="quran-search-surahs" className="font-heading text-lg">
                      {t('quran.search.surahs')}
                    </h2>
                    {!searchQuery.isLoading && !searchQuery.isError && surahs.length > 0 && (
                      <span
                        role="status"
                        aria-live="polite"
                        className="text-xs text-muted-foreground"
                      >
                        {t('quran.search.surahCount', { count: surahs.length })}
                      </span>
                    )}
                  </div>
                  {searchQuery.isLoading && (
                    <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                      {t('quran.search.surahLoading')}
                    </p>
                  )}
                  {searchQuery.isError && surahSearchError && (
                    <p className="text-sm text-destructive" role="alert">
                      {t('quran.search.surahError', { message: surahSearchError })}
                    </p>
                  )}
                  {!searchQuery.isLoading && !searchQuery.isError && surahs.length > 0 && surahList}
                </section>
              )}

              {showAyahsSection && (
                <section aria-labelledby="quran-search-ayahs" className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 id="quran-search-ayahs" className="font-heading text-lg">
                      {t('quran.search.ayahs')}
                    </h2>
                    {!ayahSearchQuery.isLoading &&
                      !ayahSearchQuery.isError &&
                      ayahResponse &&
                      ayahMatches.length > 0 && (
                        <span
                          role="status"
                          aria-live="polite"
                          className="text-xs text-muted-foreground"
                        >
                          {t('quran.search.ayahCount', { count: ayahResponse.total_matches })}
                        </span>
                      )}
                  </div>
                  {ayahSearchQuery.isLoading && (
                    <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                      {t('quran.search.ayahLoading')}
                    </p>
                  )}
                  {ayahSearchQuery.isError && ayahSearchError && (
                    <p className="text-sm text-destructive" role="alert">
                      {t('quran.search.ayahError', { message: ayahSearchError })}
                    </p>
                  )}
                  {!ayahSearchQuery.isLoading &&
                    !ayahSearchQuery.isError &&
                    ayahResponse &&
                    ayahMatches.length > 0 && (
                      <>
                        <ul
                          aria-label={t('quran.search.ayahs')}
                          className="divide-y divide-border overflow-hidden rounded-lg border"
                        >
                          {ayahMatches.map((match) => (
                            <AyahResultRow
                              key={`${match.surah_id}:${match.ayah_number}`}
                              match={match}
                              locale={locale}
                              tokens={searchTokens}
                            />
                          ))}
                        </ul>
                        {ayahResponse.total_matches > AYAH_SEARCH_LIMIT && (
                          <p className="text-xs text-muted-foreground" role="status">
                            {t('quran.search.refine', {
                              shown: ayahMatches.length,
                              total: ayahResponse.total_matches,
                            })}
                          </p>
                        )}
                      </>
                    )}
                </section>
              )}

              {searchSettledEmpty && (
                <p className="text-sm text-muted-foreground" role="status">
                  {t('quran.search.noResults', { query: debounced })}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {surahNoteTarget && (
        <QuranSurahNoteDialog
          open
          surahName={surahNoteTarget.surahName}
          note={surahNoteTargetNote}
          loading={!libraryQuery.isSuccess && !libraryQuery.isError}
          loadError={
            libraryQuery.isError
              ? t('quran.notes.loadError', { message: String(libraryQuery.error) })
              : null
          }
          pending={surahNoteMutation.isPending}
          error={
            surahNoteMutation.isError
              ? t('quran.notes.saveError', { message: String(surahNoteMutation.error) })
              : null
          }
          onSave={(note) => surahNoteMutation.mutate({ surahId: surahNoteTarget.surahId, note })}
          onClear={() => surahNoteMutation.mutate({ surahId: surahNoteTarget.surahId, note: '' })}
          onCancel={() => {
            surahNoteMutation.reset();
            setSurahNoteTarget(null);
          }}
        />
      )}
    </section>
  );
}
