import { describe, expect, it } from 'vitest';

import {
  buildCommands,
  COMMAND_GROUP_ORDER,
  type Command,
  type CommandGroupId,
  filterCommands,
  parseQuranAyah,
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

  it('returns all commands in registry order for an empty query', () => {
    expect(filterCommands(commands, '')).toEqual(commands);
  });

  it('returns all commands in registry order for a whitespace-only query', () => {
    expect(filterCommands(commands, '   ')).toEqual(commands);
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

  it.each(['0:1', '2:0', 'abc', '2:x', ':', ''])('rejects %s', (text) => {
    expect(parseQuranAyah(text)).toBeNull();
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
