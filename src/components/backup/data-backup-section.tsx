import { useQuery } from '@tanstack/react-query';
import { listen } from '@tauri-apps/api/event';
import { open, save } from '@tauri-apps/plugin-dialog';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  type BackupCounts,
  type BackupPreview,
  exportBackup,
  inspectBackup,
  listSnapshots,
  restoreBackup,
  restoreSnapshot,
  type SnapshotEntry,
} from '@/lib/ipc';
import { isTauri } from '@/lib/tauri';
import { ConfirmDialog } from './confirm-dialog';
import {
  backupErrorMessage,
  defaultBackupFilename,
  formatBackupDate,
  formatSnapshotTimestamp,
  snapshotReasonLabel,
} from './messages';

const COUNT_KEYS = [
  'meta',
  'settings',
  'prayer_log',
  'recitation',
  'quran_bookmarks',
  'quran_surah_notes',
  'quran_progress',
] as const satisfies readonly (keyof BackupCounts)[];

type RestoreCandidate =
  | { kind: 'backup'; path: string; preview: BackupPreview }
  | { kind: 'snapshot'; snapshot: SnapshotEntry };

type StatusMessage = { kind: 'success' | 'error'; text: string };

type Busy = 'export' | 'inspect' | 'restore' | null;

const defaultReload = () => window.location.reload();

interface DataBackupSectionProps {
  /** Reloads the webview after a restore; tests inject a spy (NFR-6). */
  onReload?: () => void;
}

/** Backup status text: polite live region, styled by outcome. */
function StatusLine({ status }: { status: StatusMessage | null }) {
  if (!status) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={status.kind === 'error' ? 'text-sm text-destructive' : 'text-sm text-emerald-700'}
    >
      {status.text}
    </p>
  );
}

/** Confirm-dialog body for a chosen backup: date, versions, and row counts. */
function BackupSummary({
  preview,
  locale,
}: {
  preview: BackupPreview;
  locale: string | undefined;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{t('settings.backup.summaryExportedAt')}</dt>
        <dd>{formatBackupDate(preview.exported_at, locale)}</dd>
        <dt className="text-muted-foreground">{t('settings.backup.summaryAppVersion')}</dt>
        <dd>{preview.app_version}</dd>
        <dt className="text-muted-foreground">{t('settings.backup.summarySchema')}</dt>
        <dd>{preview.schema_version}</dd>
      </dl>
      <div>
        <p className="mb-1 text-sm font-medium">{t('settings.backup.summaryCounts')}</p>
        <table className="w-full text-sm">
          <caption className="sr-only">{t('settings.backup.summaryCountsCaption')}</caption>
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="py-1 font-medium">
                {t('settings.backup.table')}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {t('settings.backup.rows')}
              </th>
            </tr>
          </thead>
          <tbody>
            {COUNT_KEYS.map((key) => (
              <tr key={key} className="border-t border-border/60">
                <th scope="row" className="py-1 font-normal">
                  {t(`settings.backup.counts.${key}`)}
                </th>
                <td className="py-1 text-right tabular-nums">{preview.counts[key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Data & Backup settings (FR-1, FR-3, FR-7): export the database to a file,
 * restore one after an explicit summary + confirmation, and restore any
 * automatic pre-restore/pre-migration snapshot.
 */
export function DataBackupSection({ onReload = defaultReload }: DataBackupSectionProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const [busy, setBusy] = useState<Busy>(null);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [candidate, setCandidate] = useState<RestoreCandidate | null>(null);

  const snapshots = useQuery({ queryKey: ['backup-snapshots'], queryFn: listSnapshots });

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void listen('backup:restored', () => onReload())
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch(() => {
        // Event wiring is best-effort in non-Tauri development builds.
      });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [onReload]);

  async function handleExport() {
    setStatus(null);
    let path: string | null;
    try {
      path = await save({
        title: t('settings.backup.exportDialogTitle'),
        defaultPath: defaultBackupFilename(),
        filters: [{ name: t('settings.backup.jsonFilter'), extensions: ['json'] }],
      });
    } catch (error) {
      setStatus({ kind: 'error', text: backupErrorMessage(t, error) });
      return;
    }
    if (!path) return; // Cancelled at the save dialog.

    setBusy('export');
    try {
      await exportBackup(path);
      setStatus({ kind: 'success', text: t('settings.backup.exportSaved') });
    } catch (error) {
      setStatus({ kind: 'error', text: backupErrorMessage(t, error) });
    } finally {
      setBusy(null);
    }
  }

  async function handlePickBackup() {
    setStatus(null);
    let selection: string | string[] | null;
    try {
      selection = await open({
        multiple: false,
        directory: false,
        filters: [{ name: t('settings.backup.jsonFilter'), extensions: ['json'] }],
      });
    } catch (error) {
      setStatus({ kind: 'error', text: backupErrorMessage(t, error) });
      return;
    }
    const path = typeof selection === 'string' ? selection : null;
    if (!path) return; // Cancelled at the file picker.

    setBusy('inspect');
    try {
      const preview = await inspectBackup(path);
      setCandidate({ kind: 'backup', path, preview });
    } catch (error) {
      setStatus({ kind: 'error', text: backupErrorMessage(t, error) });
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirmRestore() {
    if (!candidate) return;
    setBusy('restore');
    try {
      if (candidate.kind === 'backup') {
        await restoreBackup(candidate.path);
      } else {
        await restoreSnapshot(candidate.snapshot.path);
      }
      setCandidate(null);
      setStatus({ kind: 'success', text: t('settings.backup.restored') });
      void snapshots.refetch();
      onReload();
    } catch (error) {
      setCandidate(null);
      setStatus({ kind: 'error', text: backupErrorMessage(t, error) });
    } finally {
      setBusy(null);
    }
  }

  const snapshotTime = (snapshot: SnapshotEntry) =>
    formatSnapshotTimestamp(snapshot.timestamp, locale);

  return (
    <section className="space-y-4" aria-labelledby="settings-backup-title">
      <div>
        <h2 id="settings-backup-title" className="text-sm font-medium">
          {t('settings.backup.title')}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{t('settings.backup.privacy')}</p>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium">{t('settings.backup.exportTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('settings.backup.exportHint')}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy !== null}
          onClick={() => void handleExport()}
        >
          {busy === 'export' ? t('settings.backup.exporting') : t('settings.backup.export')}
        </Button>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium">{t('settings.backup.restoreTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('settings.backup.restoreHint')}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy !== null}
          onClick={() => void handlePickBackup()}
        >
          {busy === 'inspect' ? t('settings.backup.inspecting') : t('settings.backup.restore')}
        </Button>
      </div>

      <div className="space-y-2">
        <div>
          <p className="text-sm font-medium">{t('settings.backup.snapshotsTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('settings.backup.snapshotsHint')}</p>
        </div>
        {snapshots.isLoading ? (
          <p className="text-sm text-muted-foreground">{t('settings.backup.snapshotsLoading')}</p>
        ) : null}
        {snapshots.isError ? (
          <p role="status" aria-live="polite" className="text-sm text-destructive">
            {t('settings.backup.snapshotsLoadError')}
          </p>
        ) : null}
        {!snapshots.isLoading && !snapshots.isError && snapshots.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('settings.backup.snapshotsEmpty')}</p>
        ) : null}
        {snapshots.data && snapshots.data.length > 0 ? (
          <ul className="space-y-1.5">
            {snapshots.data.map((snapshot) => (
              <li
                key={snapshot.path}
                className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm tabular-nums">{snapshotTime(snapshot)}</p>
                  <p className="text-xs text-muted-foreground">
                    {snapshotReasonLabel(t, snapshot.reason)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  aria-label={t('settings.backup.snapshotRestoreAria', {
                    time: snapshotTime(snapshot),
                  })}
                  onClick={() => setCandidate({ kind: 'snapshot', snapshot })}
                >
                  {t('settings.backup.snapshotRestore')}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <StatusLine status={status} />

      <ConfirmDialog
        open={candidate !== null}
        title={
          candidate?.kind === 'snapshot'
            ? t('settings.backup.snapshotConfirmTitle')
            : t('settings.backup.restoreConfirmTitle')
        }
        confirmLabel={t('settings.backup.restoreAction')}
        pendingLabel={t('settings.backup.restoring')}
        pending={busy === 'restore'}
        cancelLabel={t('settings.cancel')}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setCandidate(null)}
      >
        {candidate?.kind === 'snapshot' ? (
          <p className="text-sm text-muted-foreground">
            {t('settings.backup.snapshotConfirmBody', {
              time: snapshotTime(candidate.snapshot),
              reason: snapshotReasonLabel(t, candidate.snapshot.reason),
            })}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {t('settings.backup.restoreConfirmBody')}
            </p>
            {candidate?.kind === 'backup' ? (
              <BackupSummary preview={candidate.preview} locale={locale} />
            ) : null}
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}
