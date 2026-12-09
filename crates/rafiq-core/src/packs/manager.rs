//! Stateful local pack manager: atomic install, rollback, reset and startup recovery.
//!
//! The on-disk layout under `<data_dir>/content-packs/<pack_id>/` is:
//! `active.rafiqpack`, `previous.rafiqpack` and `state.json`. The bundled
//! baseline stays read-only in `<bundled_dir>/<pack_id>.rafiqpack`.
//!
//! Every mutation is serialized behind a process-wide mutex (the backup
//! restore pattern), verifies its candidate pack before touching disk, stages
//! sibling temporary files, and commits `active`, `previous` and `state.json`
//! as one rollback-able batch. A failure at any step restores the original
//! files, so the active pack is never left half-written (FR-6, NFR-2).

use std::cmp::Ordering;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering as AtomicOrdering};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::Utc;
use serde::{Deserialize, Serialize};

use super::error::PackError;
use super::manifest::{compare_versions, PackId, FORMAT_VERSION};
use super::verify::{PackVerifier, VerifiedPack};

const CONTENT_PACKS_DIR: &str = "content-packs";
const ACTIVE_FILE: &str = "active.rafiqpack";
const PREVIOUS_FILE: &str = "previous.rafiqpack";
const STATE_FILE: &str = "state.json";
/// Bound the raw archive read; the verifier separately bounds uncompressed bytes.
const MAX_PACK_FILE_BYTES: u64 = 64 * 1024 * 1024;

/// Serializes install/rollback/reset across every `PackManager` in the process.
static PACK_LOCK: Mutex<()> = Mutex::new(());
static TEMP_SEQUENCE: AtomicU64 = AtomicU64::new(0);

/// Where a verified active payload came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PackSource {
    Bundled,
    Installed,
}

impl std::fmt::Display for PackSource {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Bundled => f.write_str("bundled"),
            Self::Installed => f.write_str("installed"),
        }
    }
}

/// A non-blocking notice recorded when startup had to skip an invalid pack.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecoveryNotice {
    pub pack_id: PackId,
    pub reason: String,
    pub failed_source: PackSource,
    pub failed_version: Option<String>,
    pub fallback_source: PackSource,
    pub fallback_version: String,
    pub detected_at: String,
}

/// UI-facing state of one pack type (FR-8, FR-9).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackStatus {
    pub pack_id: PackId,
    pub active_version: String,
    pub active_source: PackSource,
    pub bundled_version: String,
    pub previous_version: Option<String>,
    pub can_rollback: bool,
    pub can_reset: bool,
    pub recovery_notice: Option<RecoveryNotice>,
    pub active_created_at: String,
    pub active_license: String,
}

/// Pre-install summary of an importable `.rafiqpack`, without mutating disk.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackInspection {
    pub pack_id: PackId,
    pub version: String,
    pub created_at: String,
    pub payload_bytes: u64,
    pub payload_sha256: String,
    pub license: String,
    pub min_app_version: String,
    pub current_active_version: String,
    pub is_upgrade: bool,
}

/// Metadata persisted beside the installed pack files. The files themselves
/// are authoritative: state is only a hint used to describe recovery notices.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct PackStateFile {
    format_version: u32,
    active: Option<InstalledRecord>,
    previous: Option<InstalledRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct InstalledRecord {
    version: String,
    created_at: String,
    license: String,
}

#[derive(Debug)]
struct LoadedPack {
    bundled: VerifiedPack,
    bundled_bytes: Vec<u8>,
    active: VerifiedPack,
    active_source: PackSource,
    active_bytes: Vec<u8>,
    previous: Option<VerifiedPack>,
    previous_bytes: Option<Vec<u8>>,
    recovery_notice: Option<RecoveryNotice>,
}

#[derive(Debug)]
struct PackStore {
    quran: LoadedPack,
    cities: LoadedPack,
    daily_hijri: LoadedPack,
}

impl PackStore {
    fn pack(&self, id: PackId) -> &LoadedPack {
        match id {
            PackId::Quran => &self.quran,
            PackId::Cities => &self.cities,
            PackId::DailyHijri => &self.daily_hijri,
        }
    }

    fn pack_mut(&mut self, id: PackId) -> &mut LoadedPack {
        match id {
            PackId::Quran => &mut self.quran,
            PackId::Cities => &mut self.cities,
            PackId::DailyHijri => &mut self.daily_hijri,
        }
    }
}

/// Owns the verified pack runtime and all installed on-disk packs.
#[derive(Debug)]
pub struct PackManager {
    data_dir: PathBuf,
    verifier: PackVerifier,
    state: Mutex<PackStore>,
}

impl PackManager {
    /// Verify all bundled baselines and load each pack's active installed
    /// version, falling back active → previous → bundled on corruption (FR-9).
    pub fn new(
        bundled_dir: impl Into<PathBuf>,
        data_dir: impl Into<PathBuf>,
        verifier: PackVerifier,
    ) -> Result<Self, PackError> {
        let bundled_dir = bundled_dir.into();
        let data_dir = data_dir.into();
        let quran = load_pack(PackId::Quran, &bundled_dir, &data_dir, &verifier)?;
        // Seed the live Quran store from the active payload before loading
        // daily-hijri: its ayahs are validated against the store
        // (`global_ayah`), which is empty until seeded in production.
        Self::sync_store(&quran.active)?;
        let cities = load_pack(PackId::Cities, &bundled_dir, &data_dir, &verifier)?;
        let daily_hijri = load_pack(PackId::DailyHijri, &bundled_dir, &data_dir, &verifier)?;
        Ok(Self {
            data_dir,
            verifier,
            state: Mutex::new(PackStore {
                quran,
                cities,
                daily_hijri,
            }),
        })
    }

    /// Startup payloads paired with their statuses, so callers can seed the
    /// live Quran/City/DailyHijri stores without re-verifying.
    pub fn loaded_packs(&self) -> Result<Vec<(PackStatus, VerifiedPack)>, PackError> {
        let store = self.internal_lock()?;
        Ok(vec![
            (
                status(&store.quran, PackId::Quran),
                store.quran.active.clone(),
            ),
            (
                status(&store.cities, PackId::Cities),
                store.cities.active.clone(),
            ),
            (
                status(&store.daily_hijri, PackId::DailyHijri),
                store.daily_hijri.active.clone(),
            ),
        ])
    }

    /// Construct a manager and seed the live Quran/City/DailyHijri stores from its
    /// active packs. Use this at application startup (FR-3, FR-7).
    pub fn new_and_sync_stores(
        bundled_dir: impl Into<PathBuf>,
        data_dir: impl Into<PathBuf>,
        verifier: PackVerifier,
    ) -> Result<Self, PackError> {
        let manager = Self::new(bundled_dir, data_dir, verifier)?;
        manager.apply_loaded_to_stores()?;
        Ok(manager)
    }

    /// Seed the live stores from the active verified payloads.
    pub fn apply_loaded_to_stores(&self) -> Result<(), PackError> {
        for (_, verified) in self.loaded_packs()? {
            Self::sync_store(&verified)?;
        }
        Ok(())
    }

    /// Push one verified payload into its live domain store.
    fn sync_store(verified: &VerifiedPack) -> Result<(), PackError> {
        match verified.manifest.pack_id {
            PackId::Quran => {
                let surahs = crate::quran::surahs_from_payload(&verified.payload)
                    .map_err(|error| PackError::Domain(format!("quran: {error}")))?;
                crate::quran::reload_surahs(surahs);
            }
            PackId::Cities => {
                let cities = crate::city::cities_from_payload(&verified.payload)
                    .map_err(|error| PackError::Domain(format!("cities: {error}")))?;
                crate::city::reload_cities(cities);
            }
            PackId::DailyHijri => {
                let data = crate::hijri_events::daily_hijri_from_payload(&verified.payload)
                    .map_err(|error| PackError::Domain(format!("daily-hijri: {error}")))?;
                crate::hijri_events::reload_daily_hijri(data);
            }
        }
        Ok(())
    }

    /// Install a pack and immediately reload its live domain store.
    pub fn install_pack_live(
        &self,
        path: impl AsRef<Path>,
    ) -> Result<(PackStatus, VerifiedPack), PackError> {
        self.install_pack_inner(path.as_ref(), true)
    }

    /// Roll back a pack and immediately reload its live domain store.
    pub fn rollback_pack_live(&self, id: PackId) -> Result<(PackStatus, VerifiedPack), PackError> {
        self.rollback_pack_inner(id, true)
    }

    /// Reset a pack to the bundled baseline and reload its live domain store.
    pub fn reset_pack_live(&self, id: PackId) -> Result<(PackStatus, VerifiedPack), PackError> {
        self.reset_pack_inner(id, true)
    }

    /// Statuses for all pack types in stable `quran`, `cities`, `daily_hijri` order.
    pub fn list_statuses(&self) -> Result<Vec<PackStatus>, PackError> {
        let store = self.internal_lock()?;
        Ok(vec![
            status(&store.quran, PackId::Quran),
            status(&store.cities, PackId::Cities),
            status(&store.daily_hijri, PackId::DailyHijri),
        ])
    }

    /// Verify and summarize an importable pack without changing any state.
    pub fn inspect_pack(&self, path: impl AsRef<Path>) -> Result<PackInspection, PackError> {
        let bytes = read_pack_file(path.as_ref())?;
        let verified = self.verifier.verify(&bytes)?;
        let store = self.internal_lock()?;
        let current = store.pack(verified.manifest.pack_id);
        let current_active_version = current.active.manifest.version.clone();
        let is_upgrade = compare_versions(&verified.manifest.version, &current_active_version)
            == Ordering::Greater;
        Ok(PackInspection {
            pack_id: verified.manifest.pack_id,
            version: verified.manifest.version.clone(),
            created_at: verified.manifest.created_at.clone(),
            payload_bytes: verified.manifest.payload_bytes,
            payload_sha256: verified.manifest.payload_sha256.clone(),
            license: verified.manifest.license.clone(),
            min_app_version: verified.manifest.min_app_version.clone(),
            current_active_version,
            is_upgrade,
        })
    }

    /// Atomically install a strictly newer pack, rotating the installed active
    /// into `previous` and returning the new status and verified payload.
    pub fn install_pack(
        &self,
        path: impl AsRef<Path>,
    ) -> Result<(PackStatus, VerifiedPack), PackError> {
        self.install_pack_inner(path.as_ref(), false)
    }

    fn install_pack_inner(
        &self,
        path: &Path,
        sync_live: bool,
    ) -> Result<(PackStatus, VerifiedPack), PackError> {
        let _guard = process_lock()?;
        let bytes = read_pack_file(path)?;
        let verified = self.verifier.verify(&bytes)?;
        let id = verified.manifest.pack_id;
        let mut store = self.internal_lock()?;
        let current = store.pack(id);

        let active_version = current.active.manifest.version.clone();
        if compare_versions(&verified.manifest.version, &active_version) != Ordering::Greater {
            return Err(PackError::Downgrade {
                requested: verified.manifest.version,
                active: active_version,
            });
        }

        let rotated = if current.active_source == PackSource::Installed {
            Some((current.active.clone(), current.active_bytes.clone()))
        } else {
            None
        };
        let next = LoadedPack {
            bundled: current.bundled.clone(),
            bundled_bytes: current.bundled_bytes.clone(),
            active: verified.clone(),
            active_source: PackSource::Installed,
            active_bytes: bytes.clone(),
            previous: rotated.as_ref().map(|entry| entry.0.clone()),
            previous_bytes: rotated.map(|entry| entry.1),
            recovery_notice: None,
        };

        let dir = self.pack_dir(id);
        apply_changes(&[
            entry_change(dir.join(PREVIOUS_FILE), next.previous_bytes.clone()),
            Change::Write(dir.join(ACTIVE_FILE), bytes),
            Change::Write(dir.join(STATE_FILE), state_bytes(&next)?),
        ])?;
        if sync_live {
            Self::sync_store(&verified)?;
        }
        *store.pack_mut(id) = next;
        Ok((status(store.pack(id), id), store.pack(id).active.clone()))
    }

    /// Switch the installed active back to `previous`. A successful rollback
    /// swaps the two, so the former active stays one step away.
    pub fn rollback_pack(&self, id: PackId) -> Result<(PackStatus, VerifiedPack), PackError> {
        self.rollback_pack_inner(id, false)
    }

    fn rollback_pack_inner(
        &self,
        id: PackId,
        sync_live: bool,
    ) -> Result<(PackStatus, VerifiedPack), PackError> {
        let _guard = process_lock()?;
        let mut store = self.internal_lock()?;
        let current = store.pack(id);
        let previous = current
            .previous
            .as_ref()
            .zip(current.previous_bytes.as_ref())
            .map(|(pack, bytes)| (pack.clone(), bytes.clone()))
            .ok_or(PackError::NoPrevious(id))?;

        // If the active pack is the bundled baseline there is nothing installed
        // to keep as the new previous entry.
        let rotated = if current.active_source == PackSource::Installed {
            Some((current.active.clone(), current.active_bytes.clone()))
        } else {
            None
        };
        let next = LoadedPack {
            bundled: current.bundled.clone(),
            bundled_bytes: current.bundled_bytes.clone(),
            active: previous.0.clone(),
            active_source: PackSource::Installed,
            active_bytes: previous.1.clone(),
            previous: rotated.as_ref().map(|entry| entry.0.clone()),
            previous_bytes: rotated.map(|entry| entry.1),
            recovery_notice: None,
        };

        let dir = self.pack_dir(id);
        apply_changes(&[
            Change::Write(dir.join(ACTIVE_FILE), previous.1),
            entry_change(dir.join(PREVIOUS_FILE), next.previous_bytes.clone()),
            Change::Write(dir.join(STATE_FILE), state_bytes(&next)?),
        ])?;
        if sync_live {
            Self::sync_store(&previous.0)?;
        }
        *store.pack_mut(id) = next;
        Ok((status(store.pack(id), id), store.pack(id).active.clone()))
    }

    /// Clear installed overrides and re-activate the verified bundled baseline.
    pub fn reset_pack(&self, id: PackId) -> Result<(PackStatus, VerifiedPack), PackError> {
        self.reset_pack_inner(id, false)
    }

    fn reset_pack_inner(
        &self,
        id: PackId,
        sync_live: bool,
    ) -> Result<(PackStatus, VerifiedPack), PackError> {
        let _guard = process_lock()?;
        let mut store = self.internal_lock()?;
        let current = store.pack(id);
        let next = LoadedPack {
            bundled: current.bundled.clone(),
            bundled_bytes: current.bundled_bytes.clone(),
            active: current.bundled.clone(),
            active_source: PackSource::Bundled,
            active_bytes: current.bundled_bytes.clone(),
            previous: None,
            previous_bytes: None,
            recovery_notice: None,
        };

        let dir = self.pack_dir(id);
        apply_changes(&[
            Change::Remove(dir.join(ACTIVE_FILE)),
            Change::Remove(dir.join(PREVIOUS_FILE)),
            Change::Write(dir.join(STATE_FILE), state_bytes(&next)?),
        ])?;
        if sync_live {
            Self::sync_store(&next.active)?;
        }
        *store.pack_mut(id) = next;
        Ok((status(store.pack(id), id), store.pack(id).active.clone()))
    }

    fn pack_dir(&self, id: PackId) -> PathBuf {
        self.data_dir.join(CONTENT_PACKS_DIR).join(id.to_string())
    }

    fn internal_lock(&self) -> Result<MutexGuard<'_, PackStore>, PackError> {
        self.state
            .lock()
            .map_err(|_| PackError::Busy("in-memory pack state is poisoned".to_owned()))
    }
}

fn status(pack: &LoadedPack, id: PackId) -> PackStatus {
    PackStatus {
        pack_id: id,
        active_version: pack.active.manifest.version.clone(),
        active_source: pack.active_source,
        bundled_version: pack.bundled.manifest.version.clone(),
        previous_version: pack
            .previous
            .as_ref()
            .map(|pack| pack.manifest.version.clone()),
        can_rollback: pack.previous.is_some(),
        can_reset: pack.active_source == PackSource::Installed || pack.previous.is_some(),
        recovery_notice: pack.recovery_notice.clone(),
        active_created_at: pack.active.manifest.created_at.clone(),
        active_license: pack.active.manifest.license.clone(),
    }
}

/// Load one pack type, preferring the installed active, then previous, then
/// the bundled baseline. Candidate files are always re-verified from disk.
fn load_pack(
    id: PackId,
    bundled_dir: &Path,
    data_dir: &Path,
    verifier: &PackVerifier,
) -> Result<LoadedPack, PackError> {
    let bundled_path = bundled_dir.join(format!("{id}.rafiqpack"));
    let bundled_bytes = read_pack_file(&bundled_path).map_err(|error| {
        PackError::BundledUnavailable(format!("{}: {error}", bundled_path.display()))
    })?;
    let bundled = verifier.verify(&bundled_bytes).map_err(|error| {
        PackError::BundledUnavailable(format!("{}: {error}", bundled_path.display()))
    })?;
    if bundled.manifest.pack_id != id {
        return Err(PackError::BundledUnavailable(format!(
            "{} carries pack id {}, expected {id}",
            bundled_path.display(),
            bundled.manifest.pack_id
        )));
    }

    let pack_dir = data_dir.join(CONTENT_PACKS_DIR).join(id.to_string());
    let state = read_state(&pack_dir);
    let failed_version = state
        .as_ref()
        .and_then(|state| state.active.as_ref())
        .map(|active| active.version.clone());

    let active_raw = read_optional_pack_file(&pack_dir.join(ACTIVE_FILE))?;
    let previous_raw = read_optional_pack_file(&pack_dir.join(PREVIOUS_FILE))?;
    let active_candidate = active_raw
        .as_deref()
        .and_then(|bytes| verified_as(bytes, id, verifier));
    let previous_candidate = previous_raw
        .as_deref()
        .and_then(|bytes| verified_as(bytes, id, verifier));

    let (active, active_source, active_bytes, previous, previous_bytes, recovery_notice) =
        if let Some(active) = active_candidate {
            (
                active,
                PackSource::Installed,
                active_raw.expect("a verified candidate has bytes"),
                previous_candidate,
                previous_raw,
                None,
            )
        } else if let Some(previous) = previous_candidate {
            let reason = if active_raw.is_some() {
                "the active installed pack failed signature, checksum or domain verification"
            } else {
                "the active installed pack is missing"
            };
            let notice = RecoveryNotice {
                pack_id: id,
                reason: reason.to_owned(),
                failed_source: PackSource::Installed,
                failed_version,
                fallback_source: PackSource::Installed,
                fallback_version: previous.manifest.version.clone(),
                detected_at: Utc::now().to_rfc3339(),
            };
            (
                previous.clone(),
                PackSource::Installed,
                previous_raw.expect("a verified candidate has bytes"),
                None,
                None,
                Some(notice),
            )
        } else {
            let notice =
                if active_raw.is_some() || previous_raw.is_some() || failed_version.is_some() {
                    let reason = if active_raw.is_some() || previous_raw.is_some() {
                        "no valid installed pack was found"
                    } else {
                        "the active installed pack is missing"
                    };
                    Some(RecoveryNotice {
                        pack_id: id,
                        reason: reason.to_owned(),
                        failed_source: PackSource::Installed,
                        failed_version,
                        fallback_source: PackSource::Bundled,
                        fallback_version: bundled.manifest.version.clone(),
                        detected_at: Utc::now().to_rfc3339(),
                    })
                } else {
                    None
                };
            (
                bundled.clone(),
                PackSource::Bundled,
                bundled_bytes.clone(),
                None,
                None,
                notice,
            )
        };

    Ok(LoadedPack {
        bundled,
        bundled_bytes,
        active,
        active_source,
        active_bytes,
        previous,
        previous_bytes,
        recovery_notice,
    })
}

fn verified_as(bytes: &[u8], id: PackId, verifier: &PackVerifier) -> Option<VerifiedPack> {
    match verifier.verify(bytes) {
        Ok(pack) if pack.manifest.pack_id == id => Some(pack),
        _ => None,
    }
}

fn read_state(dir: &Path) -> Option<PackStateFile> {
    let bytes = fs::read(dir.join(STATE_FILE)).ok()?;
    let state: PackStateFile = serde_json::from_slice(&bytes).ok()?;
    (state.format_version == FORMAT_VERSION).then_some(state)
}

fn state_bytes(pack: &LoadedPack) -> Result<Vec<u8>, PackError> {
    let record = |pack: &VerifiedPack| InstalledRecord {
        version: pack.manifest.version.clone(),
        created_at: pack.manifest.created_at.clone(),
        license: pack.manifest.license.clone(),
    };
    let state = PackStateFile {
        format_version: FORMAT_VERSION,
        active: (pack.active_source == PackSource::Installed).then(|| record(&pack.active)),
        previous: pack.previous.as_ref().map(record),
    };
    serde_json::to_vec_pretty(&state).map_err(|error| PackError::State(error.to_string()))
}

/// A pack file change, committed through [`apply_changes`].
enum Change {
    Write(PathBuf, Vec<u8>),
    Remove(PathBuf),
}

impl Change {
    fn path(&self) -> &Path {
        match self {
            Self::Write(path, _) | Self::Remove(path) => path,
        }
    }
}

fn entry_change(path: PathBuf, bytes: Option<Vec<u8>>) -> Change {
    match bytes {
        Some(bytes) => Change::Write(path, bytes),
        None => Change::Remove(path),
    }
}

/// Commit all changes or restore every original file in reverse order.
fn apply_changes(changes: &[Change]) -> Result<(), PackError> {
    let mut originals = Vec::with_capacity(changes.len());
    for change in changes {
        originals.push((
            change.path().to_path_buf(),
            read_optional_raw(change.path())?,
        ));
    }

    for (index, change) in changes.iter().enumerate() {
        let outcome = match change {
            Change::Write(path, bytes) => write_atomic(path, bytes),
            Change::Remove(path) => remove_if_exists(path),
        };
        if let Err(error) = outcome {
            for (path, original) in originals[..=index].iter().rev() {
                let restored = match original {
                    Some(bytes) => write_atomic(path, bytes),
                    None => remove_if_exists(path),
                };
                if let Err(rollback_error) = restored {
                    return Err(PackError::Io(format!(
                        "{error}; rollback of {} also failed: {rollback_error}",
                        path.display()
                    )));
                }
            }
            return Err(error);
        }
    }
    Ok(())
}

/// Write to a sibling temp file, move the destination aside, then rename the
/// temp into place. `std::fs::rename` cannot replace an existing file on
/// Windows, so the explicit `.old` step keeps the swap atomic on every OS.
fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), PackError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| io_error(parent, error))?;
    }
    let fresh = sibling(path, "new");
    fs::write(&fresh, bytes).map_err(|error| io_error(&fresh, error))?;

    let backup = sibling(path, "old");
    let had_target = match fs::symlink_metadata(path) {
        Ok(_) => true,
        Err(error) if error.kind() == io::ErrorKind::NotFound => false,
        Err(error) => return Err(io_error(path, error)),
    };
    if had_target {
        let _ = fs::remove_file(&backup);
        fs::rename(path, &backup).map_err(|error| io_error(path, error))?;
    }
    if let Err(error) = fs::rename(&fresh, path) {
        if had_target {
            let _ = fs::rename(&backup, path);
        }
        let _ = fs::remove_file(&fresh);
        return Err(io_error(path, error));
    }
    let _ = fs::remove_file(&backup);
    Ok(())
}

fn sibling(path: &Path, tag: &str) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let unique = TEMP_SEQUENCE.fetch_add(1, AtomicOrdering::Relaxed);
    let mut name = path.as_os_str().to_os_string();
    name.push(format!(".{tag}-{stamp}-{unique}"));
    PathBuf::from(name)
}

fn read_optional_raw(path: &Path) -> Result<Option<Vec<u8>>, PackError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() && !metadata.file_type().is_symlink() => fs::read(path)
            .map(Some)
            .map_err(|error| io_error(path, error)),
        Ok(_) => Err(PackError::Io(format!(
            "{} is not a regular file",
            path.display()
        ))),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(io_error(path, error)),
    }
}

fn remove_if_exists(path: &Path) -> Result<(), PackError> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(io_error(path, error)),
    }
}

fn read_pack_file(path: &Path) -> Result<Vec<u8>, PackError> {
    let metadata = fs::symlink_metadata(path).map_err(|error| io_error(path, error))?;
    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Err(PackError::Io(format!(
            "{} is not a regular file",
            path.display()
        )));
    }
    if metadata.len() > MAX_PACK_FILE_BYTES {
        return Err(PackError::Io(format!(
            "{} is larger than the {MAX_PACK_FILE_BYTES}-byte pack file limit",
            path.display()
        )));
    }
    let bytes = fs::read(path).map_err(|error| io_error(path, error))?;
    if bytes.len() as u64 > MAX_PACK_FILE_BYTES {
        return Err(PackError::Io(format!(
            "{} is larger than the {MAX_PACK_FILE_BYTES}-byte pack file limit",
            path.display()
        )));
    }
    Ok(bytes)
}

/// A missing, unreadable or tampered installed pack is not fatal: it is simply
/// treated as an absent candidate so startup can fall back (FR-9).
fn read_optional_pack_file(path: &Path) -> Result<Option<Vec<u8>>, PackError> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(io_error(path, error)),
    };
    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Ok(None);
    }
    if metadata.len() > MAX_PACK_FILE_BYTES {
        return Ok(None);
    }
    fs::read(path)
        .map(Some)
        .map_err(|error| io_error(path, error))
}

fn process_lock() -> Result<MutexGuard<'static, ()>, PackError> {
    PACK_LOCK
        .lock()
        .map_err(|_| PackError::Busy("the content-pack operation lock is poisoned".to_owned()))
}

fn io_error(path: &Path, error: io::Error) -> PackError {
    PackError::Io(format!("{}: {error}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    const MANAGER_KEY: &str = include_str!("fixtures/manager.pub");
    const QURAN_100: &[u8] = include_bytes!("fixtures/manager-quran-1.0.0.rafiqpack");
    const QURAN_110: &[u8] = include_bytes!("fixtures/manager-quran-1.1.0.rafiqpack");
    const QURAN_120: &[u8] = include_bytes!("fixtures/manager-quran-1.2.0.rafiqpack");
    const CITIES_100: &[u8] = include_bytes!("fixtures/manager-cities-1.0.0.rafiqpack");
    const CITIES_110: &[u8] = include_bytes!("fixtures/manager-cities-1.1.0.rafiqpack");
    const DAILY_HIJRI_100: &[u8] = include_bytes!("fixtures/manager-daily-hijri-1.0.0.rafiqpack");
    const LIVE_QURAN_110: &[u8] = include_bytes!("fixtures/live-quran-1.1.0.rafiqpack");
    const LIVE_CITIES_110: &[u8] = include_bytes!("fixtures/live-cities-1.1.0.rafiqpack");
    const LIVE_DAILY_HIJRI_110: &[u8] = include_bytes!("fixtures/live-daily-hijri-1.1.0.rafiqpack");
    const BASELINE_QURAN: &[u8] =
        include_bytes!("../../../../src-tauri/assets/packs/quran.rafiqpack");
    const BASELINE_CITIES: &[u8] =
        include_bytes!("../../../../src-tauri/assets/packs/cities.rafiqpack");
    const BASELINE_DAILY_HIJRI: &[u8] =
        include_bytes!("../../../../src-tauri/assets/packs/daily-hijri.rafiqpack");

    fn temp_root(tag: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let unique = TEMP_SEQUENCE.fetch_add(1, AtomicOrdering::Relaxed);
        let root = std::env::temp_dir().join(format!("rafiq-pack-manager-{tag}-{stamp}-{unique}"));
        fs::create_dir_all(root.join("bundled")).unwrap();
        root
    }

    fn manager(root: &Path) -> PackManager {
        fs::write(root.join("bundled").join("quran.rafiqpack"), QURAN_100).unwrap();
        fs::write(root.join("bundled").join("cities.rafiqpack"), CITIES_100).unwrap();
        fs::write(
            root.join("bundled").join("daily-hijri.rafiqpack"),
            DAILY_HIJRI_100,
        )
        .unwrap();
        PackManager::new(
            root.join("bundled"),
            root.join("data"),
            PackVerifier::new(MANAGER_KEY.trim()).unwrap(),
        )
        .unwrap()
    }

    fn import(root: &Path, bytes: &[u8]) -> PathBuf {
        let dir = root.join("imports");
        fs::create_dir_all(&dir).unwrap();
        let unique = TEMP_SEQUENCE.fetch_add(1, AtomicOrdering::Relaxed);
        let path = dir.join(format!("candidate-{unique}.rafiqpack"));
        fs::write(&path, bytes).unwrap();
        path
    }

    fn quran_status(manager: &PackManager) -> PackStatus {
        manager
            .list_statuses()
            .unwrap()
            .into_iter()
            .find(|status| status.pack_id == PackId::Quran)
            .unwrap()
    }

    fn pack_dir(root: &Path) -> PathBuf {
        root.join("data").join(CONTENT_PACKS_DIR).join("quran")
    }

    fn read_state_file(root: &Path) -> PackStateFile {
        let bytes = fs::read(pack_dir(root).join(STATE_FILE)).unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[test]
    fn install_advances_version_and_rotates_previous() {
        let root = temp_root("install");
        let manager = manager(&root);

        let initial = quran_status(&manager);
        assert_eq!(initial.active_version, "1.0.0");
        assert_eq!(initial.active_source, PackSource::Bundled);
        assert_eq!(initial.bundled_version, "1.0.0");
        assert!(!initial.can_rollback);
        assert!(!initial.can_reset);

        let inspection = manager.inspect_pack(import(&root, QURAN_110)).unwrap();
        assert_eq!(inspection.pack_id, PackId::Quran);
        assert_eq!(inspection.version, "1.1.0");
        assert!(inspection.is_upgrade);
        assert_eq!(inspection.current_active_version, "1.0.0");
        assert!(inspection.payload_bytes > 0);

        let (status, verified) = manager.install_pack(import(&root, QURAN_110)).unwrap();
        assert_eq!(status.active_version, "1.1.0");
        assert_eq!(status.active_source, PackSource::Installed);
        assert_eq!(status.previous_version, None);
        assert!(status.can_reset);
        assert!(!status.can_rollback);
        assert_eq!(verified.manifest.version, "1.1.0");

        let cities = manager
            .list_statuses()
            .unwrap()
            .into_iter()
            .find(|status| status.pack_id == PackId::Cities)
            .unwrap();
        assert_eq!(cities.active_version, "1.0.0");
        assert_eq!(cities.active_source, PackSource::Bundled);

        let (status, _) = manager.install_pack(import(&root, QURAN_120)).unwrap();
        assert_eq!(status.active_version, "1.2.0");
        assert_eq!(status.previous_version.as_deref(), Some("1.1.0"));
        assert!(status.can_rollback);

        let dir = pack_dir(&root);
        assert_eq!(fs::read(dir.join(ACTIVE_FILE)).unwrap(), QURAN_120);
        assert_eq!(fs::read(dir.join(PREVIOUS_FILE)).unwrap(), QURAN_110);
        let state = read_state_file(&root);
        assert_eq!(state.active.unwrap().version, "1.2.0");
        assert_eq!(state.previous.unwrap().version, "1.1.0");

        let loaded = manager.loaded_packs().unwrap();
        assert_eq!(loaded.len(), 3);
        assert_eq!(loaded[2].0.pack_id, PackId::DailyHijri);
        assert_eq!(loaded[0].0.active_version, "1.2.0");
        assert_eq!(
            loaded[0].1.payload.len() as u64,
            loaded[0].1.manifest.payload_bytes
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn downgrade_is_rejected_and_active_is_unchanged() {
        let root = temp_root("downgrade");
        let manager = manager(&root);
        manager.install_pack(import(&root, QURAN_120)).unwrap();
        let active_path = pack_dir(&root).join(ACTIVE_FILE);
        let before = fs::read(&active_path).unwrap();

        for candidate in [QURAN_100, QURAN_110, QURAN_120] {
            let error = manager.install_pack(import(&root, candidate)).unwrap_err();
            assert!(matches!(error, PackError::Downgrade { .. }), "{error}");
            assert!(error.to_string().contains("rollback or reset"));
        }
        assert!(
            !manager
                .inspect_pack(import(&root, QURAN_110))
                .unwrap()
                .is_upgrade
        );
        assert_eq!(fs::read(&active_path).unwrap(), before);
        assert_eq!(quran_status(&manager).active_version, "1.2.0");
        assert_eq!(quran_status(&manager).previous_version, None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rollback_restores_previous_and_can_be_repeated() {
        let root = temp_root("rollback");
        let manager = manager(&root);
        manager.install_pack(import(&root, QURAN_110)).unwrap();
        manager.install_pack(import(&root, QURAN_120)).unwrap();

        let (status, verified) = manager.rollback_pack(PackId::Quran).unwrap();
        assert_eq!(status.active_version, "1.1.0");
        assert_eq!(status.previous_version.as_deref(), Some("1.2.0"));
        assert_eq!(verified.manifest.version, "1.1.0");
        assert_eq!(
            fs::read(pack_dir(&root).join(ACTIVE_FILE)).unwrap(),
            QURAN_110
        );
        assert_eq!(
            fs::read(pack_dir(&root).join(PREVIOUS_FILE)).unwrap(),
            QURAN_120
        );

        let (status, _) = manager.rollback_pack(PackId::Quran).unwrap();
        assert_eq!(status.active_version, "1.2.0");
        assert_eq!(status.previous_version.as_deref(), Some("1.1.0"));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rollback_without_previous_is_a_clean_error() {
        let root = temp_root("no-previous");
        let manager = manager(&root);
        let error = manager.rollback_pack(PackId::Quran).unwrap_err();
        assert_eq!(error, PackError::NoPrevious(PackId::Quran));
        assert_eq!(quran_status(&manager).active_version, "1.0.0");
        assert!(!pack_dir(&root).join(ACTIVE_FILE).exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn reset_clears_installed_overrides_and_restores_bundled() {
        let root = temp_root("reset");
        let manager = manager(&root);
        manager.install_pack(import(&root, QURAN_110)).unwrap();
        manager.install_pack(import(&root, QURAN_120)).unwrap();

        let (status, verified) = manager.reset_pack(PackId::Quran).unwrap();
        assert_eq!(status.active_version, "1.0.0");
        assert_eq!(status.active_source, PackSource::Bundled);
        assert_eq!(status.bundled_version, "1.0.0");
        assert_eq!(status.previous_version, None);
        assert!(!status.can_rollback);
        assert!(!status.can_reset);
        assert!(status.recovery_notice.is_none());
        assert_eq!(verified.manifest.version, "1.0.0");

        let dir = pack_dir(&root);
        assert!(!dir.join(ACTIVE_FILE).exists());
        assert!(!dir.join(PREVIOUS_FILE).exists());
        let state = read_state_file(&root);
        assert!(state.active.is_none());
        assert!(state.previous.is_none());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn startup_falls_back_to_previous_when_active_is_corrupt() {
        let root = temp_root("recover-previous");
        {
            let manager = manager(&root);
            manager.install_pack(import(&root, QURAN_110)).unwrap();
            manager.install_pack(import(&root, QURAN_120)).unwrap();
        }
        fs::write(pack_dir(&root).join(ACTIVE_FILE), b"not a pack").unwrap();

        let manager = manager(&root);
        let status = quran_status(&manager);
        assert_eq!(status.active_version, "1.1.0");
        assert_eq!(status.active_source, PackSource::Installed);
        assert_eq!(status.previous_version, None);
        assert_eq!(
            status.recovery_notice.as_ref().unwrap().fallback_version,
            "1.1.0"
        );
        assert_eq!(
            status.recovery_notice.as_ref().unwrap().fallback_source,
            PackSource::Installed
        );
        assert!(status
            .recovery_notice
            .as_ref()
            .unwrap()
            .reason
            .contains("verification"));
        assert_eq!(
            manager.loaded_packs().unwrap()[0].1.manifest.version,
            "1.1.0"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn startup_falls_back_to_bundled_when_installed_packs_are_invalid() {
        let root = temp_root("recover-bundled");
        {
            let manager = manager(&root);
            manager.install_pack(import(&root, QURAN_110)).unwrap();
        }
        fs::write(pack_dir(&root).join(ACTIVE_FILE), b"tampered").unwrap();
        fs::write(pack_dir(&root).join(PREVIOUS_FILE), b"tampered").unwrap();

        let manager = manager(&root);
        let status = quran_status(&manager);
        assert_eq!(status.active_version, "1.0.0");
        assert_eq!(status.active_source, PackSource::Bundled);
        assert!(!status.can_rollback);
        let notice = status.recovery_notice.unwrap();
        assert_eq!(notice.fallback_source, PackSource::Bundled);
        assert_eq!(notice.fallback_version, "1.0.0");
        assert_eq!(notice.failed_version.as_deref(), Some("1.1.0"));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn invalid_import_never_mutates_the_active_pack() {
        let root = temp_root("invalid-import");
        let manager = manager(&root);
        let path = import(&root, b"definitely not a zip archive");
        assert!(manager.inspect_pack(&path).is_err());
        assert!(manager.install_pack(&path).is_err());
        assert_eq!(quran_status(&manager).active_version, "1.0.0");
        assert!(!pack_dir(&root).join(ACTIVE_FILE).exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn installed_state_survives_a_restart() {
        let root = temp_root("restart");
        {
            let manager = manager(&root);
            manager.install_pack(import(&root, QURAN_110)).unwrap();
        }
        {
            let manager = manager(&root);
            assert_eq!(quran_status(&manager).active_version, "1.1.0");
            manager.install_pack(import(&root, QURAN_120)).unwrap();
        }
        let manager = manager(&root);
        let status = quran_status(&manager);
        assert_eq!(status.active_version, "1.2.0");
        assert_eq!(status.previous_version.as_deref(), Some("1.1.0"));
        assert!(status.recovery_notice.is_none());
        assert_eq!(
            manager
                .inspect_pack(import(&root, CITIES_110))
                .unwrap()
                .pack_id,
            PackId::Cities
        );
        let _ = fs::remove_dir_all(&root);
    }

    /// The upgrade fixtures carry the same domain payload as the baseline, so
    /// parallel tests always see baseline data. Only the `Arc` identity and the
    /// active version change, which is what proves live reload here.
    #[test]
    fn pack_changes_reload_live_domain_stores() {
        let root = temp_root("live");
        let bundled = root.join("bundled");
        fs::create_dir_all(&bundled).unwrap();
        fs::write(bundled.join("quran.rafiqpack"), BASELINE_QURAN).unwrap();
        fs::write(bundled.join("cities.rafiqpack"), BASELINE_CITIES).unwrap();
        fs::write(bundled.join("daily-hijri.rafiqpack"), BASELINE_DAILY_HIJRI).unwrap();

        let quran_dir = root.join("data").join(CONTENT_PACKS_DIR).join("quran");
        fs::create_dir_all(&quran_dir).unwrap();
        fs::write(quran_dir.join(ACTIVE_FILE), LIVE_QURAN_110).unwrap();
        fs::write(quran_dir.join(PREVIOUS_FILE), BASELINE_QURAN).unwrap();
        let cities_dir = root.join("data").join(CONTENT_PACKS_DIR).join("cities");
        fs::create_dir_all(&cities_dir).unwrap();
        fs::write(cities_dir.join(ACTIVE_FILE), LIVE_CITIES_110).unwrap();
        fs::write(cities_dir.join(PREVIOUS_FILE), BASELINE_CITIES).unwrap();
        let daily_hijri_dir = root
            .join("data")
            .join(CONTENT_PACKS_DIR)
            .join("daily-hijri");
        fs::create_dir_all(&daily_hijri_dir).unwrap();
        fs::write(daily_hijri_dir.join(ACTIVE_FILE), LIVE_DAILY_HIJRI_110).unwrap();
        fs::write(daily_hijri_dir.join(PREVIOUS_FILE), BASELINE_DAILY_HIJRI).unwrap();

        let manager = PackManager::new_and_sync_stores(
            bundled,
            root.join("data"),
            PackVerifier::embedded().unwrap(),
        )
        .unwrap();
        assert_eq!(quran_status(&manager).active_version, "1.1.0");
        assert!(quran_status(&manager).can_rollback);

        let initial_quran = crate::quran::all_surahs();
        let initial_cities = crate::city::all_cities();
        let initial_hadiths_ptr = crate::daily::all_hadiths().as_ptr();
        assert_eq!(initial_quran.len(), 114);
        assert!(!initial_cities.is_empty());

        manager.rollback_pack_live(PackId::Quran).unwrap();
        let rolled_back = crate::quran::all_surahs();
        assert!(!Arc::ptr_eq(&initial_quran, &rolled_back));
        assert_eq!(quran_status(&manager).active_version, "1.0.0");

        manager
            .install_pack_live(import(&root, LIVE_QURAN_110))
            .unwrap();
        let installed = crate::quran::all_surahs();
        assert!(!Arc::ptr_eq(&rolled_back, &installed));
        assert_eq!(quran_status(&manager).active_version, "1.1.0");

        manager.reset_pack_live(PackId::Quran).unwrap();
        let reset = crate::quran::all_surahs();
        assert!(!Arc::ptr_eq(&installed, &reset));
        assert_eq!(quran_status(&manager).active_version, "1.0.0");

        manager.reset_pack_live(PackId::Cities).unwrap();
        let cities_reset = crate::city::all_cities();
        assert!(!Arc::ptr_eq(&initial_cities, &cities_reset));
        assert_eq!(cities_reset.len(), initial_cities.len());
        assert_eq!(manager.list_statuses().unwrap()[1].active_version, "1.0.0");

        manager.reset_pack_live(PackId::DailyHijri).unwrap();
        assert_ne!(initial_hadiths_ptr, crate::daily::all_hadiths().as_ptr());
        assert_eq!(crate::daily::all_hadiths().len(), 40);
        assert_eq!(crate::hijri_events::all_event_defs().len(), 8);
        let daily_status = &manager.list_statuses().unwrap()[2];
        assert_eq!(daily_status.pack_id, PackId::DailyHijri);
        assert_eq!(daily_status.active_version, "1.0.0");

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn startup_reports_recovery_when_installed_active_file_is_missing() {
        let root = temp_root("missing-active");
        let mgr = manager(&root);
        mgr.install_pack(import(&root, QURAN_110)).unwrap();
        drop(mgr);

        fs::remove_file(pack_dir(&root).join(ACTIVE_FILE)).unwrap();

        let restarted = PackManager::new(
            root.join("bundled"),
            root.join("data"),
            PackVerifier::new(MANAGER_KEY.trim()).unwrap(),
        )
        .unwrap();
        let quran = quran_status(&restarted);
        assert_eq!(quran.active_source, PackSource::Bundled);
        assert_eq!(quran.active_version, "1.0.0");
        let notice = quran
            .recovery_notice
            .expect("missing active pack must record a recovery notice");
        assert_eq!(notice.failed_version.as_deref(), Some("1.1.0"));
        assert_eq!(notice.fallback_source, PackSource::Bundled);
        assert_eq!(notice.fallback_version, "1.0.0");

        let _ = fs::remove_dir_all(&root);
    }
}
