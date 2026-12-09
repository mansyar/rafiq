//! Regression test for the installed-app startup panic (Phase 2 smoke):
//! `PackManager::new` must seed the live Quran store from the active Quran
//! payload before loading daily-hijri, whose ayahs are validated against
//! that store. In production the store starts empty, so pre-fix the bundled
//! daily-hijri pack failed with "ayah daily-001 (1:1) does not resolve
//! against the Quran".
//!
//! This lives in its own binary/process on purpose: resetting the global
//! Quran store to an explicit empty snapshot (which also blocks the
//! test-only workspace fallback in `all_surahs`) would race with parallel
//! unit tests that read the same global store.

use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use rafiq_core::packs::{PackId, PackManager, PackSource, PackVerifier};
use rafiq_core::quran::{all_surahs, reload_surahs, Surah};

const MANAGER_KEY: &str = include_str!("../src/packs/fixtures/manager.pub");
const QURAN_100: &[u8] = include_bytes!("../src/packs/fixtures/manager-quran-1.0.0.rafiqpack");
const CITIES_100: &[u8] = include_bytes!("../src/packs/fixtures/manager-cities-1.0.0.rafiqpack");
const DAILY_HIJRI_100: &[u8] =
    include_bytes!("../src/packs/fixtures/manager-daily-hijri-1.0.0.rafiqpack");

fn temp_root(tag: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    std::env::temp_dir().join(format!("rafiq-{tag}-{}-{nanos}", std::process::id()))
}

#[test]
fn new_seeds_quran_before_validating_daily_hijri() {
    let root = temp_root("seed-before-daily");
    let bundled = root.join("bundled");
    fs::create_dir_all(&bundled).unwrap();
    fs::write(bundled.join("quran.rafiqpack"), QURAN_100).unwrap();
    fs::write(bundled.join("cities.rafiqpack"), CITIES_100).unwrap();
    fs::write(bundled.join("daily-hijri.rafiqpack"), DAILY_HIJRI_100).unwrap();
    let verifier = PackVerifier::new(MANAGER_KEY.trim()).unwrap();

    // Production cold start: explicit empty snapshot (blocks workspace fallback).
    reload_surahs(Arc::from(Vec::<Surah>::new()));
    assert!(all_surahs().is_empty());

    let result = PackManager::new(bundled, root.join("data"), verifier);
    let seeded_len = all_surahs().len();

    let manager = result.expect("construction must succeed with an initially empty Quran store");
    assert_eq!(seeded_len, 114);
    assert_eq!(all_surahs().len(), 114);
    let daily = &manager.list_statuses().unwrap()[2];
    assert_eq!(daily.pack_id, PackId::DailyHijri);
    assert_eq!(daily.active_version, "1.0.0");
    assert_eq!(daily.active_source, PackSource::Bundled);

    let _ = fs::remove_dir_all(&root);
}
