import { useQuery } from '@tanstack/react-query';
import { getVersion } from '@tauri-apps/api/app';
import { BookOpenText, CalendarDays, NotebookPen, Settings, Sun } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import rafiqMark from '@/assets/brand/rafiq-mark.svg';
import { CommandPalette } from '@/components/command/command-palette';
import { ShortcutSheet } from '@/components/command/shortcut-sheet';
import { useGlobalShortcuts } from '@/components/command/use-global-shortcuts';
import { todayHijri } from '@/lib/hijri';
import { resolvedLocationQueryOptions } from '@/lib/prayer';
import { setWindowTitle } from '@/lib/tauri';

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Renders Western digits as Arabic-Indic digits for the Hijri chip's Arabic line. */
function toArabicIndicDigits(value: number): string {
  return String(value).replace(/\d/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)] ?? digit);
}

const NAV_ITEMS = [
  { to: '/', icon: Sun, key: 'today', end: true },
  { to: '/quran', icon: BookOpenText, key: 'quran', end: false },
  { to: '/log', icon: NotebookPen, key: 'log', end: false },
  { to: '/calendar', icon: CalendarDays, key: 'calendar', end: false },
  { to: '/settings', icon: Settings, key: 'settings', end: false },
] as const;

export function Layout() {
  const { t } = useTranslation();
  const [version, setVersion] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const openShortcuts = useCallback(() => setSheetOpen(true), []);

  useGlobalShortcuts({
    onOpenPalette: openPalette,
    onOpenShortcuts: openShortcuts,
  });

  // Sidebar Hijri chip: same shared queries the Calendar page uses, so the
  // values always match the app's existing Hijri conversion (no new IPC).
  const hijriQuery = useQuery({
    queryKey: ['hijri-today'],
    queryFn: todayHijri,
    staleTime: 1000 * 60 * 5,
  });
  const locationQuery = useQuery(resolvedLocationQueryOptions());
  const hijri = hijriQuery.data ?? null;
  const city = locationQuery.data?.city?.name ?? null;
  const hijriArabic = hijri
    ? `${toArabicIndicDigits(hijri.day)} ${t(`calendar.monthsArabic.${hijri.month}`)} ${toArabicIndicDigits(hijri.year)}هـ`
    : null;
  const hijriLatin = hijri
    ? `${t(`calendar.months.${hijri.month}`)} ${hijri.year}${city ? ` · ${city}` : ''}`
    : null;

  useEffect(() => {
    const title = t('appTitle');
    document.title = title;
    void setWindowTitle(title);
  }, [t]);

  useEffect(() => {
    let active = true;
    getVersion()
      .then((resolved) => {
        if (active) {
          setVersion(resolved);
        }
      })
      .catch(() => {
        // Leave the version null so the footer never shows a stale or invented version.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      <aside
        aria-label="Primary"
        className="flex h-full w-52 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <img src={rafiqMark} alt="" aria-hidden="true" className="size-6 shrink-0" />
          <div>
            <p className="font-heading text-lg font-semibold leading-tight">{t('brand')}</p>
            <p className="text-xs text-sidebar-foreground/80">{t('tagline')}</p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="mt-2 px-3">
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ to, icon: Icon, key, end }) => (
              <li key={key}>
                <NavLink
                  to={to}
                  end={end}
                  className="flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground hover:bg-sidebar-accent/60 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Icon aria-hidden="true" className="size-4" />
                  <span>{t(`nav.${key}`)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-auto border-t border-sidebar-border px-3 pb-4 pt-3">
          {hijri !== null && hijriArabic !== null && hijriLatin !== null ? (
            <div
              data-testid="hijri-chip"
              className="rounded-md border border-sidebar-border bg-sidebar-accent/40 px-3 py-2"
            >
              <p className="sr-only">{t('sidebar.hijriLabel')}</p>
              <p
                lang="ar"
                dir="rtl"
                className="text-right font-arabic text-base leading-snug text-sidebar-accent-foreground"
              >
                {hijriArabic}
              </p>
              <p className="mt-0.5 text-[11px] text-sidebar-foreground/80">{hijriLatin}</p>
            </div>
          ) : null}
          <p className="mt-2.5 px-1 text-[11px] text-sidebar-foreground/70">
            <kbd className="rounded border border-sidebar-border border-b-2 bg-sidebar-accent px-1 py-px font-sans text-[10px] font-medium text-sidebar-accent-foreground">
              Ctrl
            </kbd>{' '}
            <kbd className="rounded border border-sidebar-border border-b-2 bg-sidebar-accent px-1 py-px font-sans text-[10px] font-medium text-sidebar-accent-foreground">
              K
            </kbd>{' '}
            {t('sidebar.paletteHint')}
          </p>
          <p data-testid="app-version" className="px-1 pt-2 text-xs text-sidebar-foreground/80">
            {version === null ? 'Rafiq' : `Rafiq v${version}`}
          </p>
        </div>
      </aside>

      <main data-scroll-region className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-8">
        <div className="mx-auto w-full max-w-content">
          <Outlet />
        </div>
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenShortcuts={openShortcuts}
      />
      <ShortcutSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  );
}
