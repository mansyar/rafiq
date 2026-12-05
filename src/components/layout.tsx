import { getVersion } from '@tauri-apps/api/app';
import { BookOpenText, CalendarDays, NotebookPen, Settings, Sun } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import rafiqMark from '@/assets/brand/rafiq-mark.svg';
import { CommandPalette } from '@/components/command/command-palette';
import { ShortcutSheet } from '@/components/command/shortcut-sheet';
import { useGlobalShortcuts } from '@/components/command/use-global-shortcuts';
import { setWindowTitle } from '@/lib/tauri';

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
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        aria-label="Primary"
        className="flex w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <img src={rafiqMark} alt="" aria-hidden="true" className="size-6 shrink-0" />
          <div>
            <p className="font-heading text-lg font-semibold leading-tight">{t('brand')}</p>
            <p className="text-xs text-sidebar-foreground/80">{t('tagline')}</p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="mt-2 flex-1 px-3">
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

        <p data-testid="app-version" className="px-5 py-4 text-xs text-sidebar-foreground/80">
          {version === null ? 'Rafiq' : `Rafiq v${version}`}
        </p>
      </aside>

      <main className="flex-1 overflow-y-auto p-8">
        <Outlet />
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
