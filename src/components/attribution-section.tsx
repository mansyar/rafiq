import { useTranslation } from 'react-i18next';
import attribution from '../../ATTRIBUTION.md?raw';

/**
 * Ships the canonical attribution document inside the app so every bundled
 * Quran, audio, font, and dataset credit is reachable offline.
 */
export function AttributionSection() {
  const { t } = useTranslation();

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-heading text-lg font-semibold">{t('settings.licensing')}</h2>
        <p className="text-sm text-muted-foreground">{t('settings.licensingHint')}</p>
      </div>
      <details className="rounded-md border border-border">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
          {t('settings.licensing')}
        </summary>
        <pre
          data-testid="attribution-text"
          className="max-h-96 overflow-auto whitespace-pre-wrap break-words border-t border-border p-3 text-xs leading-relaxed text-muted-foreground"
        >
          {attribution}
        </pre>
      </details>
    </section>
  );
}
