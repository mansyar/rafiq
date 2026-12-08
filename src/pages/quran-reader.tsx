import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, LocateFixed, NotebookPen } from 'lucide-react';
import { type RefObject, useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { QuranBookmarkControl } from '@/components/quran-bookmark-control';
import { QuranNoteDialog } from '@/components/quran-note-dialog';
import { QuranSurahNoteDialog } from '@/components/quran-surah-note-dialog';
import {
  RecitationAudio,
  RecitationFooter,
  RecitationPlayButton,
} from '@/components/recitation-player';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { followReducer, initialFollowState, scrollBehaviorFor } from '@/lib/follow-scroll';
import { useRecitationPlayer } from '@/lib/player-store';
import {
  displayTranslation,
  getQuranTranslation,
  getSurah,
  type QuranTranslation,
  setQuranTranslation,
  shouldShowBismillah,
} from '@/lib/quran';
import {
  addQuranBookmark,
  createProgressReporter,
  findBookmark,
  getQuranBookmarksForSurah,
  getQuranProgress,
  getQuranSurahNote,
  normalizeBookmarkNote,
  normalizeSurahNote,
  type ProgressReporter,
  parseAyahParam,
  quranNotesKeys,
  removeQuranBookmark,
  reportQuranProgress,
  setQuranBookmarkNote,
  setQuranSurahNote,
  topmostVisibleAyah,
} from '@/lib/quran-notes';
import { cn } from '@/lib/utils';

const TRANSLATIONS: QuranTranslation[] = ['sahih', 'clear', 'kemenag'];

/** Resolves the DOM node of an ayah card from the reader's ref registry. */
function ayahElement(refs: RefObject<Map<number, HTMLElement>>, ayah: number): HTMLElement | null {
  return refs.current?.get(ayah) ?? null;
}

/** AC-5/NFR-3: instant jumps under reduced motion, animated otherwise. */
function preferredScrollBehavior(): ScrollBehavior {
  return scrollBehaviorFor(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function QuranReader() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const surahId = Number(id);
  const queryClient = useQueryClient();

  const surahQuery = useQuery({
    queryKey: ['quran-surah', surahId],
    queryFn: () => getSurah(surahId),
    enabled: Number.isInteger(surahId) && surahId >= 1 && surahId <= 114,
  });

  const translationQuery = useQuery({
    queryKey: ['quran-translation'],
    queryFn: getQuranTranslation,
  });

  const translationMutation = useMutation({
    mutationFn: setQuranTranslation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quran-translation'] });
    },
  });

  const validSurah = Number.isInteger(surahId) && surahId >= 1 && surahId <= 114;

  // ── Bookmarks, notes, and reading progress (quran-bookmarks-notes track) ──
  const bookmarksQuery = useQuery({
    queryKey: quranNotesKeys.bookmarksForSurah(surahId),
    queryFn: () => getQuranBookmarksForSurah(surahId),
    enabled: validSurah,
  });

  const surahNoteQuery = useQuery({
    queryKey: quranNotesKeys.surahNote(surahId),
    queryFn: () => getQuranSurahNote(surahId),
    enabled: validSurah,
  });

  const progressQuery = useQuery({
    queryKey: quranNotesKeys.progress(surahId),
    queryFn: () => getQuranProgress(surahId),
    enabled: validSurah,
  });

  const bookmarks = bookmarksQuery.data ?? [];
  const surahNote = surahNoteQuery.data?.note ?? null;
  // Never let an unknown bookmark state look like "no bookmarks" (FR-6 safety).
  const bookmarkActionsDisabled = bookmarksQuery.isLoading || bookmarksQuery.isError;

  const [noteAyah, setNoteAyah] = useState<number | null>(null);
  const [surahNoteOpen, setSurahNoteOpen] = useState(false);
  const [continueDismissed, setContinueDismissed] = useState(false);
  const [progressError, setProgressError] = useState<{
    surahId: number;
    ayah: number;
    message: string;
  } | null>(null);
  const lastProgressRef = useRef<{ surahId: number; ayah: number } | null>(null);

  const invalidateBookmarks = () => {
    void queryClient.invalidateQueries({ queryKey: quranNotesKeys.bookmarksForSurah(surahId) });
    void queryClient.invalidateQueries({ queryKey: quranNotesKeys.library() });
  };

  const bookmarkMutation = useMutation({
    mutationFn: async (ayah: number) => {
      if (bookmarkActionsDisabled) return;
      if (findBookmark(bookmarks, ayah)) {
        await removeQuranBookmark(surahId, ayah);
      } else {
        await addQuranBookmark(surahId, ayah, null);
      }
    },
    onSuccess: invalidateBookmarks,
  });

  const noteMutation = useMutation({
    mutationFn: async ({ ayah, note }: { ayah: number; note: string }) => {
      if (bookmarkActionsDisabled) return;
      const normalized = normalizeBookmarkNote(note);
      const existing = findBookmark(bookmarks, ayah);
      if (!existing) {
        await addQuranBookmark(surahId, ayah, normalized);
        return;
      }
      // Empty string clears the note but keeps the bookmark (FR-3).
      await setQuranBookmarkNote(surahId, ayah, normalized ?? '');
    },
    onSuccess: () => {
      setNoteAyah(null);
      invalidateBookmarks();
    },
  });

  const surahNoteMutation = useMutation({
    mutationFn: (note: string) => setQuranSurahNote(surahId, normalizeSurahNote(note)),
    onSuccess: () => {
      setSurahNoteOpen(false);
      void queryClient.invalidateQueries({ queryKey: quranNotesKeys.surahNote(surahId) });
      void queryClient.invalidateQueries({ queryKey: quranNotesKeys.library() });
    },
  });

  // ── Debounced reading progress ──
  // Failures are surfaced with a retry action but never block reading (FR-5).
  async function saveProgress(savedSurahId: number, ayah: number) {
    lastProgressRef.current = { surahId: savedSurahId, ayah };
    try {
      await reportQuranProgress(savedSurahId, ayah);
    } catch (error) {
      setProgressError({ surahId: savedSurahId, ayah, message: String(error) });
      throw error;
    }
    setProgressError((current) =>
      current?.surahId === savedSurahId && current.ayah === ayah ? null : current,
    );
    await queryClient.invalidateQueries({ queryKey: quranNotesKeys.progress(savedSurahId) });
    await queryClient.invalidateQueries({ queryKey: quranNotesKeys.readingSummary() });
  }

  const reporterRef = useRef<ProgressReporter | null>(null);
  if (reporterRef.current === null) {
    reporterRef.current = createProgressReporter({ save: saveProgress });
  }

  // Programmatic jumps (Continue, recitation) must not be recorded as a read.
  const suppressUntilRef = useRef(0);
  const suppressFollowRef = useRef(false);
  // One deep-link jump per surah/ayah pair, even if the effect re-runs.
  const deepLinkJumpRef = useRef<string | null>(null);

  // Flush before a surah switch or unmount; hidden tabs flush too (FR-7).
  // The dependency is intentional: a surah switch must flush the previous
  // surah's pending position before resetting the reporter state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: flush on surah switch
  useEffect(() => {
    const reporter = reporterRef.current;
    if (!reporter) return;
    const flush = () => {
      void reporter.flush().catch(() => undefined);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flush();
      reporter.cancel();
    };
  }, [surahId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset per surah
  useEffect(() => {
    setContinueDismissed(false);
  }, [surahId]);

  const translation = translationQuery.data ?? 'sahih';
  const surah = surahQuery.data;

  const playerCurrent = useRecitationPlayer((s) => s.current);
  const playerStatus = useRecitationPlayer((s) => s.status);
  const playerPlay = useRecitationPlayer((s) => s.play);
  const playerActive = playerStatus !== 'idle' && playerCurrent?.surahId === surahId;

  // FR-4: when playback auto-advances across a surah boundary, the reader
  // follows so audio and view stay in sync.
  const navigate = useNavigate();
  const pendingAutoNav = useRecitationPlayer((s) => s.pendingAutoNav);
  const consumeAutoNav = useRecitationPlayer((s) => s.consumeAutoNav);
  useEffect(() => {
    if (pendingAutoNav !== null) {
      navigate(`/quran/${pendingAutoNav}`);
      consumeAutoNav();
    }
  }, [pendingAutoNav, navigate, consumeAutoNav]);

  // ── Follow-scroll (recitation-follow-scroll track) ──
  // FR-1: while playing, keep the recited ayah centered. FR-2: manual
  // scrolling suspends the chase until the verse re-enters view.
  const [followPhase, dispatchFollow] = useReducer(followReducer, undefined, initialFollowState);
  const ayahRefs = useRef<Map<number, HTMLElement>>(new Map());

  // FR-8/AC-7: `?ayah=` deep links jump once after the surah renders. The jump
  // is programmatic, so it never records progress and dismisses Continue.
  useEffect(() => {
    if (!surah) return;
    const requested = parseAyahParam(searchParams.get('ayah'), surah.ayah_count);
    if (requested === null) return;
    const key = `${surah.id}:${requested}`;
    if (deepLinkJumpRef.current === key) return;
    const el = ayahElement(ayahRefs, requested);
    if (!el) return;
    deepLinkJumpRef.current = key;
    suppressUntilRef.current = Date.now() + 1000;
    setContinueDismissed(true);
    el.scrollIntoView({ block: 'center', behavior: preferredScrollBehavior() });
  }, [surah, searchParams]);

  // FR-1: every ayah change during playback re-centers while following.
  useEffect(() => {
    if (!playerActive || playerStatus !== 'playing' || followPhase !== 'following') return;
    const el = playerCurrent ? ayahElement(ayahRefs, playerCurrent.ayah) : null;
    el?.scrollIntoView({ block: 'center', behavior: preferredScrollBehavior() });
  }, [playerActive, playerStatus, playerCurrent, followPhase]);

  // FR-2: watch the viewport; any overlap of the active card counts as in view.
  useEffect(() => {
    if (!playerActive) return;
    const evaluate = () => {
      const el = playerCurrent ? ayahElement(ayahRefs, playerCurrent.ayah) : null;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const inView = rect.top < window.innerHeight && rect.bottom > 0;
      if (!inView && followPhase === 'following') dispatchFollow({ type: 'activeLeftView' });
      else if (inView && followPhase === 'suspended') dispatchFollow({ type: 'activeInView' });
    };
    evaluate();
    const scrollRegion = document.querySelector<HTMLElement>('[data-scroll-region]') ?? window;
    scrollRegion.addEventListener('scroll', evaluate, { passive: true });
    window.addEventListener('resize', evaluate);
    return () => {
      scrollRegion.removeEventListener('scroll', evaluate);
      window.removeEventListener('resize', evaluate);
    };
  }, [playerActive, playerCurrent, followPhase]);

  // FR-4: stopping playback or switching surahs always restarts following.
  useEffect(() => {
    if (playerStatus === 'idle') dispatchFollow({ type: 'reset' });
  }, [playerStatus]);
  useEffect(() => {
    if (surahId < 1) return; // re-run keyed on surahId is the point (FR-4)
    dispatchFollow({ type: 'reset' });
  }, [surahId]);

  const showJump =
    playerActive &&
    (playerStatus === 'playing' || playerStatus === 'paused') &&
    followPhase === 'suspended';

  // While recitation is driving the viewport, progress tracking stays quiet.
  suppressFollowRef.current =
    playerActive && playerStatus === 'playing' && followPhase === 'following';

  // Record the topmost visible ayah on manual scroll, at most once per frame.
  useEffect(() => {
    if (!surah) return;
    let frame: number | null = null;
    const onScroll = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        if (suppressFollowRef.current) return;
        if (Date.now() < suppressUntilRef.current) return;
        // FR-6: ordinary scrolling is use; dismiss Continue without waiting.
        setContinueDismissed(true);
        const cards = surah.ayahs.flatMap((candidate) => {
          const el = ayahElement(ayahRefs, candidate.number);
          if (!el) return [];
          const rect = el.getBoundingClientRect();
          return [{ ayah: candidate.number, top: rect.top, bottom: rect.bottom }];
        });
        const topmost = topmostVisibleAyah(cards, window.innerHeight);
        if (topmost !== null) reporterRef.current?.schedule(surahId, topmost);
      });
    };
    const scrollRegion = document.querySelector<HTMLElement>('[data-scroll-region]') ?? window;
    scrollRegion.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollRegion.removeEventListener('scroll', onScroll);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [surah, surahId]);

  const storedProgress = progressQuery.data;
  const continueVisible = !continueDismissed && (storedProgress?.last_ayah ?? 0) >= 1;

  const continueReading = () => {
    if (!storedProgress) return;
    const el = ayahElement(ayahRefs, storedProgress.last_ayah);
    suppressUntilRef.current = Date.now() + 1000;
    el?.scrollIntoView({ block: 'center', behavior: preferredScrollBehavior() });
    setContinueDismissed(true);
  };

  const jumpToRecitation = () => {
    const el = playerCurrent ? ayahElement(ayahRefs, playerCurrent.ayah) : null;
    suppressUntilRef.current = Date.now() + 1000;
    el?.scrollIntoView({ block: 'center', behavior: preferredScrollBehavior() });
    dispatchFollow({ type: 'jumpRequested' });
  };

  // Retry re-enters the reporter so its single-in-flight ordering still holds.
  const retryProgress = () => {
    const last = lastProgressRef.current;
    const reporter = reporterRef.current;
    if (!last || !reporter) return;
    reporter.schedule(last.surahId, last.ayah);
    void reporter.flush().catch(() => undefined);
  };

  if (!id || !Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
    return (
      <section className="mx-auto max-w-3xl">
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-destructive" role="alert">
              {t('quran.error', { message: `Invalid surah id: ${id}` })}
            </p>
            <Link
              to="/quran"
              className="mt-4 inline-flex text-sm text-gold-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              ← {t('quran.title')}
            </Link>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section aria-labelledby="quran-reader-title" className="mx-auto max-w-4xl space-y-4">
      {/* Mounted for the whole route so the <audio> element survives the
          cross-surah loading gap during auto-advance (FR-4). */}
      <RecitationAudio surahId={surahId} />

      <div className="flex items-center justify-between">
        <Link
          to="/quran"
          className="inline-flex items-center text-sm font-medium text-gold-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 dark:text-gold-200"
        >
          ← {t('quran.title')}
        </Link>
        {surah && (
          <span className="text-xs text-foreground">
            {t('quran.ayahs', { count: surah.ayah_count })} •{' '}
            {surah.revelation_type === 'Meccan'
              ? t('quran.revealedMeccan')
              : t('quran.revealedMedinan')}
          </span>
        )}
      </div>

      {continueVisible && storedProgress && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={continueReading}
            data-testid="quran-continue"
            className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium shadow-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
          >
            <BookOpen className="size-4 text-gold-700 dark:text-gold-200" aria-hidden="true" />
            {t('quran.continueAt', { ayah: storedProgress.last_ayah })}
          </button>
        </div>
      )}

      {progressError && (
        <div
          className="flex flex-wrap items-center justify-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2"
          data-testid="progress-error"
        >
          <p className="text-sm text-destructive" role="alert">
            {t('quran.notes.progressError', { message: progressError.message })}
          </p>
          <button
            type="button"
            onClick={retryProgress}
            aria-label={t('quran.notes.retryProgress')}
            className="rounded-md border bg-card px-2.5 py-1 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
          >
            {t('quran.notes.retry')}
          </button>
        </div>
      )}

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            {surah ? (
              <h1 id="quran-reader-title" className="font-heading text-xl leading-snug font-medium">
                {t('quran.readerTitle', {
                  name: surah.name_en,
                  transliteration: surah.name_transliteration,
                })}{' '}
                •{' '}
                <span dir="rtl" lang="ar" className="font-arabic text-2xl">
                  {surah.name_ar}
                </span>
              </h1>
            ) : (
              <h1 id="quran-reader-title" className="font-heading text-xl leading-snug font-medium">
                {t('quran.loading')}
              </h1>
            )}
            {surah && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                {surahNote && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-gold-700 dark:text-gold-200">
                    <NotebookPen className="size-3.5" aria-hidden="true" />
                    {t('quran.notes.surahPresent')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSurahNoteOpen(true)}
                  disabled={surahNoteQuery.isLoading}
                  aria-label={surahNote ? t('quran.notes.surahEdit') : t('quran.notes.surahAdd')}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <NotebookPen className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {surahNote ? t('quran.notes.surahEdit') : t('quran.notes.surahAdd')}
                  </span>
                </button>
                <RecitationPlayButton surahId={surah.id} />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{t('quran.translationLabel')}:</span>
            <div className="flex items-center gap-1 rounded-lg border bg-muted/30 p-1">
              {TRANSLATIONS.map((tr) => {
                const active = translation === tr;
                return (
                  <button
                    key={tr}
                    type="button"
                    aria-pressed={active}
                    disabled={translationMutation.isPending}
                    onClick={() => translationMutation.mutate(tr)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
                      'disabled:cursor-not-allowed disabled:opacity-50',
                      active
                        ? 'bg-gold-500 text-ink-900 shadow-sm'
                        : 'text-foreground hover:bg-background',
                    )}
                  >
                    {t(`quran.translations.${tr}` as const)}
                  </button>
                );
              })}
            </div>
            {translationMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('quran.translationError', { message: String(translationMutation.error) })}
              </p>
            )}
          </div>

          {bookmarksQuery.isError && (
            <div className="flex flex-wrap items-center gap-2" data-testid="bookmarks-error">
              <p className="text-sm text-destructive" role="alert">
                {t('quran.notes.bookmarksLoadError', {
                  message: String(bookmarksQuery.error),
                })}
              </p>
              <button
                type="button"
                onClick={() => void bookmarksQuery.refetch()}
                aria-label={t('quran.notes.retryBookmarks')}
                className="rounded-md border bg-card px-2.5 py-1 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
              >
                {t('quran.notes.retry')}
              </button>
            </div>
          )}

          {bookmarkMutation.isError && (
            <p className="text-sm text-destructive" role="alert">
              {t('quran.notes.bookmarkError', {
                message: String(bookmarkMutation.error),
              })}
            </p>
          )}

          {surahQuery.isLoading && (
            <p className="text-sm text-foreground" role="status">
              {t('quran.loading')}
            </p>
          )}
          {surahQuery.isError && (
            <p className="text-sm text-destructive" role="alert">
              {t('quran.error', { message: String(surahQuery.error) })}
            </p>
          )}
        </CardHeader>

        {surah && (
          <CardContent className="space-y-6">
            {shouldShowBismillah(surah.id) && (
              <>
                <div className="rounded-lg border border-gold-200 bg-gold-50/70 px-4 py-6 text-center dark:border-gold-900 dark:bg-gold-950/20">
                  <p
                    dir="rtl"
                    lang="ar"
                    className="font-arabic text-2xl leading-relaxed tracking-wide text-ink-900 dark:text-ink-50"
                  >
                    {t('quran.bismillah')}
                  </p>
                </div>
                <Separator />
              </>
            )}

            <div className="space-y-5">
              {surah.ayahs.map((ayah) => {
                const translationText =
                  translation === 'clear'
                    ? ayah.clear
                    : translation === 'kemenag'
                      ? ayah.kemenag
                      : ayah.sahih;
                const isCurrent = playerActive && playerCurrent?.ayah === ayah.number;
                const bookmark = findBookmark(bookmarks, ayah.number);
                const pending =
                  (bookmarkMutation.isPending && bookmarkMutation.variables === ayah.number) ||
                  (noteMutation.isPending && noteMutation.variables?.ayah === ayah.number);
                const startFromAyah = () => {
                  void playerPlay(surah.id, ayah.number);
                };
                return (
                  <div
                    key={ayah.number}
                    ref={(el) => {
                      if (el) ayahRefs.current.set(ayah.number, el);
                      else ayahRefs.current.delete(ayah.number);
                    }}
                    data-ayah={ayah.number}
                    className={cn(
                      'overflow-hidden rounded-lg border bg-card transition-colors',
                      isCurrent && 'border-gold-500 ring-1 ring-gold-500/40',
                    )}
                  >
                    <button
                      type="button"
                      onClick={startFromAyah}
                      className={cn(
                        'block w-full cursor-pointer text-left',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
                      )}
                    >
                      <div className="grid gap-0 md:grid-cols-2">
                        {/* Arabic — sacred text high-contrast */}
                        <div
                          className={cn(
                            'relative bg-amber-50/20 p-5 dark:bg-ink-900/20 md:border-r',
                            isCurrent && 'bg-gold-50/40 dark:bg-gold-950/20',
                          )}
                        >
                          <p
                            dir="rtl"
                            lang="ar"
                            className="font-arabic text-[1.6rem] leading-loose text-ink-900 dark:text-ink-50"
                            style={{ lineHeight: '2.2' }}
                          >
                            {ayah.arabic}
                            <span
                              dir="ltr"
                              className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-gold-500/15 align-middle text-sm font-sans font-semibold text-ink-900 tabular-nums ring-1 ring-gold-500/20 dark:text-ink-50"
                            >
                              {ayah.number}
                            </span>
                          </p>
                        </div>

                        {/* Translation */}
                        <div className="p-5">
                          <p className="text-[0.95rem] leading-relaxed text-ink-800 dark:text-ink-100">
                            {displayTranslation(translationText)}
                          </p>
                          <p className="mt-2 text-xs tabular-nums text-foreground">
                            {t('quran.ayah')} {ayah.number}
                          </p>
                        </div>
                      </div>
                      <span className="sr-only">
                        {isCurrent
                          ? ` — ${t('quran.audio.playingNow')}`
                          : ` — ${t('quran.audio.playFromAyah')}`}
                      </span>
                    </button>

                    {/* Controls sit outside the play button and below the text (NFR-10). */}
                    <div className="flex items-center justify-end gap-2 border-t bg-muted/20 px-3 py-1.5">
                      <QuranBookmarkControl
                        ayah={ayah.number}
                        bookmarked={bookmark !== null}
                        hasNote={Boolean(bookmark?.note)}
                        pending={pending}
                        disabled={bookmarkActionsDisabled}
                        onToggleBookmark={() => bookmarkMutation.mutate(ayah.number)}
                        onEditNote={() => setNoteAyah(ayah.number)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-center text-xs text-foreground">
              {t('quran.continuousHint', { count: surah.ayahs.length })}
            </p>
          </CardContent>
        )}
      </Card>

      {surah && <RecitationFooter surahId={surah.id} />}

      {surah && (
        <div className="flex items-center justify-between pt-2">
          {surah.id > 1 ? (
            <Link
              to={`/quran/${surah.id - 1}`}
              className="rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              ← {surah.id - 1}
            </Link>
          ) : (
            <span />
          )}
          {surah.id < 114 ? (
            <Link
              to={`/quran/${surah.id + 1}`}
              className="rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              {surah.id + 1} →
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}

      {/* FR-3: calm way back to the recited verse after scrolling away. */}
      {showJump && (
        <button
          type="button"
          onClick={jumpToRecitation}
          data-testid="jump-to-recitation"
          className="fixed bottom-6 left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium shadow-lg transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
        >
          <LocateFixed className="size-4 text-gold-700 dark:text-gold-200" aria-hidden="true" />
          {t('quran.audio.jumpToAyah')}
        </button>
      )}

      {noteAyah !== null && (
        <QuranNoteDialog
          open
          ayah={noteAyah}
          initialNote={findBookmark(bookmarks, noteAyah)?.note ?? null}
          pending={noteMutation.isPending}
          error={
            noteMutation.isError
              ? t('quran.notes.saveError', { message: String(noteMutation.error) })
              : null
          }
          onSave={(note) => noteMutation.mutate({ ayah: noteAyah, note })}
          onClear={() => noteMutation.mutate({ ayah: noteAyah, note: '' })}
          onCancel={() => {
            noteMutation.reset();
            setNoteAyah(null);
          }}
        />
      )}

      {surah && (
        <QuranSurahNoteDialog
          open={surahNoteOpen}
          surahName={surah.name_transliteration}
          note={surahNoteQuery.data?.note ?? null}
          loading={surahNoteQuery.isLoading}
          loadError={
            surahNoteQuery.isError
              ? t('quran.notes.loadError', { message: String(surahNoteQuery.error) })
              : null
          }
          pending={surahNoteMutation.isPending}
          error={
            surahNoteMutation.isError
              ? t('quran.notes.saveError', { message: String(surahNoteMutation.error) })
              : null
          }
          onSave={(note) => surahNoteMutation.mutate(note)}
          onClear={() => surahNoteMutation.mutate('')}
          onCancel={() => {
            surahNoteMutation.reset();
            setSurahNoteOpen(false);
          }}
        />
      )}
    </section>
  );
}
