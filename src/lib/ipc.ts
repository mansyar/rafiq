import { invoke } from '@tauri-apps/api/core';

/** Row counts in a backup, mirroring the Rust `Counts` type. */
export interface BackupCounts {
  meta: number;
  prayer_log: number;
  quran_bookmarks: number;
  quran_progress: number;
  quran_surah_notes: number;
  recitation: number;
  settings: number;
}

/** The confirm-dialog summary of a chosen backup (FR-3). */
export interface BackupPreview {
  exported_at: string;
  app_version: string;
  schema_version: number;
  counts: BackupCounts;
}

/** One pre-restore snapshot on disk (FR-7). */
export interface SnapshotEntry {
  path: string;
  timestamp: string;
  reason: string;
}

/** What a completed restore replaced (FR-9). */
export interface RestoredBackup {
  source_schema_version: number;
  counts: BackupCounts;
  pre_restore_snapshot: string | null;
}

/** Stable failure returned by every backup command (FR-10). */
export interface BackupCommandError {
  code: string;
  message: string;
}

/** Writes the whole database to `path` atomically (FR-1). */
export function exportBackup(path: string): Promise<void> {
  return invoke('export_backup', { path });
}

/** Reads a backup's summary for the confirm dialog (FR-3). */
export function inspectBackup(path: string): Promise<BackupPreview> {
  return invoke('inspect_backup', { path });
}

/** Replaces every table with the backup at `path` (FR-4). */
export function restoreBackup(path: string): Promise<RestoredBackup> {
  return invoke('restore_backup', { path });
}

/** Lists pre-restore snapshots, newest first (FR-7). */
export function listSnapshots(): Promise<SnapshotEntry[]> {
  return invoke('list_snapshots');
}

/** Restores one of the snapshots returned by {@link listSnapshots} (FR-7). */
export function restoreSnapshot(path: string): Promise<RestoredBackup> {
  return invoke('restore_snapshot', { path });
}
