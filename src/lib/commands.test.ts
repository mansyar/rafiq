import { describe, expect, it } from 'vitest';

import {
  buildCommands,
  COMMAND_GROUP_ORDER,
  type Command,
  type CommandGroupId,
  filterCommands,
  parseQuranAyah,
  resolveQuranQuery,
  resolveQuranTarget,
} from './commands';
import { LOGGABLE_PRAYERS, type LoggablePrayer } from './log';
import type { Surah } from './quran';

const TRANSLATIONS: Record<string, string> = {
  'nav.today': 'Today',
  'nav.quran': 'Quran',
  'nav.bookmarks': 'Bookmarks',
  'nav.reader': 'Reader',
  'nav.log': 'Log',
  'nav.calendar': 'Calendar',
  'nav.settings': 'Settings',
  'commands.logPrayer': 'Log {{prayer}}',
  'commands.showShortcuts': 'Show keyboard shortcuts',
  'prayer.fajr': 'Fajr',
  'prayer.dhuhr': 'Dhuhr',
  'prayer.asr': 'Asr',
  'prayer.maghrib': 'Maghrib',
  'prayer.isha': 'Isha',
};

function translate(key: string, options?: Record<string, unknown>): string {
  const template = TRANSLATIONS[key] ?? key;
  const prayer = options?.prayer;
  return typeof prayer === 'string' ? template.replace('{{prayer}}', prayer) : template;
}

function build(loggedPrayers: readonly LoggablePrayer[] = []): Command[] {
  return buildCommands({ translate, loggedPrayers });
}

function command(id: string, group: CommandGroupId, label: string): Command {
  return { id, group, label, keywords: [], target: { kind: 'navigate', to: '/' } };
}

describe('buildCommands', () => {
  it('exposes the fixed group order', () => {
    expect(COMMAND_GROUP_ORDER).toEqual(['navigate', 'quran', 'prayers']);
  });

  it('builds seven navigation commands in the specified order', () => {
    const commands = build()
      .filter((item) => item.group === 'navigate')
      .slice(0, 7);
    expect(commands.map((item) => item.id)).toEqual([
      'nav-today',
      'nav-quran',
      'nav-bookmarks',
      'nav-reader',
      'nav-log',
      'nav-calendar',
      'nav-settings',
    ]);
    expect(commands.map((item) => item.target)).toEqual([
      { kind: 'navigate', to: '/' },
      { kind: 'navigate', to: '/quran' },
      { kind: 'navigate', to: '/quran/bookmarks' },
      { kind: 'navigate', to: '/quran/1' },
      { kind: 'navigate', to: '/log' },
      { kind: 'navigate', to: '/calendar' },
      { kind: 'navigate', to: '/settings' },
    ]);
  });

  it('appends the shortcuts command last in the navigate group', () => {
    const commands = build().filter((item) => item.group === 'navigate');
    const shortcuts = commands[commands.length - 1];
    expect(shortcuts.id).toBe('help-shortcuts');
    expect(shortcuts.label).toBe('Show keyboard shortcuts');
    expect(shortcuts.keywords).toContain('shortcuts');
    expect(shortcuts.target).toEqual({ kind: 'shortcuts' });
  });

  it('builds one prayer command per loggable prayer with localized keywords', () => {
    const commands = build().filter((item) => item.group === 'prayers');
    expect(commands.map((item) => item.id)).toEqual(LOGGABLE_PRAYERS.map((p) => `pray-${p}`));
    expect(commands.map((item) => item.label)).toEqual([
      'Log Fajr',
      'Log Dhuhr',
      'Log Asr',
      'Log Maghrib',
      'Log Isha',
    ]);
    expect(commands[0].target).toEqual({ kind: 'pray', prayer: 'fajr' });
    expect(commands[0].keywords).toContain('fajr');
    expect(commands[0].keywords).toContain('Fajr');
  });

  it('omits a prayer that is already logged', () => {
    const commands = build(['fajr']);
    expect(commands.map((item) => item.id)).not.toContain('pray-fajr');
    expect(commands.map((item) => item.id)).toContain('pray-dhuhr');
  });

  it('has no prayer commands when all five are logged', () => {
    expect(build([...LOGGABLE_PRAYERS]).filter((item) => item.group === 'prayers')).toEqual([]);
  });

  it('uses unique ids', () => {
    const ids = build().map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('filterCommands', () => {
  const commands = build();

  it('matches the Today command with the "tp" subsequence', () => {
    expect(filterCommands(commands, 'tp').map((item) => item.id)).toEqual(['nav-today']);
  });

  it('matches a prayer by name', () => {
    expect(filterCommands(commands, 'fajr').map((item) => item.id)).toEqual(['pray-fajr']);
  });

  it('is case-insensitive', () => {
    expect(filterCommands(commands, 'FAJR').map((item) => item.id)).toEqual(['pray-fajr']);
  });

  it('sorts an empty query by group then label (NFR-6)', () => {
    const sorted = filterCommands(commands, '').map((item) => item.id);
    expect(sorted).toEqual([
      'nav-bookmarks',
      'nav-calendar',
      'nav-log',
      'nav-quran',
      'nav-reader',
      'nav-settings',
      'help-shortcuts',
      'nav-today',
      'pray-asr',
      'pray-dhuhr',
      'pray-fajr',
      'pray-isha',
      'pray-maghrib',
    ]);
  });

  it('sorts a whitespace-only query the same way', () => {
    expect(filterCommands(commands, '   ')).toEqual(filterCommands(commands, ''));
  });

  it('returns no results for a 200-character query', () => {
    expect(filterCommands(commands, 'x'.repeat(200))).toEqual([]);
  });

  it('sorts by group order then by label with an explicit locale', () => {
    const shuffled: Command[] = [
      command('pray-beta', 'prayers', 'Beta'),
      command('nav-zebra', 'navigate', 'Zebra'),
      command('quran-alpha', 'quran', 'Alpha'),
      command('nav-alpha', 'navigate', 'Alpha'),
      command('pray-alpha', 'prayers', 'Alpha'),
    ];
    expect(filterCommands(shuffled, 'a').map((item) => item.id)).toEqual([
      'nav-alpha',
      'nav-zebra',
      'quran-alpha',
      'pray-alpha',
      'pray-beta',
    ]);
  });
});

describe('parseQuranAyah', () => {
  it.each(['2:255', '2 255', '2.255', 'surah 2:255'])('parses %s', (text) => {
    expect(parseQuranAyah(text)).toEqual({ surahId: 2, ayah: 255 });
  });

  it('recognizes a bare surah reference', () => {
    expect(parseQuranAyah('surah 255')).toEqual({ surahId: 255, ayah: 1 });
  });

  it.each(['0:1', 'abc', ':', ''])('rejects %s', (text) => {
    expect(parseQuranAyah(text)).toBeNull();
  });

  it('keeps the surah when the ayah part is unusable', () => {
    expect(parseQuranAyah('2:0')).toEqual({ surahId: 2, ayah: 0 });
    expect(parseQuranAyah('2:-1')).toEqual({ surahId: 2, ayah: -1 });
    expect(parseQuranAyah('2:x')).toEqual({ surahId: 2, ayah: 0 });
  });
});

describe('resolveQuranTarget', () => {
  const surah: Pick<Surah, 'id' | 'ayah_count'> = { id: 2, ayah_count: 286 };

  it('keeps an in-range ayah', () => {
    expect(resolveQuranTarget(surah, 255)).toEqual({ surahId: 2, ayah: 255 });
  });

  it('falls back to the surah top for an out-of-range ayah', () => {
    expect(resolveQuranTarget(surah, 999)).toEqual({ surahId: 2 });
  });

  it('falls back to the surah top for zero and missing ayahs', () => {
    expect(resolveQuranTarget(surah, 0)).toEqual({ surahId: 2 });
    expect(resolveQuranTarget(surah)).toEqual({ surahId: 2 });
  });
});
describe('resolveQuranQuery', () => {
  // Names copied from src-tauri/assets/quran/quran.json so the tests exercise
  // the spellings the app actually ships.
  const surah = (id: number, name: string, ayahCount: number): Surah => ({
    id,
    name_ar: '',
    name_transliteration: name,
    name_en: name,
    name_id: name,
    ayah_count: ayahCount,
    revelation_type: 'meccan',
    ayahs: [],
  });
  const surahs: Surah[] = [
    surah(1, 'Al-Faatiha', 7),
    surah(2, 'Al-Baqara', 286),
    surah(18, 'Al-Kahf', 110),
    surah(36, 'Yaseen', 83),
  ];

  it.each(['2:255', '2 255', 'surah 2:255'])('deep-links %s', (text) => {
    expect(resolveQuranQuery(text, surahs)).toEqual({ surahId: 2, ayah: 255 });
  });

  it('deep-links a transliterated name with a trailing ayah', () => {
    expect(resolveQuranQuery('al-baqara 255', surahs)).toEqual({ surahId: 2, ayah: 255 });
    expect(resolveQuranQuery('yaseen 5', surahs)).toEqual({ surahId: 36, ayah: 5 });
    expect(resolveQuranQuery('al baqara 255', surahs)).toEqual({ surahId: 2, ayah: 255 });
  });

  it.each([
    ['baqara 255', 2, 255],
    ['baqarah 255', 2, 255],
    ['fatiha 7', 1, 7],
    ['yasin 5', 36, 5],
    ['kahf 10', 18, 10],
  ])('tolerates transliteration drift: %s', (query, surahId, ayah) => {
    expect(resolveQuranQuery(query, surahs)).toEqual({ surahId, ayah });
  });

  it('opens a bare name at the surah top', () => {
    expect(resolveQuranQuery('yaseen', surahs)).toEqual({ surahId: 36 });
    expect(resolveQuranQuery('al-faatiha', surahs)).toEqual({ surahId: 1 });
  });

  it('keeps a short query fuzzy instead of claiming one surah', () => {
    expect(resolveQuranQuery('al', surahs)).toBeNull();
  });

  it('does not deep-link a bare partial name', () => {
    expect(resolveQuranQuery('kahf', surahs)).toBeNull();
  });

  it('still tolerates spelling drift for a bare name', () => {
    expect(resolveQuranQuery('yasin', surahs)).toEqual({ surahId: 36 });
  });

  it.each(['dhuhr', 'asr', 'maghrib', 'isha'])(
    'does not claim a surah for the prayer %s',
    (prayer) => {
      expect(resolveQuranQuery(prayer, surahs)).toBeNull();
    },
  );

  it('falls back to the surah top for a zero, negative or out-of-range ayah', () => {
    expect(resolveQuranQuery('2:0', surahs)).toEqual({ surahId: 2 });
    expect(resolveQuranQuery('2:-1', surahs)).toEqual({ surahId: 2 });
    expect(resolveQuranQuery('2:999', surahs)).toEqual({ surahId: 2 });
    expect(resolveQuranQuery('al-baqarah 999', surahs)).toEqual({ surahId: 2 });
  });

  it('returns null when no surah matches', () => {
    expect(resolveQuranQuery('qqq', surahs)).toBeNull();
    expect(resolveQuranQuery('999', surahs)).toBeNull();
  });
});
