import type { QueryClient } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';
import type { TFunction } from 'i18next';

/** Pack identifiers shared with the signed manifest (FR-10). */
export type PackId = 'quran' | 'cities' | 'daily_hijri';

/** Where the verified active payload came from. */
export type PackSource = 'bundled' | 'installed';

/** A non-blocking notice recorded when startup skipped an invalid pack. */
export interface RecoveryNotice {
  pack_id: PackId;
  reason: string;
  failed_source: PackSource;
  failed_version: string | null;
  fallback_source: PackSource;
  fallback_version: string;
  detected_at: string;
}

/** UI-facing state of one pack type, serialized by the Rust IPC command. */
export interface PackStatus {
  pack_id: PackId;
  active_version: string;
  active_source: PackSource;
  bundled_version: string;
  previous_version: string | null;
  can_rollback: boolean;
  can_reset: boolean;
  recovery_notice: RecoveryNotice | null;
  active_created_at: string;
  active_license: string;
}

/** Pre-install summary of a signed `.rafiqpack`, without changing anything. */
export interface PackInspection {
  pack_id: PackId;
  version: string;
  created_at: string;
  payload_bytes: number;
  payload_sha256: string;
  license: string;
  min_app_version: string;
  current_active_version: string;
  is_upgrade: boolean;
}

/** Stable failure returned by every content-pack command. */
export interface PackCommandError {
  code: string;
  message: string;
}

export const CONTENT_PACKS_QUERY_KEY = ['content-packs'] as const;

/** Live stores a pack install replaces (FR-11, NFR-5). */
const QURAN_QUERY_KEYS: readonly (readonly string[])[] = [
  ['quran-list'],
  ['quran-search'],
  ['quran-ayah-search'],
  ['quran-surah'],
  ['quran-translation'],
  ['quran-notes'],
  ['daily-content'],
];
const CITY_QUERY_KEYS: readonly (readonly string[])[] = [
  ['city-search'],
  ['resolved-location'],
  ['prayer-times'],
];
const DAILY_HIJRI_QUERY_KEYS: readonly (readonly string[])[] = [
  ['daily-content'],
  ['hijri-grid'],
  ['upcoming-hijri-events'],
];
const PACK_QUERY_KEYS: Record<PackId, readonly (readonly string[])[]> = {
  quran: QURAN_QUERY_KEYS,
  cities: CITY_QUERY_KEYS,
  daily_hijri: DAILY_HIJRI_QUERY_KEYS,
};

/** Lists the current status of all three pack types. */
export function listContentPacks(): Promise<PackStatus[]> {
  return invoke<PackStatus[]>('list_content_packs');
}

/** Reads a pack's manifest without installing it. */
export function inspectContentPack(path: string): Promise<PackInspection> {
  return invoke<PackInspection>('inspect_content_pack', { path });
}

/** Verifies and activates the pack at `path`, swapping the live store. */
export function installContentPack(path: string): Promise<PackStatus> {
  return invoke<PackStatus>('install_content_pack', { path });
}

/** Restores the previous installed version of one pack. */
export function rollbackContentPack(packId: PackId): Promise<PackStatus> {
  return invoke<PackStatus>('rollback_content_pack', { packId });
}

/** Returns one pack to the version bundled with the app. */
export function resetContentPack(packId: PackId): Promise<PackStatus> {
  return invoke<PackStatus>('reset_content_pack', { packId });
}

/**
 * Refreshes the status list and only the live store this pack owns. Each of
 * the three packs routes to its own keys, so a change to one never refreshes
 * another pack's data.
 */
export async function invalidateAfterPackChange(
  queryClient: QueryClient,
  packId: PackId,
): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: CONTENT_PACKS_QUERY_KEY });
  const keys = PACK_QUERY_KEYS[packId];
  await Promise.all(
    keys.map((queryKey) => queryClient.invalidateQueries({ queryKey: [...queryKey] })),
  );
}

/** Every stable backend code the UI knows how to say calmly (FR-10). */
const ERROR_KEYS: Record<string, string> = {
  E_ARCHIVE: 'settings.contentPacks.errors.archive',
  E_VALIDATION: 'settings.contentPacks.errors.validation',
  E_SIGNATURE: 'settings.contentPacks.errors.signature',
  E_DIGEST: 'settings.contentPacks.errors.digest',
  E_IO: 'settings.contentPacks.errors.io',
  E_BUSY: 'settings.contentPacks.errors.busy',
  E_DOWNGRADE: 'settings.contentPacks.errors.downgrade',
  E_NO_PREVIOUS: 'settings.contentPacks.errors.noPrevious',
};

interface ParsedPackError {
  code: string | null;
  message: string | null;
}

/** Reads the `{ code, message }` payload an invoke rejection may carry. */
export function parsePackError(error: unknown): ParsedPackError {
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

/** Localizes a pack command failure; the raw code is never shown. */
export function packErrorMessage(t: TFunction, error: unknown): string {
  const { code, message } = parsePackError(error);
  const key = code ? ERROR_KEYS[code] : undefined;
  if (key) return t(key);
  const detail = message?.replace(/^E_[A-Z_]+:\s*/, '') ?? '';
  if (detail) return t('settings.contentPacks.errors.unknown', { message: detail });
  return t('settings.contentPacks.errors.generic');
}
