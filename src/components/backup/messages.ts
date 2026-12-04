import type { TFunction } from 'i18next';

/**
 * Maps the stable backend error codes to locale keys (FR-10). Anything not in
 * this table falls back to the server-provided message, never to the raw code.
 */
const ERROR_KEYS: Record<string, string> = {
  E_PARSE: 'settings.backup.errors.parse',
  E_CHECKSUM: 'settings.backup.errors.checksum',
  E_FORMAT_TOO_NEW: 'settings.backup.errors.formatTooNew',
  E_SCHEMA_TOO_NEW: 'settings.backup.errors.schemaTooNew',
  E_COUNT_MISMATCH: 'settings.backup.errors.countMismatch',
  E_INTEGRITY: 'settings.backup.errors.integrity',
  E_TOO_LARGE: 'settings.backup.errors.tooLarge',
  E_BUSY: 'settings.backup.errors.busy',
  E_IO: 'settings.backup.errors.io',
};

interface ParsedBackupError {
  code: string | null;
  message: string | null;
}

/** Reads the `{ code, message }` payload an invoke rejection may carry. */
export function parseBackupError(error: unknown): ParsedBackupError {
  if (typeof error === 'string') {
    const prefix = /^(E_[A-Z_]+)\b/.exec(error);
    return { code: prefix?.[1] ?? null, message: error };
  }
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const code = typeof record.code === 'string' ? record.code : null;
    const message =
      typeof record.message === 'string'
        ? record.message
        : error instanceof Error
          ? error.message
          : null;
    if (code || message) return { code, message };
  }
  return { code: null, message: null };
}

/**
 * Localizes a failed backup command: a known code always wins, an unknown code
 * surfaces the server message, and anything else gets the generic fallback.
 */
export function backupErrorMessage(t: TFunction, error: unknown): string {
  const { code, message } = parseBackupError(error);
  const key = code ? ERROR_KEYS[code] : undefined;
  if (key) return t(key);
  // Server messages are prefixed `CODE: text`; never echo the raw code.
  const detail = message?.replace(/^E_[A-Z_]+:\s*/, '') ?? '';
  if (detail) return t('settings.backup.errors.unknown', { message: detail });
  return t('settings.backup.errors.generic');
}

/** `rafiq-backup-YYYYMMDD-HHmm.json` in the user's local time (FR-1). */
export function defaultBackupFilename(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `rafiq-backup-${date}-${time}.json`;
}

/** Formats an RFC3339 instant (or returns it unchanged when unparsable). */
export function formatBackupDate(value: string, locale: string | undefined): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return value;
  }
}

const SNAPSHOT_TIMESTAMP = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

/** Formats a snapshot's `YYYYMMDDTHHmmssZ` filename timestamp for display. */
export function formatSnapshotTimestamp(timestamp: string, locale: string | undefined): string {
  const match = SNAPSHOT_TIMESTAMP.exec(timestamp);
  if (!match) return timestamp;
  const [, year, month, day, hour, minute, second] = match;
  const date = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    ),
  );
  return formatBackupDate(date.toISOString(), locale);
}

const PRE_MIGRATION_REASON = /^pre-migration-v(\d+)-to-v(\d+)$/;

/** Localizes a snapshot reason slug, falling back to the raw reason. */
export function snapshotReasonLabel(t: TFunction, reason: string): string {
  const migration = PRE_MIGRATION_REASON.exec(reason);
  if (migration) {
    return t('settings.backup.snapshotReasons.preMigration', {
      from: migration[1],
      to: migration[2],
    });
  }
  if (reason === 'pre-restore') {
    return t('settings.backup.snapshotReasons.preRestore');
  }
  return reason;
}
