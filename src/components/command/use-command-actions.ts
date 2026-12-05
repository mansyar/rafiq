import { useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import type { Command } from '@/lib/commands';
import { logPrayer, logQueryKeys } from '@/lib/log';

/**
 * Phase 3 owns the locale catalog, but Phase 2 must render readable English
 * until those keys land. `defaultValue` is only used while a key is missing, so
 * translated catalogs take over as soon as they are added.
 */
const FALLBACKS: Record<string, string> = {
  'commands.title': 'Command palette',
  'commands.placeholder': 'Search commands…',
  'commands.listLabel': 'Commands',
  'commands.group.navigate': 'Navigate',
  'commands.group.quran': 'Quran',
  'commands.group.prayers': 'Prayers',
  'commands.resultCount': '{{count}} results',
  'commands.empty': 'No matching commands',
  'commands.logPrayer': 'Log {{prayer}}',
  'commands.loggedPrayer': 'Logged {{prayer}}',
  'commands.logFailed': 'Could not log the prayer',
};

export function commandTranslate(
  t: TFunction,
  key: string,
  options?: Record<string, unknown>,
): string {
  const fallback = FALLBACKS[key];
  if (!options) return fallback ? t(key, { defaultValue: fallback }) : t(key);
  return fallback ? t(key, { ...options, defaultValue: fallback }) : t(key, options);
}

interface UseCommandActionsOptions {
  onClose: () => void;
  /** Resolved-location date, shared with the query that filters logged prayers. */
  today: string;
}

export interface CommandActions {
  run: (command: Command) => Promise<void>;
  notice: string;
  clearNotice: () => void;
}

/** Executes a palette command. All side effects live here, not in the dialog. */
export function useCommandActions({ onClose, today }: UseCommandActionsOptions): CommandActions {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [notice, setNotice] = useState('');
  const clearNotice = useCallback(() => setNotice(''), []);

  async function run(command: Command): Promise<void> {
    setNotice('');
    const target = command.target;

    if (target.kind === 'navigate') {
      navigate(target.to);
      onClose();
      return;
    }
    if (target.kind === 'quran') {
      const suffix = target.ayah === undefined ? '' : `?ayah=${target.ayah}`;
      navigate(`/quran/${target.surahId}${suffix}`);
      onClose();
      return;
    }

    // The palette opens the sheet itself; this guard keeps the union exhaustively
    // narrowed so a shortcuts target can never be treated as a prayer log.
    if (target.kind === 'shortcuts') return;

    try {
      await logPrayer(target.prayer, today);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: logQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: logQueryKeys.analyticsAll }),
      ]);
      const name = commandTranslate(t, `prayer.${target.prayer}`);
      setNotice(commandTranslate(t, 'commands.loggedPrayer', { prayer: name }));
      onClose();
    } catch {
      // The palette stays open and announces the failure instead of throwing.
      setNotice(commandTranslate(t, 'commands.logFailed'));
    }
  }

  return { run, notice, clearNotice };
}
