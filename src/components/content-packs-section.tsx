import { useQuery, useQueryClient } from '@tanstack/react-query';
import { open } from '@tauri-apps/plugin-dialog';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '@/components/backup/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  CONTENT_PACKS_QUERY_KEY,
  inspectContentPack,
  installContentPack,
  invalidateAfterPackChange,
  listContentPacks,
  type PackId,
  type PackInspection,
  type PackStatus,
  packErrorMessage,
  resetContentPack,
  rollbackContentPack,
} from '@/lib/packs';

type Busy = 'inspect' | 'install' | 'rollback' | 'reset' | null;
type Tone = 'success' | 'error';
interface StatusMessage {
  tone: Tone;
  text: string;
}
interface Candidate {
  path: string;
  inspection: PackInspection;
}
type Dialog =
  | { kind: 'install'; candidate: Candidate }
  | { kind: 'rollback'; status: PackStatus }
  | { kind: 'reset'; status: PackStatus }
  | null;

function statusClass(tone: Tone): string {
  return tone === 'success' ? 'text-accent-emerald' : 'text-status-error';
}

function formatPackDate(value: string, locale: string | undefined): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
      date,
    );
  } catch {
    return value;
  }
}

function formatPackBytes(bytes: number, locale: string | undefined): string {
  try {
    return bytes.toLocaleString(locale);
  } catch {
    return bytes.toLocaleString('en');
  }
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  );
}

/** Signed content-pack management: inspect before installing, then roll back or reset. */
export function ContentPacksSection() {
  const { t, i18n } = useTranslation('translation', { keyPrefix: 'settings.contentPacks' });
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<Busy>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const packs = useQuery({
    queryKey: CONTENT_PACKS_QUERY_KEY,
    queryFn: listContentPacks,
  });

  const packName = (packId: PackId): string => t(`names.${packId}`);

  /** Reads the selected pack first so nothing changes until the user confirms. */
  async function handlePickPack(): Promise<void> {
    setStatus(null);
    let selected: string | string[] | null;
    try {
      selected = await open({
        multiple: false,
        directory: false,
        filters: [{ name: t('fileFilter'), extensions: ['rafiqpack', 'zip'] }],
      });
    } catch (error) {
      setStatus({ tone: 'error', text: packErrorMessage(i18n.t, error) });
      return;
    }
    if (!selected || Array.isArray(selected)) return;
    setBusy('inspect');
    try {
      const inspection = await inspectContentPack(selected);
      setDialog({ kind: 'install', candidate: { path: selected, inspection } });
    } catch (error) {
      setStatus({ tone: 'error', text: packErrorMessage(i18n.t, error) });
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirm(): Promise<void> {
    if (busy) return;
    if (!dialog) return;
    setStatus(null);
    if (dialog.kind === 'install') {
      const { path } = dialog.candidate;
      setBusy('install');
      try {
        const result = await installContentPack(path);
        await invalidateAfterPackChange(queryClient, result.pack_id);
        setDialog(null);
        setStatus({ tone: 'success', text: t('installed') });
      } catch (error) {
        setDialog(null);
        setStatus({ tone: 'error', text: packErrorMessage(i18n.t, error) });
      } finally {
        setBusy(null);
      }
      return;
    }
    const packId = dialog.status.pack_id;
    const action = dialog.kind;
    setBusy(action);
    try {
      const result =
        action === 'rollback' ? await rollbackContentPack(packId) : await resetContentPack(packId);
      await invalidateAfterPackChange(queryClient, result.pack_id);
      setDialog(null);
      setStatus({
        tone: 'success',
        text: action === 'rollback' ? t('rolledBack') : t('resetDone'),
      });
    } catch (error) {
      setDialog(null);
      setStatus({ tone: 'error', text: packErrorMessage(i18n.t, error) });
    } finally {
      setBusy(null);
    }
  }

  function renderDialogContent(): {
    title: string;
    body: ReactNode;
    confirm: string;
    pending: string;
  } {
    if (!dialog) return { title: '', body: null, confirm: '', pending: '' };
    if (dialog.kind === 'install') {
      const { inspection } = dialog.candidate;
      const name = packName(inspection.pack_id);
      return {
        title: t('confirmInstallTitle'),
        body: (
          <div className="space-y-3">
            <p>{t('confirmInstallBody', { pack: name, version: inspection.version })}</p>
            <dl className="rounded-card bg-surface-100 p-3 text-sm">
              <SummaryRow label={t('summaryPack')}>{name}</SummaryRow>
              <SummaryRow label={t('summaryVersion')}>{inspection.version}</SummaryRow>
              <SummaryRow label={t('summaryCreated')}>
                {formatPackDate(inspection.created_at, i18n.language)}
              </SummaryRow>
              <SummaryRow label={t('summarySize')}>
                {t('sizeBytes', { size: formatPackBytes(inspection.payload_bytes, i18n.language) })}
              </SummaryRow>
              <SummaryRow label={t('summaryLicense')}>{inspection.license}</SummaryRow>
              <SummaryRow label={t('summaryRequires')}>
                {t('summaryMinApp', { version: inspection.min_app_version })}
              </SummaryRow>
              <SummaryRow label={t('summaryActive')}>
                {t('summaryCurrent', { version: inspection.current_active_version })}
              </SummaryRow>
            </dl>
            <p className={inspection.is_upgrade ? 'text-accent-emerald' : 'text-muted-foreground'}>
              {inspection.is_upgrade ? t('summaryUpgrade') : t('summaryNotUpgrade')}
            </p>
          </div>
        ),
        confirm: t('install'),
        pending: t('installing'),
      };
    }
    if (dialog.kind === 'rollback') {
      return {
        title: t('confirmRollbackTitle'),
        body: (
          <p>
            {t('confirmRollbackBody', {
              pack: packName(dialog.status.pack_id),
              version: dialog.status.previous_version ?? t('unknownVersion'),
            })}
          </p>
        ),
        confirm: t('rollbackAction'),
        pending: t('rollingBack'),
      };
    }
    return {
      title: t('confirmResetTitle'),
      body: (
        <p>
          {t('confirmResetBody', {
            pack: packName(dialog.status.pack_id),
            version: dialog.status.bundled_version,
          })}
        </p>
      ),
      confirm: t('resetAction'),
      pending: t('resetting'),
    };
  }

  const content = renderDialogContent();

  return (
    <section aria-labelledby="content-packs-title" className="space-y-3">
      <div>
        <h2 id="content-packs-title" className="text-base font-semibold text-foreground">
          {t('title')}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('hint')}</p>
      </div>

      {packs.isPending ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : null}
      {packs.isError ? <p className={`text-sm ${statusClass('error')}`}>{t('loadError')}</p> : null}

      {packs.data?.map((pack) => {
        const name = packName(pack.pack_id);
        return (
          <div key={pack.pack_id} className="rounded-card bg-surface-100 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-foreground">{name}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('active', {
                    version: pack.active_version,
                    source: t(`sources.${pack.active_source}`),
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('bundled', { version: pack.bundled_version })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {pack.previous_version
                    ? t('previous', { version: pack.previous_version })
                    : t('noPrevious')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-disabled={busy !== null}
                  onClick={() => {
                    if (busy) return;
                    void handlePickPack();
                  }}
                >
                  {busy === 'inspect' ? t('importing') : t('import')}{' '}
                  <span className="sr-only">{name}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-disabled={busy !== null || !pack.can_rollback}
                  onClick={() => {
                    if (busy || !pack.can_rollback) return;
                    setDialog({ kind: 'rollback', status: pack });
                  }}
                >
                  {t('rollback')} <span className="sr-only">{name}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-disabled={busy !== null || !pack.can_reset}
                  onClick={() => {
                    if (busy || !pack.can_reset) return;
                    setDialog({ kind: 'reset', status: pack });
                  }}
                >
                  {t('reset')} <span className="sr-only">{name}</span>
                </Button>
              </div>
            </div>
            {pack.recovery_notice ? (
              <p
                className="mt-3 rounded-card bg-surface-200 p-2 text-xs text-muted-foreground"
                role="status"
              >
                {t('recoveryNotice', {
                  pack: packName(pack.recovery_notice.pack_id),
                  failedSource: t(`sources.${pack.recovery_notice.failed_source}`),
                  version: pack.recovery_notice.failed_version ?? t('unknownVersion'),
                  fallbackVersion: pack.recovery_notice.fallback_version,
                  fallbackSource: t(`sources.${pack.recovery_notice.fallback_source}`),
                })}
              </p>
            ) : null}
          </div>
        );
      })}

      {status ? (
        <p className={`text-sm ${statusClass(status.tone)}`} role="status" aria-live="polite">
          {status.text}
        </p>
      ) : null}

      <ConfirmDialog
        open={dialog !== null}
        title={content.title}
        confirmLabel={content.confirm}
        pendingLabel={content.pending}
        pending={busy !== null && dialog !== null}
        cancelLabel={i18n.t('common.cancel')}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setDialog(null)}
      >
        {content.body}
      </ConfirmDialog>
    </section>
  );
}
