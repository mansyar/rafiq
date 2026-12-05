import { useQuery } from '@tanstack/react-query';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  buildCommands,
  COMMAND_GROUP_ORDER,
  type Command,
  filterCommands,
  resolveQuranQuery,
} from '@/lib/commands';
import { getPrayerLog, LOGGABLE_PRAYERS, logQueryKeys } from '@/lib/log';
import { getResolvedLocation, todayDateString } from '@/lib/prayer';
import { listSurahs, type Surah } from '@/lib/quran';
import { commandTranslate, useCommandActions } from './use-command-actions';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  initialQuery?: string;
  onOpenShortcuts?: () => void;
}

function surahCommands(surahs: readonly Surah[]): Command[] {
  return surahs.map((surah) => ({
    id: `surah-${surah.id}`,
    group: 'quran',
    label: `${surah.name_transliteration} ${surah.id}`,
    keywords: [surah.name_en, surah.name_id, surah.name_ar, String(surah.id)],
    target: { kind: 'quran', surahId: surah.id },
  }));
}

/**
 * Reuses the Phase 1 resolver: a numeric reference or a surah name (with an
 * optional trailing ayah) selects one surah directly; anything else is a fuzzy
 * surah search capped at five.
 */
function quranResults(query: string, surahs: readonly Surah[]): Command[] {
  const target = resolveQuranQuery(query, surahs);
  if (!target) return filterCommands(surahCommands(surahs), query).slice(0, 5);

  const surah = surahs.find((item) => item.id === target.surahId);
  if (!surah) return [];
  const suffix = target.ayah === undefined ? '' : `:${target.ayah}`;
  return [
    {
      id: `surah-${surah.id}`,
      group: 'quran',
      label: `${surah.name_transliteration} ${surah.id}${suffix}`,
      keywords: [],
      target: { kind: 'quran', surahId: target.surahId, ayah: target.ayah },
    },
  ];
}

/** Accessible combobox/listbox dialog. Global shortcuts are Phase 3's wiring. */
export function CommandPalette({
  open,
  onClose,
  initialQuery,
  onOpenShortcuts,
}: CommandPaletteProps) {
  const { t } = useTranslation();
  const translate = (key: string, options?: Record<string, unknown>) =>
    commandTranslate(t, key, options);

  const id = useId();
  const titleId = `${id}-title`;
  const listboxId = `${id}-listbox`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const locationQuery = useQuery({
    queryKey: ['resolved-location'],
    queryFn: getResolvedLocation,
    staleTime: 5 * 60 * 1000,
  });
  const today = todayDateString(new Date(), locationQuery.data?.timezone);
  const logQuery = useQuery({
    queryKey: logQueryKeys.range(today, today),
    queryFn: () => getPrayerLog(today, today),
    enabled: open,
  });
  const surahQuery = useQuery({
    // Shares the Quran list page's cache entry instead of fetching a second copy.
    queryKey: ['quran-list'],
    queryFn: listSurahs,
    staleTime: Infinity,
    enabled: open,
  });
  const { clearNotice, notice, run } = useCommandActions({ onClose, today });

  const loggedPrayers = (logQuery.data ?? []).map((entry) => entry.prayer);
  // FR-4: never offer a prayer before the log has loaded, or an already-logged
  // prayer would flash as available on the first open. `isFetching` also keeps
  // a stale cache from re-offering a prayer while the invalidation refetch runs.
  const availablePrayers = logQuery.isSuccess && !logQuery.isFetching ? LOGGABLE_PRAYERS : [];
  const staticResults = filterCommands(
    buildCommands({ translate, loggedPrayers, availablePrayers }),
    query,
  );
  const results = [...staticResults, ...quranResults(query, surahQuery.data ?? [])].sort(
    (a, b) => COMMAND_GROUP_ORDER.indexOf(a.group) - COMMAND_GROUP_ORDER.indexOf(b.group),
  );
  const safeIndex = results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1);
  const active = safeIndex < 0 ? undefined : results[safeIndex];

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery ?? '');
    setActiveIndex(0);
    clearNotice();

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const otherModal = Array.from(
      document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
    ).some((element) => element !== dialogRef.current);
    // FR-10: never pull focus out of a dialog that is already open.
    if (otherModal) return;
    inputRef.current?.focus();
    return () => previous?.focus();
  }, [open, initialQuery, clearNotice]);

  useEffect(() => {
    if (!open || safeIndex < 0) return;
    const option = document.getElementById(`${id}-option-${safeIndex}`);
    // jsdom has no layout, so the optional call keeps the harness quiet.
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [open, safeIndex, id]);

  function selectCommand(command: Command): void {
    if (command.target.kind === 'shortcuts') {
      onClose();
      onOpenShortcuts?.();
      return;
    }
    void run(command);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        onClose();
        return;
      case 'Tab':
        event.preventDefault();
        inputRef.current?.focus();
        return;
      case 'ArrowDown':
        event.preventDefault();
        if (results.length > 0) setActiveIndex((index) => (index + 1) % results.length);
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (results.length > 0) {
          setActiveIndex((index) => (index - 1 + results.length) % results.length);
        }
        return;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        return;
      case 'End':
        event.preventDefault();
        setActiveIndex(Math.max(0, results.length - 1));
        return;
      case 'Enter':
        event.preventDefault();
        if (active) selectCommand(active);
        return;
      default:
        return;
    }
  }

  return (
    <>
      {/* Lives outside the dialog so a confirmation survives closing it. */}
      <div aria-live="polite" className="sr-only">
        {notice}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink-950/40 p-4 pt-[10vh]">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-xl overflow-hidden rounded-lg border border-border bg-background shadow-lg"
          >
            <h2 id={titleId} className="sr-only">
              {translate('commands.title')}
            </h2>
            <div className="border-b p-3">
              <input
                ref={inputRef}
                role="combobox"
                type="text"
                autoComplete="off"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleKeyDown}
                aria-label={translate('commands.title')}
                aria-autocomplete="list"
                aria-controls={listboxId}
                aria-expanded="true"
                aria-activedescendant={active ? optionId(safeIndex) : undefined}
                placeholder={translate('commands.placeholder')}
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <p aria-live="polite" className="sr-only">
              {translate('commands.resultCount', { count: results.length })}
            </p>
            <div
              id={listboxId}
              role="listbox"
              aria-label={translate('commands.listLabel')}
              className="max-h-[60vh] overflow-y-auto p-2"
            >
              {COMMAND_GROUP_ORDER.map((group) => {
                const items = results.filter((command) => command.group === group);
                if (items.length === 0) return null;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: ARIA listbox groups are not fieldsets
                  <div
                    key={group}
                    role="group"
                    aria-label={translate(`commands.group.${group}`)}
                    className="mb-2 last:mb-0"
                  >
                    <div
                      aria-hidden="true"
                      className="px-2 py-1 text-xs font-medium uppercase tracking-wide text-muted-foreground"
                    >
                      {translate(`commands.group.${group}`)}
                    </div>
                    {items.map((command) => {
                      const index = results.indexOf(command);
                      return (
                        // biome-ignore lint/a11y/useFocusableInteractive: the combobox input keeps focus
                        // biome-ignore lint/a11y/useKeyWithClickEvents: Enter is handled on that input
                        <div
                          key={command.id}
                          id={optionId(index)}
                          role="option"
                          aria-selected={index === safeIndex}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => selectCommand(command)}
                          className="cursor-pointer rounded-md px-2 py-2 text-sm aria-selected:bg-accent"
                        >
                          {command.label}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            {results.length === 0 && (
              <p className="p-4 text-sm text-muted-foreground">{translate('commands.empty')}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
