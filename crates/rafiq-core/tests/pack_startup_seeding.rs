//! Regression test for the installed-app startup panic (Phase 2 smoke):
//! `PackManager::new` must seed the live Quran store from the active Quran
//! payload before loading daily-hijri, whose ayahs are validated against
//! that store. In production the store starts empty, so pre-fix the bundled
//! daily-hijri pack failed with "ayah daily-001 (1:1) does not resolve
//! against the Quran".
//!
//! The same cold start must also seed the cities and daily-hijri stores
//! from the bundled payloads alone: no workspace pack path is involved, so
//! an installed build without the development tree loads identically.
//!
//! This lives in its own binary/process on purpose: resetting the global
//! Quran/city stores to explicit empty snapshots (which also block the
//! test/dev-only workspace fallbacks in `all_surahs`/`all_cities`) would
//! race with parallel unit tests that read the same global stores.

use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use rafiq_core::city::{all_cities, reload_cities, City};
use rafiq_core::daily::{all_ayahs, all_hadiths};
use rafiq_core::hijri_events::{all_event_content, all_event_defs};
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

    // Production cold start: explicit empty snapshots (block workspace fallbacks).
    reload_surahs(Arc::from(Vec::<Surah>::new()));
    reload_cities(Arc::from(Vec::<City>::new()));
    assert!(all_surahs().is_empty());
    assert!(all_cities().is_empty());

    let result = PackManager::new(bundled, root.join("data"), verifier);
    let seeded_len = all_surahs().len();

    let manager = result.expect("construction must succeed with an initially empty Quran store");
    assert_eq!(seeded_len, 114);
    assert_eq!(all_surahs().len(), 114);

    // Capture the lazy-initialized daily-hijri slices before startup
    // seeding. Their counts match the fixture payload by construction, so
    // counts alone cannot prove seeding happened; slice identity can: a
    // no-op daily sync arm would leave these exact allocations in place.
    let defs_before = all_event_defs().as_ptr();
    let content_before = all_event_content().as_ptr();
    let hadiths_before = all_hadiths().as_ptr();
    let ayahs_before = all_ayahs().as_ptr();

    // Production startup (`new_and_sync_stores`) then seeds the cities and
    // daily-hijri stores from the same loaded packs.
    manager
        .apply_loaded_to_stores()
        .expect("startup seeding of cities/daily-hijri stores must succeed");

    // Cities: the fixture payload carries exactly 2 cities (jakarta,
    // surabaya) — distinct from the workspace baseline (>=3000) — so this
    // length proves the store was seeded from the bundled payload, not
    // from any workspace fallback or lazy load.
    assert_eq!(all_cities().len(), 2);
    let seeded_cities_list = all_cities();
    let city_ids: Vec<&str> = seeded_cities_list.iter().map(|c| c.id.as_str()).collect();
    assert_eq!(city_ids, ["jakarta", "surabaya"]);
    let cities = &manager.list_statuses().unwrap()[1];
    assert_eq!(cities.pack_id, PackId::Cities);
    assert_eq!(cities.active_version, "1.0.0");
    assert_eq!(cities.active_source, PackSource::Bundled);

    // Daily-hijri: all four live stores were replaced by the seeded
    // payload (fresh allocations, not the lazy-initialized slices captured
    // above) and carry the payload counts. Together with the
    // bundled-status assertion below, this proves PackManager seeding —
    // not the lazy fallback — populated the stores.
    assert_ne!(all_event_defs().as_ptr(), defs_before);
    assert_ne!(all_event_content().as_ptr(), content_before);
    assert_ne!(all_hadiths().as_ptr(), hadiths_before);
    assert_ne!(all_ayahs().as_ptr(), ayahs_before);
    assert_eq!(all_event_defs().len(), 8);
    assert_eq!(all_event_content().len(), 8);
    assert_eq!(all_hadiths().len(), 40);
    assert_eq!(all_ayahs().len(), 365);
    let daily = &manager.list_statuses().unwrap()[2];
    assert_eq!(daily.pack_id, PackId::DailyHijri);
    assert_eq!(daily.active_version, "1.0.0");
    assert_eq!(daily.active_source, PackSource::Bundled);

    let _ = fs::remove_dir_all(&root);
}
