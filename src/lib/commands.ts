import { LOGGABLE_PRAYERS, type LoggablePrayer } from './log';
import type { Surah } from './quran';

export type CommandGroupId = 'navigate' | 'quran' | 'prayers';

/** Fixed display order; each group is alphabetical within itself (NFR-6). */
export const COMMAND_GROUP_ORDER: readonly CommandGroupId[] = [
  'navigate',
  'quran',
  'prayers',
] as const;

export type CommandTarget =
  | { kind: 'navigate'; to: string }
  | { kind: 'quran'; surahId: number; ayah?: number }
  | { kind: 'pray'; prayer: LoggablePrayer }
  | { kind: 'shortcuts' };

export interface Command {
  id: string;
  group: CommandGroupId;
  /** Already translated for the active locale. */
  label: string;
  /** Raw search terms; lowercased only at compare time. */
  keywords: string[];
  target: CommandTarget;
}

export interface BuildCommandsOptions {
  /** Injected so this pure module needs no i18n bootstrap. */
  translate: (key: string, options?: Record<string, unknown>) => string;
  loggedPrayers: readonly LoggablePrayer[];
  /** Prayers the palette may offer; defaults to all five. */
  availablePrayers?: readonly LoggablePrayer[];
}

interface NavDefinition {
  id: string;
  to: string;
  labelKey: string;
  keywords: string[];
}

const NAV_DEFINITIONS: readonly NavDefinition[] = [
  { id: 'nav-today', to: '/', labelKey: 'nav.today', keywords: ['today', 'prayer times'] },
  { id: 'nav-quran', to: '/quran', labelKey: 'nav.quran', keywords: ['quran', 'read'] },
  {
    id: 'nav-bookmarks',
    to: '/quran/bookmarks',
    labelKey: 'nav.bookmarks',
    keywords: ['bookmarks', 'saved'],
  },
  {
    id: 'nav-reader',
    to: '/quran/1',
    labelKey: 'nav.reader',
    keywords: ['reader', 'al-fatihah'],
  },
  { id: 'nav-log', to: '/log', labelKey: 'nav.log', keywords: ['log', 'history'] },
  {
    id: 'nav-calendar',
    to: '/calendar',
    labelKey: 'nav.calendar',
    keywords: ['calendar', 'dates'],
  },
  { id: 'nav-settings', to: '/settings', labelKey: 'nav.settings', keywords: ['settings'] },
];

/** Static navigation commands plus the prayer commands still due today. */
export function buildCommands({
  translate,
  loggedPrayers,
  availablePrayers = LOGGABLE_PRAYERS,
}: BuildCommandsOptions): Command[] {
  const commands: Command[] = NAV_DEFINITIONS.map(({ id, to, labelKey, keywords }) => ({
    id,
    group: 'navigate',
    label: translate(labelKey),
    keywords,
    target: { kind: 'navigate', to },
  }));

  commands.push({
    id: 'help-shortcuts',
    group: 'navigate',
    label: translate('commands.showShortcuts'),
    keywords: ['shortcuts'],
    target: { kind: 'shortcuts' },
  });

  for (const prayer of availablePrayers) {
    if (loggedPrayers.includes(prayer)) continue;
    const prayerName = translate(`prayer.${prayer}`);
    commands.push({
      id: `pray-${prayer}`,
      group: 'prayers',
      label: translate('commands.logPrayer', { prayer: prayerName }),
      keywords: [prayer, prayerName],
      target: { kind: 'pray', prayer },
    });
  }

  return commands;
}

function searchText(command: Command): string {
  return `${command.label} ${command.keywords.join(' ')}`.toLowerCase();
}

function isSubsequence(needle: string, haystack: string): boolean {
  let position = 0;
  for (const char of haystack) {
    if (char === needle[position]) position += 1;
    if (position === needle.length) return true;
  }
  return false;
}

/** NFR-6: fixed group order, then alphabetical within the group. */
function sortByGroup(a: Command, b: Command): number {
  const groupDifference =
    COMMAND_GROUP_ORDER.indexOf(a.group) - COMMAND_GROUP_ORDER.indexOf(b.group);
  return groupDifference !== 0 ? groupDifference : a.label.localeCompare(b.label, 'en');
}

/** Plain boolean subsequence filtering; no scoring, debounce or extra state. */
export function filterCommands(commands: readonly Command[], query: string): Command[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return [...commands].sort(sortByGroup);

  const matched = commands.filter((command) => isSubsequence(needle, searchText(command)));
  return matched.sort(sortByGroup);
}

export interface QuranAyahRef {
  surahId: number;
  ayah: number;
}

const SURAH_PREFIX = /^surah[\s:.]+/i;
const NUMBER_SEPARATOR = /[\s:.]+/;
const DECIMAL = /^\d+$/;
const SIGNED = /^-?\d+$/;

/**
 * Parses a numeric surah reference with an optional ayah: `2:255`, `2 255`,
 * `2.255`, `surah 2:255`. A lone number (`surah 255`) is treated as a surah
 * reference with ayah 1. A non-positive or non-numeric ayah part (`2:0`,
 * `2:-1`, `2:abc`) keeps the surah and drops the ayah, so FR-3's "malformed or
 * out-of-range ayah falls back to the surah top" holds. Surah existence and
 * ayah range are checked by `resolveQuranTarget`.
 */
export function parseQuranAyah(text: string): QuranAyahRef | null {
  const cleaned = text.trim().replace(SURAH_PREFIX, '');
  if (cleaned.length === 0) return null;

  const parts = cleaned.split(NUMBER_SEPARATOR).filter((part) => part.length > 0);
  if (parts.length === 0 || parts.length > 2) return null;

  const [surahText, ayahText] = parts;
  if (!DECIMAL.test(surahText)) return null;
  const surahId = Number(surahText);
  if (!Number.isSafeInteger(surahId) || surahId <= 0) return null;
  if (ayahText === undefined) return { surahId, ayah: 1 };

  if (!SIGNED.test(ayahText)) return { surahId, ayah: 0 };
  const ayah = Number(ayahText);
  return { surahId, ayah: Number.isSafeInteger(ayah) ? ayah : 0 };
}

export interface QuranTarget {
  surahId: number;
  ayah?: number;
}

/**
 * Deep-link safety: the parser cannot know a surah's length, so the caller
 * validates here. A missing, zero or out-of-range ayah resolves to the surah
 * top instead of producing a broken `?ayah=` link.
 */
export function resolveQuranTarget(
  surah: Pick<Surah, 'id' | 'ayah_count'>,
  ayah?: number,
): QuranTarget {
  if (ayah === undefined || !Number.isInteger(ayah) || ayah < 1 || ayah > surah.ayah_count) {
    return { surahId: surah.id };
  }
  return { surahId: surah.id, ayah };
}

/** Case-, space- and punctuation-insensitive key for surah names and queries. */
function nameKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
}

const VOWELS = /[aeiou]/g;

/**
 * Matching keys tolerant of transliteration drift: vowels drop out, doubled
 * letters collapse, and a trailing `h` is treated as optional, so
 * `Al-Faatiha`/`fatiha` share `fth` and `Al-Baqara`/`baqarah` share `bqr`.
 * Keys shorter than three characters are dropped: they would claim one surah
 * and hide the rest of the fuzzy list.
 */
function looseVariants(text: string): string[] {
  const collapsed = nameKey(text).replace(/(.)\1+/g, '$1');
  const skeleton = collapsed.replace(VOWELS, '');
  const variants = new Set([skeleton, skeleton.replace(/h$/, '')]);
  return [...variants].filter((key) => key.length >= 3);
}

/**
 * Resolves a whole Quran query to a deep link: numeric forms (`2:255`,
 * `2 255`), or a transliterated/English/Indonesian surah name with an optional
 * trailing ayah (`al-baqarah 255`, `yasin 255`). Returns `null` when no surah
 * matches, so the caller can fall back to a fuzzy list. FR-3's malformed and
 * out-of-range ayahs resolve to the surah top through `resolveQuranTarget`.
 */
export function resolveQuranQuery(text: string, surahs: readonly Surah[]): QuranTarget | null {
  const numeric = parseQuranAyah(text);
  if (numeric) {
    const surah = surahs.find((item) => item.id === numeric.surahId);
    if (!surah) return null;
    const explicit = text.trim().split(NUMBER_SEPARATOR).filter(Boolean).length > 1;
    return resolveQuranTarget(surah, explicit ? numeric.ayah : undefined);
  }

  const tokens = text.trim().split(NUMBER_SEPARATOR).filter(Boolean);
  if (tokens.length === 0) return null;

  let ayah: number | undefined;
  let nameTokens = tokens;
  const last = tokens[tokens.length - 1];
  if (SIGNED.test(last)) {
    const parsed = Number(last);
    ayah = Number.isSafeInteger(parsed) ? parsed : 0;
    nameTokens = tokens.slice(0, -1);
  }

  const needle = nameKey(nameTokens.join(''));
  if (needle.length < 2) return null;

  const fields = (item: Surah) =>
    [item.name_transliteration, item.name_en, item.name_id].map(nameKey);
  const exact = surahs.find((item) => fields(item).some((key) => key === needle));
  // Loose matching can collide with short English words (`dhuhr` contains the
  // skeleton of Adh-Dhaariyat), so a bare name only matches when the skeletons
  // are equal or one is a prefix of the other. With an explicit ayah the match
  // may be looser (`baqara 255`, `fatiha 7`), because the user has already
  // committed to a Quran reference.
  const needleVariants = ayah === undefined ? [] : looseVariants(needle);
  const bareVariants = ayah === undefined ? looseVariants(needle) : [];
  const surah =
    exact ??
    surahs.find((item) =>
      fields(item).some((key) =>
        looseVariants(key).some((loose) => {
          if (needleVariants.length > 0) {
            return needleVariants.some(
              (candidate) => loose.includes(candidate) || candidate.startsWith(loose),
            );
          }
          return bareVariants.some(
            (candidate) =>
              loose === candidate || loose.startsWith(candidate) || candidate.startsWith(loose),
          );
        }),
      ),
    );
  if (!surah) return null;
  return resolveQuranTarget(surah, ayah);
}
