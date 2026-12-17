import { existsSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

export type MockPackId = 'quran' | 'cities' | 'daily_hijri';

export type MockPackState = {
  active_version: string;
  active_source: 'bundled' | 'installed';
  previous_version: string | null;
  recovery_notice: Record<string, unknown> | null;
};

export const DEFAULT_MOCK_PACKS: Record<MockPackId, MockPackState> = {
  quran: {
    active_version: '1.1.0',
    active_source: 'bundled',
    previous_version: null,
    recovery_notice: null,
  },
  cities: {
    active_version: '2.1.0',
    active_source: 'bundled',
    previous_version: null,
    recovery_notice: null,
  },
  daily_hijri: {
    active_version: '1.0.0',
    active_source: 'bundled',
    previous_version: null,
    recovery_notice: null,
  },
};

/** Seeds pack state in the running mock without a reload. Test-only. */
export async function seedContentPacks(
  page: Page,
  overrides: Partial<Record<MockPackId, Partial<MockPackState>>>,
): Promise<void> {
  await page.evaluate((patch) => {
    const w = window as unknown as {
      __RAFIQ_MOCK_PACKS__?: Record<string, Record<string, unknown>>;
    };
    const packs = w.__RAFIQ_MOCK_PACKS__ ?? {};
    for (const [id, value] of Object.entries(patch)) {
      packs[id] = { ...(packs[id] ?? {}), ...(value ?? {}) };
    }
    w.__RAFIQ_MOCK_PACKS__ = packs;
    // Mirror the mock's own persistence so a reload keeps the seeded state.
    try {
      const key = 'rafiq:e2e:mock';
      const raw = localStorage.getItem(key);
      const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      saved.contentPacks = packs;
      localStorage.setItem(key, JSON.stringify(saved));
    } catch {}
  }, overrides);
}

/**
 * Installs a full in-browser mock for `window.__TAURI__.core.invoke` so
 * `pnpm e2e` (Vite at 1420) can run the critical-path specs without a real
 * Rust backend or tauri-driver.
 *
 * Persistence: settings / location / prayer log are backed by
 * `localStorage` (key `rafiq:e2e:mock`) so a `page.reload()` or
 * `page.goto` keeps onboarding_complete and Jakarta across navigations —
 * matching Rust's SQLite persistence.
 *
 * Also stubs `window.__TAURI_INTERNALS__.transformCallback` and generic
 * `plugin:*` invokes so `@tauri-apps/api/event.listen` does not throw.
 */
export async function installMockTauri(page: Page): Promise<void> {
  let quranData: unknown = null;
  let citiesData: unknown = null;
  let ayahsData: unknown = null;
  let hadithsData: unknown = null;
  try {
    if (existsSync('src-tauri/assets/quran/quran.json')) {
      quranData = JSON.parse(readFileSync('src-tauri/assets/quran/quran.json', 'utf8'));
    } else if (existsSync('src-tauri/assets/quran.json')) {
      quranData = JSON.parse(readFileSync('src-tauri/assets/quran.json', 'utf8'));
    }
  } catch {}
  try {
    if (existsSync('src-tauri/assets/cities.json')) {
      citiesData = JSON.parse(readFileSync('src-tauri/assets/cities.json', 'utf8'));
    }
  } catch {}
  try {
    if (existsSync('src-tauri/assets/daily/ayahs.json')) {
      ayahsData = JSON.parse(readFileSync('src-tauri/assets/daily/ayahs.json', 'utf8'));
    }
  } catch {}
  try {
    if (existsSync('src-tauri/assets/daily/hadiths.json')) {
      hadithsData = JSON.parse(readFileSync('src-tauri/assets/daily/hadiths.json', 'utf8'));
    }
  } catch {}

  const quranPayload = JSON.stringify(quranData);
  const citiesPayload = JSON.stringify(citiesData);
  const ayahsPayload = JSON.stringify(ayahsData);
  const hadithsPayload = JSON.stringify(hadithsData);
  const packsPayload = JSON.stringify(DEFAULT_MOCK_PACKS);

  await page.addInitScript(
    ({ quranJson, citiesJson, ayahsJson, hadithsJson, packsJson }) => {
      // @ts-expect-error
      if (window.__TAURI__?.core?.invoke) return;

      const STORAGE_KEY = 'rafiq:e2e:mock';
      type Persisted = {
        settings: Record<string, string>;
        location: {
          city_id: string | null;
          latitude: number | null;
          longitude: number | null;
        } | null;
        prayerLog: Array<{ log_date: string; prayer: string; status: string; logged_at: string }>;
        prayerPreferences: MockPrayerPreferences;
        quranTranslation: string;
        quranBookmarks: Array<{
          surah_id: number;
          ayah_number: number;
          note: string | null;
          created_at: string;
          updated_at: string;
        }>;
        quranSurahNotes: Array<{ surah_id: number; note: string; updated_at: string }>;
        quranProgress: Array<{ surah_id: number; last_ayah: number; updated_at: string }>;
        contentPacks: Record<MockPackId, MockPackState>;
      };

      type MockPrayerPreferences = {
        version: number;
        prayers: Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>;
        volume: number;
        timezone: { mode: 'location' } | { mode: 'fixed'; zone: string };
        high_latitude_rule: 'middle_of_the_night' | 'seventh_of_the_night' | 'twilight_angle';
      };

      const DEFAULT_PRAYER_PREFERENCES: MockPrayerPreferences = {
        version: 1,
        prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
        volume: 100,
        timezone: { mode: 'location' },
        high_latitude_rule: 'middle_of_the_night',
      };

      const PRAYER_TOGGLE_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

      /** Mirrors the Rust patch contract: exactly the five prayer booleans. */
      function isPrayerTogglesPatch(value: unknown): value is MockPrayerPreferences['prayers'] {
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          return false;
        }
        const record = value as Record<string, unknown>;
        return (
          Object.keys(record).length === PRAYER_TOGGLE_KEYS.length &&
          PRAYER_TOGGLE_KEYS.every((key) => typeof record[key] === 'boolean')
        );
      }

      const seededPrayerLog: Persisted['prayerLog'] = [
        ...['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((prayer) => ({
          log_date: '2026-07-01',
          prayer,
          status: 'on_time',
          logged_at: '2026-07-01T12:00:00Z',
        })),
        {
          log_date: '2026-07-02',
          prayer: 'fajr',
          status: 'qada',
          logged_at: '2026-07-02T12:00:00Z',
        },
        ...['dhuhr', 'asr', 'maghrib', 'isha'].map((prayer) => ({
          log_date: '2026-07-02',
          prayer,
          status: 'on_time',
          logged_at: '2026-07-02T12:00:00Z',
        })),
        {
          log_date: '2026-07-03',
          prayer: 'fajr',
          status: 'on_time',
          logged_at: '2026-07-03T12:00:00Z',
        },
      ];

      function loadPersisted(): Persisted {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<Persisted>;
            return {
              settings: parsed.settings ?? {},
              location: parsed.location ?? null,
              prayerLog: parsed.prayerLog ?? seededPrayerLog,
              prayerPreferences: parsed.prayerPreferences ?? DEFAULT_PRAYER_PREFERENCES,
              quranTranslation: parsed.quranTranslation || 'sahih',
              quranBookmarks: parsed.quranBookmarks ?? [],
              quranSurahNotes: parsed.quranSurahNotes ?? [],
              quranProgress: parsed.quranProgress ?? [],
              contentPacks:
                parsed.contentPacks ?? (JSON.parse(packsJson) as Persisted['contentPacks']),
            };
          }
        } catch {}
        return {
          settings: {},
          location: null,
          prayerLog: seededPrayerLog,
          prayerPreferences: DEFAULT_PRAYER_PREFERENCES,
          quranTranslation: 'sahih',
          quranBookmarks: [],
          quranSurahNotes: [],
          quranProgress: [],
          contentPacks: JSON.parse(packsJson) as Persisted['contentPacks'],
        };
      }
      function savePersisted(p: Persisted) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
        } catch {}
      }
      const persisted = loadPersisted();
      const settings = new Map<string, string>(Object.entries(persisted.settings));
      let location = persisted.location as Persisted['location'];
      const prayerLog: Persisted['prayerLog'] = persisted.prayerLog;
      let prayerPreferences: MockPrayerPreferences = persisted.prayerPreferences;
      let quranTranslation: string = persisted.quranTranslation || 'sahih';
      const quranBookmarks: Persisted['quranBookmarks'] = persisted.quranBookmarks;
      const quranSurahNotes: Persisted['quranSurahNotes'] = persisted.quranSurahNotes;
      const quranProgress: Persisted['quranProgress'] = persisted.quranProgress;
      const w = window as unknown as {
        __RAFIQ_MOCK_PACKS__?: Record<MockPackId, MockPackState>;
      };
      w.__RAFIQ_MOCK_PACKS__ ??= persisted.contentPacks;
      const recitationIndex: Map<
        number,
        { global_ayah: number; file_path: string; size_bytes: number }
      > = new Map();
      /** Last position reported by the player (in-memory, per session). */
      let lastPlayed: { surahId: number; ayah: number } | null = null;
      /** Registered Tauri event listeners: listenerId → {event, handlerKey}. */
      const eventListeners = new Map<number, { event: string; handlerKey: string }>();
      let nextListenerId = 1;

      function persist() {
        savePersisted({
          settings: Object.fromEntries(settings.entries()),
          location,
          prayerLog,
          prayerPreferences,
          quranTranslation,
          quranBookmarks,
          quranSurahNotes,
          quranProgress,
          contentPacks: w.__RAFIQ_MOCK_PACKS__ ?? persisted.contentPacks,
        });
      }

      // ── backup & restore (FR-1..FR-9) ────────────────────────────────────
      // A backup is the same seven-table envelope the Rust core writes, built
      // from the live mock rows. Exported files and snapshots persist in
      // localStorage so a restore survives the `onReload()` navigation.
      const BACKUP_STORAGE_KEY = 'rafiq:e2e:mock-backups';
      const DEFAULT_BACKUP_PATH = '/tmp/mock/backup/rafiq-backup-20261204-1200.json';
      const DEFAULT_SNAPSHOT_DIR = '/tmp/mock/snapshots';
      const SCHEMA_VERSION = 4;

      type MockBackupData = {
        meta: Array<{ id: number; schema_version: number }>;
        settings: Array<{ key: string; value: string }>;
        prayer_log: Array<{
          id: number;
          log_date: string;
          prayer: string;
          logged_at: string;
          status: string;
        }>;
        recitation: Array<{
          global_ayah: number;
          file_path: string;
          size_bytes: number;
          fetched_at: string;
        }>;
        quran_bookmarks: Array<{
          surah_id: number;
          ayah_number: number;
          note: string | null;
          created_at: string;
          updated_at: string;
        }>;
        quran_surah_notes: Array<{ surah_id: number; note: string; updated_at: string }>;
        quran_progress: Array<{ surah_id: number; last_ayah: number; updated_at: string }>;
      };
      type MockBackupCounts = Record<keyof MockBackupData, number>;
      type MockBackupEnvelope = {
        format: 'rafiq.backup';
        format_version: number;
        app_version: string;
        schema_version: number;
        exported_at: string;
        counts: MockBackupCounts;
        payload_sha256: string;
        data: MockBackupData;
      };
      type MockSnapshot = {
        path: string;
        timestamp: string;
        reason: string;
        data: MockBackupData | null;
      };
      type MockBackupStore = {
        files: Record<string, MockBackupEnvelope>;
        snapshots: MockSnapshot[];
        seeded: boolean;
      };

      const FIXTURE_SNAPSHOTS: MockSnapshot[] = [
        {
          path: `${DEFAULT_SNAPSHOT_DIR}/rafiq-20261203T090000Z-pre-migration-v3-to-v4.db`,
          timestamp: '20261203T090000Z',
          reason: 'pre-migration-v3-to-v4',
          data: null,
        },
        {
          path: `${DEFAULT_SNAPSHOT_DIR}/rafiq-20261204T080000Z-pre-restore.db`,
          timestamp: '20261204T080000Z',
          reason: 'pre-restore',
          data: null,
        },
      ];

      function loadBackupStore(): MockBackupStore {
        try {
          const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<MockBackupStore>;
            return {
              files: parsed.files ?? {},
              snapshots: parsed.snapshots ?? [],
              seeded: true,
            };
          }
        } catch {}
        return { files: {}, snapshots: [...FIXTURE_SNAPSHOTS], seeded: true };
      }
      const backupStore = loadBackupStore();
      function saveBackupStore() {
        try {
          localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(backupStore));
        } catch {}
      }

      function snapshotTimestamp(date = new Date()): string {
        return date
          .toISOString()
          .replace(/[-:]/g, '')
          .replace(/\.\d{3}Z$/, 'Z');
      }

      function currentBackupData(): MockBackupData {
        return {
          meta: [{ id: 1, schema_version: SCHEMA_VERSION }],
          settings: [...settings.entries()].map(([key, value]) => ({ key, value })),
          prayer_log: prayerLog.map((row, index) => ({
            id: index + 1,
            log_date: row.log_date,
            prayer: row.prayer,
            logged_at: row.logged_at,
            status: row.status,
          })),
          recitation: [...recitationIndex.values()].map((row) => ({
            global_ayah: row.global_ayah,
            file_path: row.file_path,
            size_bytes: row.size_bytes,
            fetched_at: '2026-12-04T00:00:00Z',
          })),
          quran_bookmarks: quranBookmarks.map((row) => ({ ...row })),
          quran_surah_notes: quranSurahNotes.map((row) => ({ ...row })),
          quran_progress: quranProgress.map((row) => ({ ...row })),
        };
      }

      function countsOf(data: MockBackupData): MockBackupCounts {
        return {
          meta: data.meta.length,
          settings: data.settings.length,
          prayer_log: data.prayer_log.length,
          recitation: data.recitation.length,
          quran_bookmarks: data.quran_bookmarks.length,
          quran_surah_notes: data.quran_surah_notes.length,
          quran_progress: data.quran_progress.length,
        };
      }

      function exportTo(path: string) {
        const data = currentBackupData();
        const envelope: MockBackupEnvelope = {
          format: 'rafiq.backup',
          format_version: 1,
          app_version: '1.5.0',
          schema_version: SCHEMA_VERSION,
          exported_at: new Date().toISOString(),
          counts: countsOf(data),
          payload_sha256: 'mock-sha256',
          data,
        };
        backupStore.files[path] = envelope;
        saveBackupStore();
        return envelope;
      }

      /** Mirrors the Rust error contract: a `{ code, message }` rejection. */
      function backupError(code: string, detail: string): never {
        throw { code, message: `${code}: ${detail}` };
      }

      // ── content packs (FR-10, FR-11) ──────────────────────────────────────
      // The mock cannot verify real signatures; path hints drive the error
      // branches and a fixed path shape supplies a version. State lives in
      // `window.__RAFIQ_MOCK_PACKS__` so a spec can seed rollback/recovery.
      function packError(code: string, detail: string): never {
        throw { code, message: `${code}: ${detail}` };
      }
      function compareVersions(a: string, b: string): number {
        const left = a.split('.').map(Number);
        const right = b.split('.').map(Number);
        for (let i = 0; i < 3; i += 1) {
          const diff = (left[i] ?? 0) - (right[i] ?? 0);
          if (diff !== 0) return diff;
        }
        return 0;
      }
      /** Bundled versions mirror the signed fixtures (daily-hijri is 1.0.0). */
      const PACK_BUNDLED_VERSIONS: Record<MockPackId, string> = {
        quran: '1.1.0',
        cities: '2.1.0',
        daily_hijri: '1.0.0',
      };
      const PACK_LICENSES: Record<MockPackId, string> = {
        quran: 'CC BY-SA 3.0',
        cities: 'ODbL 1.0',
        daily_hijri: 'CC BY-SA 3.0',
      };
      function packIdFromPath(path: string): MockPackId {
        if (/cities/i.test(path)) return 'cities';
        if (/daily|hijri/i.test(path)) return 'daily_hijri';
        return 'quran';
      }
      function versionFromPath(path: string): string {
        return path.match(/(\d+\.\d+\.\d+)/)?.[1] ?? '1.2.0';
      }
      function packStatus(id: MockPackId) {
        const state = w.__RAFIQ_MOCK_PACKS__![id];
        return {
          pack_id: id,
          active_version: state.active_version,
          active_source: state.active_source,
          bundled_version: PACK_BUNDLED_VERSIONS[id],
          previous_version: state.previous_version,
          can_rollback: state.previous_version !== null,
          can_reset: state.active_source === 'installed',
          recovery_notice: state.recovery_notice,
          active_created_at: '2026-01-01T00:00:00Z',
          active_license: PACK_LICENSES[id],
        };
      }
      function packInspection(path: string) {
        const p = String(path);
        if (/archive|corrupt|invalid/i.test(p))
          packError('E_ARCHIVE', 'not a valid Rafiq content pack');
        if (/incomplete|validation/i.test(p)) {
          packError('E_VALIDATION', 'the pack manifest is incomplete or not supported');
        }
        if (/unsigned|signature/i.test(p))
          packError('E_SIGNATURE', 'the signature could not be verified');
        if (/digest|checksum/i.test(p)) packError('E_DIGEST', 'the checksum does not match');
        if (/io-error/i.test(p)) packError('E_IO', 'the pack file could not be read');
        if (/busy/i.test(p)) packError('E_BUSY', 'another pack operation is still running');
        const id = packIdFromPath(p);
        const state = w.__RAFIQ_MOCK_PACKS__![id];
        const version = versionFromPath(p);
        if (compareVersions(version, state.active_version) < 0) {
          packError('E_DOWNGRADE', 'the pack is older than the active version');
        }
        return {
          pack_id: id,
          version,
          created_at: '2026-02-01T00:00:00Z',
          payload_bytes: 4096,
          payload_sha256: 'mock-sha256',
          license: PACK_LICENSES[id],
          min_app_version: '1.5.0',
          current_active_version: state.active_version,
          is_upgrade: compareVersions(version, state.active_version) > 0,
        };
      }

      function readBackupFile(path: string): MockBackupEnvelope {
        // A path containing `corrupt` stands in for a file whose payload no
        // longer matches its checksum (AC-3).
        if (path.includes('corrupt')) {
          backupError('E_CHECKSUM', 'the payload does not match its checksum');
        }
        const file = backupStore.files[path];
        if (!file) backupError('E_PARSE', 'not a Rafiq backup');
        return file;
      }

      function applyBackupData(data: MockBackupData) {
        settings.clear();
        for (const row of data.settings) settings.set(row.key, row.value);
        prayerLog.splice(
          0,
          prayerLog.length,
          ...data.prayer_log.map((row) => ({
            log_date: row.log_date,
            prayer: row.prayer,
            status: row.status,
            logged_at: row.logged_at,
          })),
        );
        quranBookmarks.splice(
          0,
          quranBookmarks.length,
          ...data.quran_bookmarks.map((row) => ({ ...row })),
        );
        quranSurahNotes.splice(
          0,
          quranSurahNotes.length,
          ...data.quran_surah_notes.map((row) => ({ ...row })),
        );
        quranProgress.splice(
          0,
          quranProgress.length,
          ...data.quran_progress.map((row) => ({ ...row })),
        );
        recitationIndex.clear();
        for (const row of data.recitation) {
          recitationIndex.set(row.global_ayah, {
            global_ayah: row.global_ayah,
            file_path: row.file_path,
            size_bytes: row.size_bytes,
          });
        }
        persist();
      }

      function restoreFrom(data: MockBackupData, sourceSchemaVersion: number, reason: string) {
        const timestamp = snapshotTimestamp();
        const snapshot: MockSnapshot = {
          path: `${DEFAULT_SNAPSHOT_DIR}/rafiq-${timestamp}-${reason}.db`,
          timestamp,
          reason,
          data: currentBackupData(),
        };
        applyBackupData(data);
        backupStore.snapshots.push(snapshot);
        // Retention mirrors the core: keep the five newest snapshots.
        backupStore.snapshots.sort((left, right) => right.path.localeCompare(left.path));
        backupStore.snapshots.splice(5);
        saveBackupStore();
        emitTauriEvent('backup:restored', {});
        return {
          source_schema_version: sourceSchemaVersion,
          counts: countsOf(data),
          pre_restore_snapshot: snapshot.path,
        };
      }

      const QURAN_DATA = quranJson ? JSON.parse(quranJson as string) : null;
      const CITIES_DATA: Array<{
        id: string;
        name: string;
        country: string;
        country_code: string;
        latitude: number;
        longitude: number;
        timezone: string;
      }> = citiesJson ? JSON.parse(citiesJson as string) : [];
      const DAILY_AYAHS: Array<{ surah_id: number; ayah_number: number; id?: string }> = ayahsJson
        ? JSON.parse(ayahsJson as string)
        : [];
      const DAILY_HADITHS: Array<unknown> = hadithsJson ? JSON.parse(hadithsJson) : [];

      // ── Hijri events fixture (mirrors src-tauri/assets/hijri-events/) ─────
      const HIJRI_EVENTS: Array<{
        id: string;
        hijri_month: number;
        hijri_day: number;
        estimated: boolean;
      }> = [
        { id: 'islamic_new_year', hijri_month: 1, hijri_day: 1, estimated: false },
        { id: 'ashura', hijri_month: 1, hijri_day: 10, estimated: false },
        { id: 'mawlid_an_nabi', hijri_month: 3, hijri_day: 12, estimated: false },
        { id: 'ramadan_begins', hijri_month: 9, hijri_day: 1, estimated: false },
        { id: 'laylat_al_qadr', hijri_month: 9, hijri_day: 27, estimated: true },
        { id: 'eid_al_fitr', hijri_month: 10, hijri_day: 1, estimated: false },
        { id: 'arafah', hijri_month: 12, hijri_day: 9, estimated: false },
        { id: 'eid_al_adha', hijri_month: 12, hijri_day: 10, estimated: false },
      ];
      /** Thematic ayah refs per event (real refs from hijri-events/content.json). */
      const EVENT_CONTENT: Record<string, { surah_id: number; ayah_number: number }> = {
        islamic_new_year: { surah_id: 9, ayah_number: 36 },
        ashura: { surah_id: 2, ayah_number: 183 },
        mawlid_an_nabi: { surah_id: 21, ayah_number: 107 },
        ramadan_begins: { surah_id: 2, ayah_number: 185 },
        laylat_al_qadr: { surah_id: 97, ayah_number: 1 },
        eid_al_fitr: { surah_id: 14, ayah_number: 7 },
        arafah: { surah_id: 5, ayah_number: 3 },
        eid_al_adha: { surah_id: 37, ayah_number: 107 },
      };
      /**
       * Deterministic clock override (spec FR-5/e2e): when
       * `window.__RAFIQ_MOCK_TODAY__` holds an ISO date (YYYY-MM-DD), every
       * mock "today" derivation uses it instead of the real clock.
       */
      function mockToday(): Date {
        const iso = (globalThis as Record<string, unknown>).__RAFIQ_MOCK_TODAY__;
        if (typeof iso === 'string') {
          const d = new Date(`${iso}T12:00:00Z`);
          if (!Number.isNaN(d.getTime())) return d;
        }
        return new Date();
      }
      function eventForHijri(hijriMonth: number, hijriDay: number) {
        return (
          HIJRI_EVENTS.find((e) => e.hijri_month === hijriMonth && e.hijri_day === hijriDay) ?? null
        );
      }

      function findCityById(id: string) {
        const t = String(id).trim();
        if (!t) return null;
        return CITIES_DATA.find((c) => c.id === t) ?? null;
      }
      function searchCities(query: string, limit: number | null) {
        const q = String(query ?? '')
          .trim()
          .toLowerCase();
        if (!q) return [];
        const capped = Math.min(Math.max(limit ?? 10, 1), 20);
        const scored: Array<{ score: number; city: (typeof CITIES_DATA)[number] }> = [];
        for (const c of CITIES_DATA) {
          const name = c.name.toLowerCase();
          const country = c.country.toLowerCase();
          let score: number | null = null;
          if (name === q || country === q) score = 0;
          else if (name.startsWith(q) || country.startsWith(q)) score = 1;
          else if (name.includes(q) || country.includes(q)) score = 2;
          else if (c.id.toLowerCase().includes(q)) score = 3;
          if (score !== null) scored.push({ score, city: c });
        }
        scored.sort((a, b) => a.score - b.score || a.city.name.localeCompare(b.city.name));
        return scored.slice(0, capped).map((s) => s.city);
      }
      function isValidIanaZone(zone: string): boolean {
        if (!zone) return false;
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: zone });
          return true;
        } catch {
          return false;
        }
      }
      function resolveLocation() {
        let base: {
          city: unknown;
          latitude: number;
          longitude: number;
          timezone: string;
          timezone_source: string;
        } | null = null;
        if (location?.city_id) {
          const city = findCityById(location.city_id);
          if (city) {
            base = {
              city,
              latitude: city.latitude,
              longitude: city.longitude,
              timezone: city.timezone,
              timezone_source: 'city',
            };
          }
        } else if (location && location.latitude !== null && location.longitude !== null) {
          base = {
            city: null,
            latitude: location.latitude,
            longitude: location.longitude,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
            timezone_source: 'manual_device',
          };
        }
        if (!base) return null;

        // Mirrors `rafiq_core::city::apply_timezone_preference`.
        const locationTimezone = base.timezone;
        const locationTimezoneSource = base.timezone_source;
        let timezone = locationTimezone;
        let timezoneSource = locationTimezoneSource;
        let fallback = false;
        const preference = prayerPreferences.timezone;
        if (preference.mode === 'fixed') {
          const zone = preference.zone.trim();
          if (isValidIanaZone(zone)) {
            timezone = zone;
            timezoneSource = 'override';
          } else {
            fallback = true;
          }
        }
        return {
          ...base,
          timezone,
          timezone_source: timezoneSource,
          location_timezone: locationTimezone,
          location_timezone_source: locationTimezoneSource,
          timezone_fallback: fallback,
        };
      }
      function prayerTimesFor(date: string, _coords: { latitude: number; longitude: number }) {
        const [y, m, d] = date.split('-').map((n) => Number(n));
        const pad = (n: number) => String(n).padStart(2, '0');
        const iso = (h: number, min: number) =>
          `${y}-${pad(m)}-${pad(d)}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00Z`;
        return {
          fajr: iso(4, 50),
          sunrise: iso(6, 10),
          dhuhr: iso(12, 0),
          asr: iso(15, 30),
          maghrib: iso(18, 5),
          isha: iso(19, 20),
        };
      }
      function hijriFromGregorian(year: number, month: number, day: number) {
        if (year === 2026 && month === 6 && day === 16) return { year: 1448, month: 1, day: 1 };
        if (year === 2026 && month === 6 && day === 18) return { year: 1448, month: 1, day: 3 };
        if (year === 2026 && month === 5 && day === 27) return { year: 1447, month: 12, day: 10 };
        const anchorMs = Date.UTC(2026, 5, 16);
        const targetMs = Date.UTC(year, month - 1, day);
        const deltaDays = Math.round((targetMs - anchorMs) / 86_400_000);
        const daysInMockMonth = (m: number) => (m % 2 === 1 ? 30 : 29);
        let hYear = 1448;
        let hMonth = 1;
        let hDay = 1 + deltaDays;
        // Month-length-aware normalization (mirrors the backend engine).
        // A previous naive "> 30" loop swallowed each month's final day,
        // mis-mapping every Hijri month boundary (e.g. 1 Ramadan resolved
        // to 30 Rajab, hiding the observance from forward walks).
        let guard = 0;
        while (hDay > daysInMockMonth(hMonth) && guard < 2400) {
          hDay -= daysInMockMonth(hMonth);
          hMonth += 1;
          if (hMonth > 12) {
            hMonth = 1;
            hYear += 1;
          }
          guard += 1;
        }
        while (hDay < 1 && guard < 4800) {
          hMonth -= 1;
          if (hMonth < 1) {
            hMonth = 12;
            hYear -= 1;
          }
          hDay += daysInMockMonth(hMonth);
          guard += 1;
        }
        return { year: hYear, month: hMonth, day: hDay };
      }
      function hijriToGregorian(year: number, month: number, day: number) {
        if (year === 1448 && month === 1 && day === 1)
          return { year: 2026, month: 6, day: 16, weekday: 1 };
        if (year === 1447 && month === 12 && day === 10)
          return { year: 2026, month: 5, day: 27, weekday: 2 };
        const anchorHijri = { year: 1448, month: 1, day: 1 };
        const anchorGregMs = Date.UTC(2026, 5, 16);
        let delta = 0;
        let y = 1448;
        let m = 1;
        while (y < year || (y === year && m < month)) {
          const dim = m % 2 === 1 ? 30 : 29;
          delta += dim;
          m += 1;
          if (m > 12) {
            m = 1;
            y += 1;
          }
        }
        delta += day - 1;
        if (
          year < anchorHijri.year ||
          (year === anchorHijri.year && month < anchorHijri.month) ||
          (year === anchorHijri.year && month === anchorHijri.month && day < anchorHijri.day)
        ) {
          delta = -Math.abs(delta);
        }
        const ms = anchorGregMs + delta * 86_400_000;
        const d = new Date(ms);
        return {
          year: d.getUTCFullYear(),
          month: d.getUTCMonth() + 1,
          day: d.getUTCDate(),
          weekday: d.getUTCDay(),
        };
      }
      function getMonthGrid(year: number, month: number) {
        const nowD = mockToday();
        const today = hijriFromGregorian(
          nowD.getUTCFullYear(),
          nowD.getUTCMonth() + 1,
          nowD.getUTCDate(),
        );
        const dayCount = month === 12 && year === 1447 ? 30 : month % 2 === 1 ? 30 : 29;
        const firstGreg = hijriToGregorian(year, month, 1);
        const days: Array<{
          hijri_day: number;
          gregorian_year: number;
          gregorian_month: number;
          gregorian_day: number;
          weekday: number;
          is_today: boolean;
          event_id: string | null;
          event_estimated: boolean;
        }> = [];
        // Real calendar-day arithmetic (UTC noon-free midnight): the mock's
        // Hijri engine is day-based from the verified anchor, so each grid
        // cell's civil date is anchor + offset days. The previous naive
        // "+30 carry" corrupted dates in deep months and broke event stamping.
        const firstGregMs = Date.UTC(firstGreg.year, firstGreg.month - 1, firstGreg.day);
        for (let i = 1; i <= dayCount; i++) {
          const isToday = today.year === year && today.month === month && today.day === i;
          const gd = new Date(firstGregMs + (i - 1) * 86_400_000);
          const gYear = gd.getUTCFullYear();
          const gMonth = gd.getUTCMonth() + 1;
          const gDay = gd.getUTCDate();
          const cellH = hijriFromGregorian(gYear, gMonth, gDay);
          const cellEvent = eventForHijri(cellH.month, cellH.day);
          days.push({
            hijri_day: i,
            gregorian_year: gYear,
            gregorian_month: gMonth,
            gregorian_day: gDay,
            weekday: (firstGreg.weekday + (i - 1)) % 7,
            is_today: isToday,
            event_id: cellEvent ? cellEvent.id : null,
            event_estimated: cellEvent ? cellEvent.estimated : false,
          });
        }
        return { hijri_year: year, hijri_month: month, day_count: dayCount, days };
      }
      function listSurahs() {
        if (!QURAN_DATA || !(QURAN_DATA as { surahs?: unknown[] })) return [];
        const s = (QURAN_DATA as { surahs: Array<Record<string, unknown>> }).surahs ?? [];
        return s;
      }
      function getSurah(id: number) {
        const list = listSurahs() as Array<{ id: number }>;
        const found = list.find((c) => c.id === id);
        if (!found) throw new Error(`surah not found: ${id}`);
        return found;
      }
      function nowIso() {
        return new Date().toISOString();
      }
      /** Mirrors the Rust validation: surah 1..114 from the bundled table. */
      function ensureSurah(surahId: number) {
        const surah = (listSurahs() as Array<{ id: number; ayah_count: number }>).find(
          (s) => s.id === surahId,
        );
        if (!surah) throw new Error(`surah must be between 1 and 114 (got ${surahId})`);
        return surah;
      }
      function ensureAyah(surahId: number, ayahNumber: number) {
        const surah = ensureSurah(surahId);
        if (!Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surah.ayah_count) {
          throw new Error(`ayah ${ayahNumber} is out of range for surah ${surahId}`);
        }
        return surah;
      }
      function normalizeNote(note: unknown, limit: number) {
        const trimmed = String(note ?? '').trim();
        const length = [...trimmed].length;
        if (length > limit) {
          throw new Error(`note is ${length} characters; the limit is ${limit}`);
        }
        return trimmed;
      }
      function compareMushaf(
        a: { surah_id: number; ayah_number: number },
        b: { surah_id: number; ayah_number: number },
      ) {
        return a.surah_id - b.surah_id || a.ayah_number - b.ayah_number;
      }
      function searchSurahs(query: string, limit: number | null) {
        const q = String(query ?? '')
          .trim()
          .toLowerCase();
        if (!q) return [];
        const capped = Math.min(Math.max(limit ?? 10, 1), 20);
        const all = listSurahs() as Array<{
          id: number;
          name_transliteration: string;
          name_en: string;
          name_id: string;
          name_ar: string;
        }>;
        const scored: Array<{ score: number; s: (typeof all)[number] }> = [];
        for (const s of all) {
          const translit = s.name_transliteration.toLowerCase();
          const en = s.name_en.toLowerCase();
          const id = s.name_id.toLowerCase();
          const idStr = String(s.id);
          let score: number | null = null;
          if (translit === q || en === q || id === q) score = 0;
          else if (translit.startsWith(q) || en.startsWith(q) || id.startsWith(q)) score = 1;
          else if (translit.includes(q) || en.includes(q) || id.includes(q)) score = 2;
          else if (s.name_ar.includes(query)) score = 3;
          else if (idStr === q) score = 4;
          else if (idStr.includes(q) && /^[0-9]+$/.test(q)) score = 5;
          if (score !== null) scored.push({ score, s });
        }
        scored.sort((a, b) => a.score - b.score);
        return scored.slice(0, capped).map((x) => x.s);
      }
      function isIgnoredSearchChar(cp: number) {
        return (
          (cp >= 0x0610 && cp <= 0x061a) ||
          cp === 0x061c ||
          cp === 0x0640 ||
          (cp >= 0x064b && cp <= 0x065f) ||
          cp === 0x0670 ||
          (cp >= 0x06d6 && cp <= 0x06ed) ||
          (cp >= 0x08d3 && cp <= 0x08ff) ||
          (cp >= 0x200b && cp <= 0x200f) ||
          (cp >= 0x202a && cp <= 0x202e) ||
          (cp >= 0x2060 && cp <= 0x2069) ||
          (cp >= 0xfe00 && cp <= 0xfe0f) ||
          cp === 0xfeff
        );
      }
      function foldArabicSearchChar(ch: string) {
        switch (ch) {
          case 'آ':
          case 'أ':
          case 'إ':
          case 'ٱ':
          case 'ٲ':
          case 'ٳ':
            return 'ا';
          case 'ى':
            return 'ي';
          case 'ة':
            return 'ه';
          case 'ؤ':
            return 'و';
          case 'ئ':
            return 'ي';
          default:
            return ch;
        }
      }
      function normalizeAyahSearch(input: string) {
        let out = '';
        for (const ch of String(input ?? '')) {
          if (isIgnoredSearchChar(ch.codePointAt(0) ?? 0)) continue;
          out += foldArabicSearchChar(ch).toLowerCase();
        }
        return out;
      }
      function ayahSearchTokens(query: string) {
        return normalizeAyahSearch(query)
          .split(/\s+/u)
          .filter((token) => token.length > 0 && /[\p{L}\p{N}]/u.test(token));
      }
      function searchAyahs(query: string, limit: number | null) {
        const trimmed = String(query ?? '').trim();
        if (Array.from(trimmed).length < 2) return { matches: [], total_matches: 0 };
        const tokens = ayahSearchTokens(query);
        if (tokens.length === 0) return { matches: [], total_matches: 0 };
        const capped = Math.min(Math.max(limit ?? 50, 1), 50);
        const surahs = listSurahs() as Array<{
          id: number;
          name_ar: string;
          name_en: string;
          name_id: string;
          name_transliteration: string;
          ayahs: Array<{
            number: number;
            arabic: string;
            sahih: string;
            clear: string;
            kemenag: string;
          }>;
        }>;
        const matches: Array<{
          surah_id: number;
          ayah_number: number;
          surah_name_ar: string;
          surah_name_en: string;
          surah_name_id: string;
          surah_name_transliteration: string;
          matched_fields: Array<{ field: string; text: string }>;
        }> = [];
        let totalMatches = 0;
        for (const surah of surahs) {
          for (const ayah of surah.ayahs ?? []) {
            const fields: Array<{ field: string; text: string }> = [
              { field: 'arabic', text: ayah.arabic },
              { field: 'sahih', text: ayah.sahih },
              { field: 'clear', text: ayah.clear },
              { field: 'kemenag', text: ayah.kemenag },
            ];
            const matched = fields.filter((entry) => {
              const normalized = normalizeAyahSearch(entry.text);
              return tokens.every((token) => normalized.includes(token));
            });
            if (matched.length === 0) continue;
            totalMatches += 1;
            if (matches.length < capped) {
              matches.push({
                surah_id: surah.id,
                ayah_number: ayah.number,
                surah_name_ar: surah.name_ar,
                surah_name_en: surah.name_en,
                surah_name_id: surah.name_id,
                surah_name_transliteration: surah.name_transliteration,
                matched_fields: matched,
              });
            }
          }
        }
        return { matches, total_matches: totalMatches };
      }
      /** Resolve a curated ayah reference into the full response shape. */
      function resolveAyahRef(ref: { surah_id: number; ayah_number: number; id?: string }) {
        try {
          const surah = getSurah(ref.surah_id) as {
            id: number;
            name_en: string;
            name_ar: string;
            ayahs: Array<{
              number: number;
              arabic: string;
              sahih: string;
              clear: string;
              kemenag: string;
            }>;
          };
          const ayah = surah.ayahs.find((a) => a.number === ref.ayah_number);
          if (!ayah) return null;
          const tKey = (quranTranslation as string).toLowerCase() as 'sahih' | 'clear' | 'kemenag';
          const translation = (ayah as Record<string, string>)[tKey] ?? ayah.sahih;
          return {
            id: ref.id ?? `${ref.surah_id}:${ref.ayah_number}`,
            surah_id: ref.surah_id,
            ayah_number: ref.ayah_number,
            arabic: ayah.arabic,
            translation,
            surah_name_en: surah.name_en,
            surah_name_ar: surah.name_ar,
          };
        } catch {
          return null;
        }
      }
      function getDailyContent() {
        const lenAyah = DAILY_AYAHS.length || 1;
        const lenHadith = DAILY_HADITHS.length || 1;
        const start = Date.UTC(2026, 0, 1);
        const nowD = mockToday();
        const days = Math.floor((nowD.getTime() - start) / 86_400_000);
        const ayahRef = DAILY_AYAHS[((days % lenAyah) + lenAyah) % lenAyah];
        const hadith = DAILY_HADITHS[((days % lenHadith) + lenHadith) % lenHadith];
        const dateStr = nowD.toISOString().slice(0, 10);
        const ayahResolved =
          ayahRef && typeof ayahRef === 'object' && 'surah_id' in (ayahRef as object)
            ? (resolveAyahRef(ayahRef as { surah_id: number; ayah_number: number; id?: string }) ??
              ayahRef)
            : ayahRef;
        // Observance-day override (spec FR-5): thematic pair replaces rotation.
        let eventOverride: Record<string, unknown> | null = null;
        const th = hijriFromGregorian(
          nowD.getUTCFullYear(),
          nowD.getUTCMonth() + 1,
          nowD.getUTCDate(),
        );
        const todaysEvent = eventForHijri(th.month, th.day);
        if (todaysEvent) {
          const ref = EVENT_CONTENT[todaysEvent.id];
          eventOverride = {
            event_id: todaysEvent.id,
            ayah: (ref ? resolveAyahRef(ref) : null) ?? {
              surah_id: ref?.surah_id ?? 1,
              ayah_number: ref?.ayah_number ?? 1,
            },
            hadith: {
              id: `hevent-fixture-${todaysEvent.id}`,
              arabic: '(e2e fixture)',
              en: `Fixture hadith for ${todaysEvent.id}.`,
              id_translation: `Hadis fixture untuk ${todaysEvent.id}.`,
              source: `E2E fixture · ${todaysEvent.id}`,
            },
          };
        }
        return {
          date: dateStr,
          ayah: ayahResolved,
          hadith,
          ...(eventOverride ? { event: eventOverride } : {}),
        };
      }
      const LOGGABLE_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

      function pad2(value: number) {
        return String(value).padStart(2, '0');
      }

      function dateString(year: number, month: number, day: number) {
        return `${year}-${pad2(month)}-${pad2(day)}`;
      }

      function selectedMonthWindow(year: number, month: number) {
        if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
          throw new Error('invalid month');
        }
        const today = mockToday();
        const currentYear = today.getUTCFullYear();
        const currentMonth = today.getUTCMonth() + 1;
        if (year > currentYear || (year === currentYear && month > currentMonth)) {
          throw new Error('future month is not available');
        }
        const current = year === currentYear && month === currentMonth;
        const daysElapsed = current
          ? today.getUTCDate()
          : new Date(Date.UTC(year, month, 0)).getUTCDate();
        return {
          from: dateString(year, month, 1),
          to: dateString(year, month, daysElapsed),
          daysElapsed,
        };
      }

      function selectedMonthSummary(entries: Persisted['prayerLog'], daysElapsed: number) {
        let completeDays = 0;
        let onTime = 0;
        let qada = 0;
        let missed = 0;
        for (let day = 1; day <= daysElapsed; day += 1) {
          const date = entries.find((entry) => entry.log_date.endsWith(`-${pad2(day)}`))?.log_date;
          const dayEntries = entries.filter((entry) => entry.log_date === date);
          if (
            LOGGABLE_PRAYERS.every((prayer) => dayEntries.some((entry) => entry.prayer === prayer))
          ) {
            completeDays += 1;
          }
          for (const prayer of LOGGABLE_PRAYERS) {
            const entry = dayEntries.find((candidate) => candidate.prayer === prayer);
            if (!entry) missed += 1;
            else if (entry.status === 'qada') qada += 1;
            else onTime += 1;
          }
        }
        const totalSlots = daysElapsed * LOGGABLE_PRAYERS.length;
        const pct = (value: number, total: number) => (total ? (value / total) * 100 : 0);
        return {
          days_elapsed: daysElapsed,
          complete_days: completeDays,
          completion_pct: pct(completeDays, daysElapsed),
          on_time: onTime,
          qada,
          missed,
          on_time_pct: pct(onTime, totalSlots),
          qada_pct: pct(qada, totalSlots),
          missed_pct: pct(missed, totalSlots),
        };
      }

      function prayerLogEntries(from: string, to: string) {
        return prayerLog.filter((e) => e.log_date >= from && e.log_date <= to);
      }
      function logPrayer(prayer: string, date: string, loggedAt?: string) {
        const p = String(prayer).toLowerCase();
        if (!LOGGABLE_PRAYERS.includes(p)) throw new Error(`unknown prayer ${prayer}`);
        const entry = {
          log_date: date,
          prayer: p,
          status: 'on_time',
          logged_at: loggedAt ?? mockToday().toISOString(),
        };
        const idx = prayerLog.findIndex((e) => e.log_date === date && e.prayer === p);
        if (idx >= 0) prayerLog[idx] = entry;
        else prayerLog.push(entry);
        persist();
        return entry;
      }

      const mockInvoke = async (cmd: string, args: Record<string, unknown> = {}) => {
        // Generic plugin handlers — prevent "mock missing" for event/notification/window plugins.
        // NOTE: Hijri mock below is TEST-ONLY 30/29 alternation — not canonical ICU4X; anchors verified only.
        if (cmd.startsWith('plugin:')) {
          if (cmd.startsWith('plugin:dialog')) {
            // `@tauri-apps/plugin-dialog` save/open: record the call so a spec
            // can assert the FR-1 default filename, then return a fixed path.
            const w = window as unknown as {
              __RAFIQ_DIALOG_CALLS__?: Array<{ command: string; args: unknown }>;
              __RAFIQ_MOCK_SAVE_PATH__?: string;
              __RAFIQ_MOCK_OPEN_PATH__?: string;
            };
            w.__RAFIQ_DIALOG_CALLS__ ??= [];
            w.__RAFIQ_DIALOG_CALLS__.push({ command: cmd, args });
            if (cmd.endsWith('|save')) return w.__RAFIQ_MOCK_SAVE_PATH__ ?? DEFAULT_BACKUP_PATH;
            if (cmd.endsWith('|open')) return w.__RAFIQ_MOCK_OPEN_PATH__ ?? DEFAULT_BACKUP_PATH;
            return null;
          }
          if (cmd.includes('event')) {
            // Real listen/unlisten wiring so emitted events reach JS handlers
            // (AdhanPlayer / PrayerPrompt register via @tauri-apps/api/event).
            if (cmd.endsWith('|listen')) {
              const id = nextListenerId++;
              eventListeners.set(id, {
                event: String(args.event ?? ''),
                handlerKey: String(args.handler),
              });
              // Observable registration count for E2E race-free waits.
              (window as unknown as Record<string, unknown>).__TAURI_EVENT_LISTENERS__ =
                eventListeners.size;
              return id;
            }
            if (cmd.endsWith('|unlisten')) {
              eventListeners.delete(Number(args.eventId));
              (window as unknown as Record<string, unknown>).__TAURI_EVENT_LISTENERS__ =
                eventListeners.size;
              return null;
            }
            return null;
          }
          if (cmd.startsWith('plugin:window')) return { label: 'main' };
          return null;
        }
        switch (cmd) {
          case 'get_setting':
            return settings.get(String(args.key)) ?? null;
          case 'set_setting':
            settings.set(String(args.key), String(args.value));
            persist();
            return null;
          case 'db_status':
            return { path: '/tmp/mock/rafiq.db', version: 4 };
          case 'get_prayer_times':
            return prayerTimesFor(
              String(args.date),
              args.coordinates as { latitude: number; longitude: number },
            );
          case 'get_location':
            return location;
          case 'set_location': {
            const loc = args.location as {
              city_id?: string | null;
              latitude?: number | null;
              longitude?: number | null;
            };
            if (loc?.city_id) {
              const city = findCityById(loc.city_id);
              if (!city) throw new Error(`city not found: ${loc.city_id}`);
              location = { city_id: loc.city_id, latitude: null, longitude: null };
            } else if (loc?.latitude !== null && loc?.longitude !== null) {
              location = {
                city_id: null,
                latitude: loc.latitude as number,
                longitude: loc.longitude as number,
              };
            } else throw new Error('no location provided');
            persist();
            return null;
          }
          case 'search_cities':
            return searchCities(String(args.query ?? ''), args.limit as number | null);
          case 'get_city_by_id': {
            const city = findCityById(String(args.cityId));
            return city ?? null;
          }
          case 'get_resolved_location':
            return resolveLocation();
          case 'get_prayer_preferences':
            return prayerPreferences;
          case 'set_prayer_preferences': {
            const patch = args.preferences as Record<string, unknown> | undefined;
            if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
              throw new Error('invalid prayer preferences patch: expected an object');
            }
            const unknown = Object.keys(patch).filter(
              (key) => !['prayers', 'volume', 'timezone', 'high_latitude_rule'].includes(key),
            );
            if (unknown.length > 0) {
              throw new Error(`unknown prayer preference field: ${unknown.join(', ')}`);
            }
            if ('prayers' in patch && !isPrayerTogglesPatch(patch.prayers)) {
              throw new Error('invalid prayers patch: expected exactly five boolean prayer keys');
            }
            if (patch.prayers) {
              prayerPreferences = {
                ...prayerPreferences,
                prayers: {
                  ...prayerPreferences.prayers,
                  ...(patch.prayers as MockPrayerPreferences['prayers']),
                },
              };
            }
            if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
              prayerPreferences = {
                ...prayerPreferences,
                volume: Math.min(Math.max(Math.trunc(patch.volume), 0), 100),
              };
            }
            if (patch.timezone) {
              prayerPreferences = {
                ...prayerPreferences,
                timezone: patch.timezone as MockPrayerPreferences['timezone'],
              };
            }
            if (patch.high_latitude_rule) {
              prayerPreferences = {
                ...prayerPreferences,
                high_latitude_rule:
                  patch.high_latitude_rule as MockPrayerPreferences['high_latitude_rule'],
              };
            }
            persist();
            return prayerPreferences;
          }
          case 'get_next_prayer':
            return null;
          case 'trigger_test_prayer': {
            const p = String(args.prayer ?? 'fajr').toLowerCase();
            const time = new Date().toISOString();
            const enabled = (key: string): boolean => {
              const raw = settings.get(key);
              if (raw === undefined) return true;
              const normalized = raw.trim();
              return normalized === '1' || normalized === 'true' || normalized === 'enabled';
            };
            const notificationEnabled = enabled('notification_enabled');
            const adhanEnabled = enabled('adhan_enabled');
            if (adhanEnabled) {
              try {
                window.dispatchEvent(new CustomEvent('prayer-time', { detail: { prayer: p } }));
              } catch {}
              // Real Tauri-event delivery so AdhanPlayer/PrayerPrompt react.
              emitTauriEvent('prayer-time', { prayer: p, time });
            }
            // The in-app prompt mirrors the scheduler: it fires regardless of
            // the notification/adhan masters.
            emitTauriEvent('prayer-fired', { prayer: p, time });
            try {
              let el = document.getElementById('mock-prayer-prompt');
              if (!el) {
                el = document.createElement('div');
                el.id = 'mock-prayer-prompt';
                el.setAttribute('role', 'dialog');
                el.style.position = 'fixed';
                el.style.bottom = '1rem';
                el.style.left = '50%';
                el.style.transform = 'translateX(-50%)';
                el.style.padding = '1rem';
                el.style.background = 'white';
                el.style.border = '1px solid #e5e7eb';
                el.style.zIndex = '9999';
                document.body.appendChild(el);
              }
              el.textContent = `Prayer: ${p}`;
              el.dataset.prayer = p;
            } catch {}
            if (!notificationEnabled && !adhanEnabled) {
              throw new Error(
                'both notification and adhan are disabled — enable at least one toggle',
              );
            }
            return { prayer: p, time };
          }
          case 'reschedule_prayer_notifications':
            return null;
          case 'hijri_from_gregorian':
            return hijriFromGregorian(Number(args.year), Number(args.month), Number(args.day));
          case 'hijri_to_gregorian':
            return hijriToGregorian(Number(args.year), Number(args.month), Number(args.day));
          case 'hijri_month_grid':
            return getMonthGrid(Number(args.year), Number(args.month));
          case 'today_hijri': {
            const d = mockToday();
            return hijriFromGregorian(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
          }
          case 'get_upcoming_hijri_events': {
            const limit = Math.max(0, Number(args.limit ?? 3));
            if (!limit) return [];
            const base = mockToday();
            const out: Array<{
              id: string;
              hijri_year: number;
              gregorian_date: string;
              is_today: boolean;
              estimated: boolean;
            }> = [];
            for (let offset = 0; offset <= 370 && out.length < limit; offset++) {
              const d = new Date(base.getTime() + offset * 86_400_000);
              const h = hijriFromGregorian(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
              const ev = eventForHijri(h.month, h.day);
              if (!ev) continue;
              if (out.some((u) => u.id === ev.id)) continue;
              out.push({
                id: ev.id,
                hijri_year: h.year,
                gregorian_date: d.toISOString().slice(0, 10),
                is_today: offset === 0,
                estimated: ev.estimated,
              });
            }
            return out;
          }
          case 'list_surahs':
            return listSurahs();
          case 'get_surah':
            return getSurah(Number(args.id));
          case 'search_surahs':
            return searchSurahs(String(args.query ?? ''), args.limit as number | null);
          case 'search_ayahs':
            return searchAyahs(String(args.query ?? ''), args.limit as number | null);
          case 'list_quran_bookmarks':
            return {
              bookmarks: [...quranBookmarks].sort(compareMushaf).map((b) => ({ ...b })),
              surah_notes: [...quranSurahNotes]
                .sort((a, b) => a.surah_id - b.surah_id)
                .map((n) => ({ ...n })),
            };
          case 'get_quran_bookmarks_for_surah': {
            const surahId = Number(args.surahId);
            ensureSurah(surahId);
            return quranBookmarks
              .filter((b) => b.surah_id === surahId)
              .sort(compareMushaf)
              .map((b) => ({ ...b }));
          }
          case 'add_quran_bookmark': {
            const surahId = Number(args.surahId);
            const ayahNumber = Number(args.ayahNumber);
            ensureAyah(surahId, ayahNumber);
            const note = args.note == null ? null : normalizeNote(args.note, 500) || null;
            const now = nowIso();
            const existing = quranBookmarks.find(
              (b) => b.surah_id === surahId && b.ayah_number === ayahNumber,
            );
            if (existing) {
              existing.note = note ?? existing.note;
              existing.updated_at = now;
              persist();
              return { ...existing };
            }
            const created = {
              surah_id: surahId,
              ayah_number: ayahNumber,
              note,
              created_at: now,
              updated_at: now,
            };
            quranBookmarks.push(created);
            persist();
            return { ...created };
          }
          case 'remove_quran_bookmark': {
            const surahId = Number(args.surahId);
            const ayahNumber = Number(args.ayahNumber);
            ensureAyah(surahId, ayahNumber);
            const idx = quranBookmarks.findIndex(
              (b) => b.surah_id === surahId && b.ayah_number === ayahNumber,
            );
            if (idx < 0) return false;
            quranBookmarks.splice(idx, 1);
            persist();
            return true;
          }
          case 'set_quran_bookmark_note': {
            const surahId = Number(args.surahId);
            const ayahNumber = Number(args.ayahNumber);
            ensureAyah(surahId, ayahNumber);
            const existing = quranBookmarks.find(
              (b) => b.surah_id === surahId && b.ayah_number === ayahNumber,
            );
            if (!existing) {
              throw new Error(`no bookmark for surah ${surahId} ayah ${ayahNumber}`);
            }
            existing.note = normalizeNote(args.note, 500) || null;
            existing.updated_at = nowIso();
            persist();
            return { ...existing };
          }
          case 'get_quran_surah_note': {
            const surahId = Number(args.surahId);
            ensureSurah(surahId);
            const found = quranSurahNotes.find((n) => n.surah_id === surahId);
            return found ? { ...found } : null;
          }
          case 'set_quran_surah_note': {
            const surahId = Number(args.surahId);
            ensureSurah(surahId);
            const note = normalizeNote(args.note, 2000);
            const idx = quranSurahNotes.findIndex((n) => n.surah_id === surahId);
            if (!note) {
              if (idx >= 0) quranSurahNotes.splice(idx, 1);
              persist();
              return null;
            }
            const now = nowIso();
            if (idx >= 0) {
              quranSurahNotes[idx].note = note;
              quranSurahNotes[idx].updated_at = now;
              persist();
              return { ...quranSurahNotes[idx] };
            }
            const created = { surah_id: surahId, note, updated_at: now };
            quranSurahNotes.push(created);
            persist();
            return { ...created };
          }
          case 'report_quran_progress': {
            const surahId = Number(args.surahId);
            const lastAyah = Number(args.lastAyah);
            ensureAyah(surahId, lastAyah);
            const now = nowIso();
            const existing = quranProgress.find((p) => p.surah_id === surahId);
            if (existing) {
              existing.last_ayah = lastAyah;
              existing.updated_at = now;
              persist();
              return { ...existing };
            }
            const created = { surah_id: surahId, last_ayah: lastAyah, updated_at: now };
            quranProgress.push(created);
            persist();
            return { ...created };
          }
          case 'get_quran_progress': {
            const surahId = Number(args.surahId);
            ensureSurah(surahId);
            const found = quranProgress.find((p) => p.surah_id === surahId);
            return found ? { ...found } : null;
          }
          case 'get_quran_reading_summary':
            return [...quranProgress]
              .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.surah_id - b.surah_id)
              .map((p) => ({ ...p }));
          case 'get_quran_translation':
            return quranTranslation;
          case 'set_quran_translation': {
            const t = String(args.translation ?? '')
              .trim()
              .toLowerCase();
            if (!['sahih', 'clear', 'kemenag'].includes(t))
              throw new Error(`unknown translation ${args.translation}`);
            quranTranslation = t;
            persist();
            return null;
          }
          case 'get_daily_content':
            return getDailyContent();
          case 'log_prayer':
            return logPrayer(
              String(args.prayer),
              String(args.logDate ?? args.date),
              args.loggedAt ? String(args.loggedAt) : undefined,
            );
          case 'delete_log_entry': {
            const logDate = String(args.logDate ?? args.date);
            const idx = prayerLog.findIndex(
              (e) => e.log_date === logDate && e.prayer === String(args.prayer).toLowerCase(),
            );
            if (idx >= 0) {
              prayerLog.splice(idx, 1);
              persist();
            }
            return null;
          }
          case 'get_prayer_log':
            return prayerLogEntries(String(args.from), String(args.to));
          case 'get_log_month': {
            const year = Number(args.year);
            const month = Number(args.month);
            const window = selectedMonthWindow(year, month);
            const entries = prayerLogEntries(window.from, window.to);
            return { entries, summary: selectedMonthSummary(entries, window.daysElapsed) };
          }
          case 'get_log_analytics': {
            const todayStr = dateString(
              mockToday().getUTCFullYear(),
              mockToday().getUTCMonth() + 1,
              mockToday().getUTCDate(),
            );
            const hasToday = prayerLog.some((e) => e.log_date === todayStr);
            const current = selectedMonthWindow(
              mockToday().getUTCFullYear(),
              mockToday().getUTCMonth() + 1,
            );
            const currentEntries = prayerLogEntries(current.from, current.to);
            const summary = selectedMonthSummary(currentEntries, current.daysElapsed);
            return {
              streaks: { current: hasToday ? 1 : 0, best: hasToday ? 1 : 0 },
              month: summary,
            };
          }
          case 'fetch_ayah_audio': {
            // Frontend sends camelCase args ({globalAyah}); Tauri's snake_case
            // conversion only happens at the real Rust boundary.
            const ayah = Number(args.globalAyah);
            // Cache hit: serve from the index without any network semantics.
            const cachedEntry = recitationIndex.get(ayah);
            if (cachedEntry) {
              return { ...cachedEntry };
            }
            // Al-Fatiha occupies globals 1..7; serve them plus the first
            // ayahs of Al-Baqarah (8..10) from local fixture paths so the
            // auto-advance lookahead after the Fatiha→Baqarah boundary
            // succeeds without any network. Bytes come from the page.route
            // fulfiller in recitation.spec.ts (no real CDN).
            if (ayah >= 1 && ayah <= 10) {
              const entry = {
                global_ayah: ayah,
                file_path: `/tmp/mock/recitation/${ayah}.mp3`,
                size_bytes: 8192,
              };
              recitationIndex.set(ayah, entry);
              return { ...entry };
            }
            throw new Error('network disabled in mock — only globals 1..10 mocked');
          }
          case 'get_recitation_state': {
            // Complete RecitationState so RecitationPlayButton/Footer enable;
            // `reciter.name` must be present (missing it crashed the footer).
            const sid = Number(args.surahId);
            const surah = getSurah(sid) as { id: number; ayahs?: unknown[] } | undefined;
            if (!surah) {
              throw new Error(`surah not found: ${sid}`);
            }
            const count = Array.isArray(surah.ayahs) ? surah.ayahs.length : 0;
            let firstGlobal = 1;
            for (const s of listSurahs() as Array<{ id: number; ayahs?: unknown[] }>) {
              if (s.id === sid) {
                break;
              }
              firstGlobal += Array.isArray(s.ayahs) ? s.ayahs.length : 0;
            }
            const lastGlobal = firstGlobal + count - 1;
            const cached = [...recitationIndex.values()]
              .filter((c) => c.global_ayah >= firstGlobal && c.global_ayah <= lastGlobal)
              .map(({ global_ayah, file_path }) => ({ global_ayah, file_path }));
            return {
              surah_id: sid,
              ayah_count: count,
              first_global_ayah: firstGlobal,
              cached,
              last_played_ayah: lastPlayed?.surahId === sid ? lastPlayed.ayah : null,
              reciter: { name: 'E2E Reciter', edition: 'ara.alafasy' },
            };
          }
          case 'report_played_position':
            lastPlayed = { surahId: Number(args.surahId), ayah: Number(args.ayah) };
            return null;
          case 'export_backup':
            exportTo(String(args.path));
            return null;
          case 'inspect_backup': {
            const envelope = readBackupFile(String(args.path));
            return {
              exported_at: envelope.exported_at,
              app_version: envelope.app_version,
              schema_version: envelope.schema_version,
              counts: envelope.counts,
            };
          }
          case 'restore_backup': {
            const envelope = readBackupFile(String(args.path));
            return restoreFrom(envelope.data, envelope.schema_version, 'pre-restore');
          }
          case 'list_snapshots':
            return backupStore.snapshots.map(({ path, timestamp, reason }) => ({
              path,
              timestamp,
              reason,
            }));
          case 'restore_snapshot': {
            const snapshot = backupStore.snapshots.find(
              (entry) => entry.path === String(args.path),
            );
            if (!snapshot) backupError('E_IO', 'snapshot not found');
            if (!snapshot.data) backupError('E_IO', 'snapshot is not restorable in the mock');
            return restoreFrom(snapshot.data, SCHEMA_VERSION, 'pre-restore');
          }
          case 'list_content_packs':
            return (['quran', 'cities', 'daily_hijri'] as MockPackId[]).map(packStatus);
          case 'inspect_content_pack':
            return packInspection(String(args.path));
          case 'install_content_pack': {
            const inspection = packInspection(String(args.path));
            const state = w.__RAFIQ_MOCK_PACKS__![inspection.pack_id];
            const previous = state.active_source === 'installed' ? state.active_version : null;
            w.__RAFIQ_MOCK_PACKS__![inspection.pack_id] = {
              active_version: inspection.version,
              active_source: 'installed',
              previous_version: previous,
              recovery_notice: null,
            };
            persist();
            return packStatus(inspection.pack_id);
          }
          case 'rollback_content_pack': {
            const id = String(args.packId) as MockPackId;
            const state = w.__RAFIQ_MOCK_PACKS__![id];
            if (!state?.previous_version) {
              packError('E_NO_PREVIOUS', 'no previous version is available');
            }
            w.__RAFIQ_MOCK_PACKS__![id] = {
              active_version: state.previous_version as string,
              active_source: 'installed',
              previous_version: null,
              recovery_notice: null,
            };
            persist();
            return packStatus(id);
          }
          case 'reset_content_pack': {
            const id = String(args.packId) as MockPackId;
            const bundled = PACK_BUNDLED_VERSIONS[id];
            w.__RAFIQ_MOCK_PACKS__![id] = {
              active_version: bundled,
              active_source: 'bundled',
              previous_version: null,
              recovery_notice: null,
            };
            persist();
            return packStatus(id);
          }
          default:
            throw new Error(`mock missing for Tauri command: ${cmd}`);
        }
      };

      const callbacks: Record<string, (arg: unknown) => void> = {};

      /** Deliver a Tauri event to registered JS `listen()` handlers. */
      function emitTauriEvent(event: string, payload: unknown) {
        const w = window as unknown as {
          __TAURI_EVENT_HITS__?: Record<string, number>;
          __TAURI_EVENT_ERRORS__?: string[];
        };
        w.__TAURI_EVENT_HITS__ ??= {};
        w.__TAURI_EVENT_ERRORS__ ??= [];
        for (const listener of [...eventListeners.values()]) {
          if (listener.event !== event) continue;
          const cb = callbacks[listener.handlerKey];
          if (!cb) continue;
          try {
            cb({ event, id: Number(listener.handlerKey), payload });
            w.__TAURI_EVENT_HITS__[event] = (w.__TAURI_EVENT_HITS__[event] ?? 0) + 1;
          } catch (err) {
            w.__TAURI_EVENT_ERRORS__.push(
              `${event}: ${(err instanceof Error ? err.message : String(err)).slice(0, 200)}`,
            );
          }
        }
      }

      // Exposed so specs can simulate Rust-originated frontend events that
      // have no invoke command (e.g. the tray "Stop adhan" emission).
      (window as unknown as Record<string, unknown>).__RAFIQ_EMIT_TAURI_EVENT__ = emitTauriEvent;

      const internals = {
        invoke: mockInvoke,
        // The mock installs __TAURI_INTERNALS__, so `isTauri()` is true and
        // `localAudioUrl()` routes through convertFileSrc. Tauri v2 delegates
        // that to this internals method; return the path as-is (mirroring the
        // library's plain-browser branch) so <audio> URLs stay relative and
        // interceptable by Playwright routes (/tmp/mock/recitation/N.mp3).
        convertFileSrc: (path: string) => path,
        transformCallback: (cb: (arg: unknown) => void) => {
          const id = String(Math.floor(Math.random() * 1_000_000));
          callbacks[id] = cb;
          // Expose for manual trigger if needed
          (window as unknown as Record<string, unknown>).__TAURI_CALLBACKS__ = callbacks;
          return Number(id);
        },
        unregisterCallback: (id: number) => {
          delete callbacks[String(id)];
        },
      };

      const mockTauri = {
        core: { invoke: mockInvoke },
        invoke: mockInvoke,
        event: {
          listen: async (_event: string, handler: (e: unknown) => void) => {
            // Mock: store handler, return unlisten; trigger via window dispatch if needed
            const id = internals.transformCallback(handler as unknown as (arg: unknown) => void);
            return () => internals.unregisterCallback(id);
          },
          emit: async () => {},
        },
      };
      // @ts-expect-error
      window.__TAURI__ = mockTauri as unknown as Window['__TAURI__'];
      // @ts-expect-error
      window.__TAURI_INTERNALS__ = internals as unknown as never;
      // `@tauri-apps/api/event`'s unlisten calls this global directly (not
      // through internals); without it every cleanup after `listen()` throws.
      (window as unknown as Record<string, unknown>).__TAURI_EVENT_PLUGIN_INTERNALS__ = {
        unregisterListener: (_event: string, eventId: number) => {
          eventListeners.delete(eventId);
        },
      };
      try {
        // @ts-expect-error
        window.__TAURI_IPC__ = (message: unknown) =>
          mockInvoke(
            (message as { cmd: string }).cmd,
            message as { args: unknown } as Record<string, unknown>,
          );
      } catch {}
    },
    {
      quranJson: quranPayload,
      citiesJson: citiesPayload,
      ayahsJson: ayahsPayload,
      hadithsJson: hadithsPayload,
      packsJson: packsPayload,
    },
  );
}
