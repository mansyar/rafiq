import type { TFunction } from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import {
  backupErrorMessage,
  defaultBackupFilename,
  formatBackupDate,
  formatSnapshotTimestamp,
  parseBackupError,
  snapshotReasonLabel,
} from '@/components/backup/messages';

/** Echoes the key and options so the assertions can see what was asked for. */
const t = vi.fn((key: string, options?: Record<string, unknown>) =>
  options ? `${key} ${JSON.stringify(options)}` : key,
) as unknown as TFunction;

describe('backup errors', () => {
  it.each([
    ['E_PARSE', 'settings.backup.errors.parse'],
    ['E_CHECKSUM', 'settings.backup.errors.checksum'],
    ['E_FORMAT_TOO_NEW', 'settings.backup.errors.formatTooNew'],
    ['E_SCHEMA_TOO_NEW', 'settings.backup.errors.schemaTooNew'],
    ['E_COUNT_MISMATCH', 'settings.backup.errors.countMismatch'],
    ['E_INTEGRITY', 'settings.backup.errors.integrity'],
    ['E_TOO_LARGE', 'settings.backup.errors.tooLarge'],
    ['E_BUSY', 'settings.backup.errors.busy'],
    ['E_IO', 'settings.backup.errors.io'],
  ])('localizes %s', (code, key) => {
    expect(backupErrorMessage(t, { code, message: 'ignored' })).toBe(key);
  });

  it('reads a code out of a prefixed string rejection', () => {
    expect(parseBackupError('E_CHECKSUM: the payload changed')).toEqual({
      code: 'E_CHECKSUM',
      message: 'E_CHECKSUM: the payload changed',
    });
  });

  it('drops the raw code from an unknown server message', () => {
    const message = backupErrorMessage(t, {
      code: 'E_FUTURE',
      message: 'E_FUTURE: something new went wrong',
    });

    expect(message).toBe('settings.backup.errors.unknown {"message":"something new went wrong"}');
    expect(message).not.toContain('E_FUTURE');
  });

  it('uses the plain message of an Error without a code', () => {
    expect(backupErrorMessage(t, new Error('disk on fire'))).toBe(
      'settings.backup.errors.unknown {"message":"disk on fire"}',
    );
  });

  it('falls back when the rejection carries nothing useful', () => {
    expect(backupErrorMessage(t, null)).toBe('settings.backup.errors.generic');
    expect(backupErrorMessage(t, { other: true })).toBe('settings.backup.errors.generic');
  });
});

describe('filenames and timestamps', () => {
  it('names a default backup with the local date and minute', () => {
    expect(defaultBackupFilename(new Date(2026, 0, 5, 7, 8))).toBe(
      'rafiq-backup-20260105-0708.json',
    );
  });

  it('formats a snapshot timestamp and passes others through', () => {
    expect(formatSnapshotTimestamp('20261204T031500Z', 'en-GB')).toContain('2026');
    expect(formatSnapshotTimestamp('not-a-timestamp', 'en-GB')).toBe('not-a-timestamp');
  });

  it('returns an unparsable date unchanged', () => {
    expect(formatBackupDate('yesterday', 'en-GB')).toBe('yesterday');
  });
});

describe('snapshot reasons', () => {
  it('localizes a pre-migration reason with both versions', () => {
    expect(snapshotReasonLabel(t, 'pre-migration-v3-to-v4')).toBe(
      'settings.backup.snapshotReasons.preMigration {"from":"3","to":"4"}',
    );
  });

  it('localizes the pre-restore reason', () => {
    expect(snapshotReasonLabel(t, 'pre-restore')).toBe(
      'settings.backup.snapshotReasons.preRestore',
    );
  });

  it('leaves an unknown reason alone', () => {
    expect(snapshotReasonLabel(t, 'manual')).toBe('manual');
  });
});
