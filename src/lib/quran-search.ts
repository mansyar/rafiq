/**
 * Pure display helpers for ayah full-text search (FR-5, NFR-3, NFR-4).
 *
 * Normalization mirrors `crates/rafiq-core/src/quran/search.rs` so highlighting
 * and excerpts agree with the core matcher. Everything stays plain text: no
 * HTML strings and no regex built from query input.
 */

export const AYAH_EXCERPT_MAX_CODE_POINTS = 160;

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

/** Ranges mirrored from the Rust `is_ignored_char` helper. */
function isIgnoredChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (
    (cp >= 0x0610 && cp <= 0x061a) ||
    cp === 0x061c ||
    cp === 0x0640 ||
    (cp >= 0x064b && cp <= 0x065f) ||
    cp === 0x0670 ||
    (cp >= 0x06d6 && cp <= 0x06ed) ||
    (cp >= 0x08d3 && cp <= 0x08ff) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2060 && cp <= 0x2069) ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    cp === 0xfeff
  );
}

function foldArabicVariant(ch: string): string {
  switch (ch) {
    case 'آ':
    case 'أ':
    case 'إ':
    case 'ٱ':
    case 'ٲ':
    case 'ٳ':
      return 'ا';
    case 'ى':
      return 'ي';
    case 'ة':
      return 'ه';
    case 'ؤ':
      return 'و';
    case 'ئ':
      return 'ي';
    default:
      return ch;
  }
}

/** Lowercases Latin text and strips/folds Arabic marks like the core matcher. */
export function normalizeAyahSearchText(input: string): string {
  let normalized = '';
  for (const ch of input) {
    if (isIgnoredChar(ch)) continue;
    normalized += foldArabicVariant(ch).toLowerCase();
  }
  return normalized;
}

/** Whitespace-split normalized query tokens that contain a letter or number. */
export function tokenizeAyahQuery(query: string): string[] {
  return normalizeAyahSearchText(query)
    .split(/\s+/u)
    .filter((token) => token.length > 0 && /[\p{L}\p{N}]/u.test(token));
}

interface NormalizedCodePoints {
  chars: string[];
  /** Original code-point index for each normalized code point. */
  map: number[];
}

function normalizeWithMap(originalChars: string[]): NormalizedCodePoints {
  const chars: string[] = [];
  const map: number[] = [];
  originalChars.forEach((ch, index) => {
    if (isIgnoredChar(ch)) return;
    const folded = foldArabicVariant(ch).toLowerCase();
    for (const out of folded) {
      chars.push(out);
      map.push(index);
    }
  });
  return { chars, map };
}

function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [[sorted[0][0], sorted[0][1]]];
  for (const [start, end] of sorted.slice(1)) {
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

function findTokenRanges(
  normalized: NormalizedCodePoints,
  originalChars: string[],
  tokens: readonly string[],
): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    const tokenChars = Array.from(token);
    if (tokenChars.length === 0) continue;
    for (let i = 0; i <= normalized.chars.length - tokenChars.length; i += 1) {
      let matches = true;
      for (let j = 0; j < tokenChars.length; j += 1) {
        if (normalized.chars[i + j] !== tokenChars[j]) {
          matches = false;
          break;
        }
      }
      if (!matches) continue;
      const start = normalized.map[i];
      let end = normalized.map[i + tokenChars.length - 1] + 1;
      // Keep trailing harakat with the matched word for a natural highlight.
      while (end < originalChars.length && isIgnoredChar(originalChars[end])) {
        end += 1;
      }
      ranges.push([start, end]);
    }
  }
  return mergeRanges(ranges);
}

function excerptWindow(
  total: number,
  limit: number,
  firstRange: [number, number] | undefined,
): [number, number] {
  if (total <= limit) return [0, total];
  if (!firstRange) return [0, limit];
  const [matchStart, matchEnd] = firstRange;
  const matchLength = matchEnd - matchStart;
  if (matchLength >= limit) {
    const start = Math.min(Math.max(matchStart, 0), total - limit);
    return [start, start + limit];
  }
  const padding = Math.floor((limit - matchLength) / 2);
  const start = Math.min(Math.max(matchStart - padding, 0), total - limit);
  return [start, start + limit];
}

/**
 * Builds a plain-text excerpt of at most ~160 Unicode code points centered on
 * the first matching token, with `…` where truncated and matched tokens marked
 * as highlight segments. Segment text is rendered directly as React text by the
 * caller (never as HTML).
 */
export function buildAyahExcerpt(
  text: string,
  tokens: readonly string[],
  maxCodePoints: number = AYAH_EXCERPT_MAX_CODE_POINTS,
): HighlightSegment[] {
  const originalChars = Array.from(text);
  if (originalChars.length === 0) return [];

  const limit = Math.max(1, Math.floor(maxCodePoints));
  const normalizedTokens = [...new Set(tokens.flatMap((token) => tokenizeAyahQuery(token)))];
  const normalized = normalizeWithMap(originalChars);
  const ranges =
    normalizedTokens.length > 0 ? findTokenRanges(normalized, originalChars, normalizedTokens) : [];

  const [windowStart, windowEnd] = excerptWindow(originalChars.length, limit, ranges[0]);

  const segments: HighlightSegment[] = [];
  const pushSegment = (segmentText: string, isHighlighted: boolean) => {
    if (!segmentText) return;
    const last = segments[segments.length - 1];
    if (last && last.highlighted === isHighlighted) {
      last.text += segmentText;
    } else {
      segments.push({ text: segmentText, highlighted: isHighlighted });
    }
  };

  if (windowStart > 0) pushSegment('…', false);

  let cursor = windowStart;
  for (const [rangeStart, rangeEnd] of ranges) {
    const start = Math.max(rangeStart, windowStart);
    const end = Math.min(rangeEnd, windowEnd);
    if (end <= start) continue;
    if (start > cursor) {
      pushSegment(originalChars.slice(cursor, start).join(''), false);
    }
    pushSegment(originalChars.slice(start, end).join(''), true);
    cursor = end;
  }
  if (cursor < windowEnd) {
    pushSegment(originalChars.slice(cursor, windowEnd).join(''), false);
  }
  if (windowEnd < originalChars.length) pushSegment('…', false);

  return segments;
}
