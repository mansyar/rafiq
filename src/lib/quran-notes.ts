import { invoke } from '@tauri-apps/api/core';

// ── Types mirrored from Rust (snake_case IPC fields, not camelized) ───────

export interface QuranBookmark {
  surah_id: number;
  ayah_number: number;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuranSurahNote {
  surah_id: number;
  note: string;
  updated_at: string;
}

export interface QuranLibrarySnapshot {
  bookmarks: QuranBookmark[];
  surah_notes: QuranSurahNote[];
}

export interface QuranProgress {
  surah_id: number;
  last_ayah: number;
  updated_at: string;
}

export interface QuranReadingSummaryEntry {
  surah_id: number;
  last_ayah: number;
  updated_at: string;
}

export const BOOKMARK_NOTE_MAX_CHARS = 500;
export const SURAH_NOTE_MAX_CHARS = 2000;

// ── Tauri invoke wrappers ─────────────────────────────────────────────────
// Tauri deserializes command arguments from camelCase in JavaScript.

export async function getQuranLibrarySnapshot(): Promise<QuranLibrarySnapshot> {
  return invoke<QuranLibrarySnapshot>('list_quran_bookmarks');
}

export async function getQuranBookmarksForSurah(surahId: number): Promise<QuranBookmark[]> {
  return invoke<QuranBookmark[]>('get_quran_bookmarks_for_surah', { surahId });
}

export async function addQuranBookmark(
  surahId: number,
  ayahNumber: number,
  note: string | null,
): Promise<QuranBookmark> {
  return invoke<QuranBookmark>('add_quran_bookmark', { surahId, ayahNumber, note });
}

export async function removeQuranBookmark(surahId: number, ayahNumber: number): Promise<boolean> {
  return invoke<boolean>('remove_quran_bookmark', { surahId, ayahNumber });
}

export async function setQuranBookmarkNote(
  surahId: number,
  ayahNumber: number,
  note: string,
): Promise<QuranBookmark> {
  return invoke<QuranBookmark>('set_quran_bookmark_note', { surahId, ayahNumber, note });
}

export async function getQuranSurahNote(surahId: number): Promise<QuranSurahNote | null> {
  return invoke<QuranSurahNote | null>('get_quran_surah_note', { surahId });
}

export async function setQuranSurahNote(
  surahId: number,
  note: string,
): Promise<QuranSurahNote | null> {
  return invoke<QuranSurahNote | null>('set_quran_surah_note', { surahId, note });
}

export async function reportQuranProgress(
  surahId: number,
  lastAyah: number,
): Promise<QuranProgress> {
  return invoke<QuranProgress>('report_quran_progress', { surahId, lastAyah });
}

export async function getQuranProgress(surahId: number): Promise<QuranProgress | null> {
  return invoke<QuranProgress | null>('get_quran_progress', { surahId });
}

export async function getQuranReadingSummary(): Promise<QuranReadingSummaryEntry[]> {
  return invoke<QuranReadingSummaryEntry[]>('get_quran_reading_summary');
}

// ── Query keys ────────────────────────────────────────────────────────────
// `bookmarks()` is a prefix of `bookmarksForSurah(id)` so invalidating all
// bookmarks also invalidates every per-surah list.

const QURAN_NOTES_ROOT = 'quran-notes' as const;

export const quranNotesKeys = {
  all: [QURAN_NOTES_ROOT] as const,
  library: () => [QURAN_NOTES_ROOT, 'library'] as const,
  bookmarks: () => [QURAN_NOTES_ROOT, 'bookmarks'] as const,
  bookmarksForSurah: (surahId: number) => [QURAN_NOTES_ROOT, 'bookmarks', surahId] as const,
  surahNote: (surahId: number) => [QURAN_NOTES_ROOT, 'surah-note', surahId] as const,
  progress: (surahId: number) => [QURAN_NOTES_ROOT, 'progress', surahId] as const,
  readingSummary: () => [QURAN_NOTES_ROOT, 'reading-summary'] as const,
};

// ── Pure helpers ──────────────────────────────────────────────────────────

/** Stable error for over-limit notes; mirrors the Rust `NoteTooLong` wording. */
export class QuranNoteTooLongError extends Error {
  readonly code = 'quran-note-too-long';

  constructor(
    readonly limit: number,
    readonly actual: number,
  ) {
    super(`note is ${actual} characters; the limit is ${limit}`);
    this.name = 'QuranNoteTooLongError';
  }
}

function assertWithinLimit(trimmed: string, limit: number): void {
  // Unicode code points, matching Rust's `chars().count()`.
  const actual = Array.from(trimmed).length;
  if (actual > limit) throw new QuranNoteTooLongError(limit, actual);
}

/** Trims a bookmark note; blank becomes `null`, over-limit throws. */
export function normalizeBookmarkNote(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  if (trimmed.length === 0) return null;
  assertWithinLimit(trimmed, BOOKMARK_NOTE_MAX_CHARS);
  return trimmed;
}

/** Trims a surah note; blank becomes `''`, over-limit throws. */
export function normalizeSurahNote(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  if (trimmed.length === 0) return '';
  assertWithinLimit(trimmed, SURAH_NOTE_MAX_CHARS);
  return trimmed;
}

/** Finds the bookmark for one ayah, if present. */
export function findBookmark(
  bookmarks: readonly QuranBookmark[],
  ayah: number,
): QuranBookmark | null {
  return bookmarks.find((bookmark) => bookmark.ayah_number === ayah) ?? null;
}

/** Backend ordering is authoritative: the first entry is the most recent. */
export function mostRecentlyRead(
  summary: readonly QuranReadingSummaryEntry[],
): QuranReadingSummaryEntry | null {
  return summary[0] ?? null;
}

export interface QuranBookmarkGroup {
  surahId: number;
  bookmarks: QuranBookmark[];
}

export interface QuranLibraryGroup extends QuranBookmarkGroup {
  note: QuranSurahNote | null;
}

/**
 * Groups bookmarks into ascending Mushaf order with ascending ayahs inside
 * each surah. Copies the input so query data is never mutated (FR-8).
 */
export function groupBookmarksBySurah(bookmarks: readonly QuranBookmark[]): QuranBookmarkGroup[] {
  const bySurah = new Map<number, QuranBookmark[]>();
  for (const bookmark of bookmarks) {
    const group = bySurah.get(bookmark.surah_id);
    if (group) group.push(bookmark);
    else bySurah.set(bookmark.surah_id, [bookmark]);
  }

  return [...bySurah.entries()]
    .sort(([left], [right]) => left - right)
    .map(([surahId, entries]) => ({
      surahId,
      bookmarks: [...entries].sort((left, right) => left.ayah_number - right.ayah_number),
    }));
}

/**
 * Groups the library snapshot into ascending Mushaf order. Surahs with only
 * a note still get a group so note-only entries stay visible (FR-8).
 */
export function groupQuranLibrary(snapshot: QuranLibrarySnapshot): QuranLibraryGroup[] {
  const groups = new Map<number, QuranLibraryGroup>();
  for (const group of groupBookmarksBySurah(snapshot.bookmarks)) {
    groups.set(group.surahId, { ...group, note: null });
  }
  for (const note of snapshot.surah_notes) {
    const group = groups.get(note.surah_id);
    if (group) group.note = note;
    else groups.set(note.surah_id, { surahId: note.surah_id, bookmarks: [], note });
  }
  return [...groups.values()].sort((left, right) => left.surahId - right.surahId);
}

/** Reads a positive in-range `?ayah=` value; anything else is ignored. */
export function parseAyahParam(value: string | null, ayahCount: number): number | null {
  if (value === null || value.trim().length === 0) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > ayahCount) return null;
  return parsed;
}

/** Fraction of a surah read, clamped to 0..1 and safe for an empty surah. */
export function progressFraction(lastAyah: number, ayahCount: number): number {
  if (!Number.isFinite(lastAyah) || !Number.isFinite(ayahCount) || ayahCount <= 0) return 0;
  return Math.min(1, Math.max(0, lastAyah / ayahCount));
}

export interface AyahViewportCard {
  ayah: number;
  top: number;
  bottom: number;
}

/**
 * The topmost substantially visible ayah, in document order. A card must show
 * at least half of the smaller of its own height and the viewport, so a
 * bottom-edge sliver never wins. When no card clears that bar, the card with
 * the most visible pixels still wins, so a tall card in a short viewport (or a
 * boundary between two tall cards) always yields an ayah. Cards are expected in
 * document order; `viewportHeight` is the visible bottom edge.
 */
export function topmostVisibleAyah(
  cards: readonly AyahViewportCard[],
  viewportHeight: number,
): number | null {
  let best: { ayah: number; visibleHeight: number } | null = null;
  for (const card of cards) {
    const height = card.bottom - card.top;
    if (height <= 0) continue;
    const visibleTop = Math.max(card.top, 0);
    const visibleBottom = Math.min(card.bottom, viewportHeight);
    const visibleHeight = visibleBottom - visibleTop;
    if (visibleHeight <= 0) continue;
    if (visibleHeight * 2 >= Math.min(height, viewportHeight)) return card.ayah;
    if (best === null || visibleHeight > best.visibleHeight) {
      best = { ayah: card.ayah, visibleHeight };
    }
  }
  return best?.ayah ?? null;
}

// ── Debounced progress reporter ───────────────────────────────────────────

export interface ProgressReporterOptions {
  save: (surahId: number, ayah: number) => Promise<unknown>;
  delayMs?: number;
}

export interface ProgressReporter {
  /** Replaces the pending write and restarts the debounce. */
  schedule(surahId: number, ayah: number): void;
  /** Writes the latest pending value now; resolves after the save settles. */
  flush(): Promise<void>;
  /** Drops the pending write and its timer. */
  cancel(): void;
}

export function createProgressReporter({
  save,
  delayMs = 800,
}: ProgressReporterOptions): ProgressReporter {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { surahId: number; ayah: number } | null = null;
  // Saves are serialized so only one write is ever in flight.
  let chain: Promise<void> = Promise.resolve();

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const enqueue = (value: { surahId: number; ayah: number }): Promise<void> => {
    const run = chain.then(async () => {
      await save(value.surahId, value.ayah);
    });
    // Keep the ordering chain alive even if a save rejects.
    chain = run.catch(() => undefined);
    return run;
  };

  const writePending = (): Promise<void> => {
    if (pending === null) return Promise.resolve();
    const value = pending;
    pending = null;
    return enqueue(value);
  };

  return {
    schedule(surahId, ayah) {
      pending = { surahId, ayah };
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        void writePending().catch(() => undefined);
      }, delayMs);
    },
    flush() {
      clearTimer();
      return writePending();
    },
    cancel() {
      clearTimer();
      pending = null;
    },
  };
}
