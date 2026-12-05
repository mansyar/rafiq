import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LOCALE, resolveLocale } from '@/lib/locale';
import en from './locales/en.json';
import id from './locales/id.json';

const resources = {
  en: { translation: en },
  id: { translation: id },
} as const;

/** Keeps the document language aligned with the active locale (FR-6). */
function syncDocumentLanguage(locale: string): void {
  // Unit tests run in a node environment with no DOM; the browser always has one.
  if (typeof document === 'undefined') return;
  document.documentElement.lang = resolveLocale(locale);
}

/** Initialises i18next with bundled en/id catalogs and a persisted locale (default `en`). */
export async function initI18n(persistedLocale?: unknown): Promise<typeof i18n> {
  const locale = resolveLocale(persistedLocale);
  await i18n.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    interpolation: { escapeValue: false },
  });
  syncDocumentLanguage(i18n.language ?? locale);
  i18n.off('languageChanged', syncDocumentLanguage);
  i18n.on('languageChanged', syncDocumentLanguage);
  return i18n;
}

export { i18n };
