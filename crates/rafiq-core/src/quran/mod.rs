#[cfg(any(test, debug_assertions))]
use std::path::Path;
use std::sync::{Arc, RwLock};

use serde::{Deserialize, Serialize};

#[cfg(any(test, debug_assertions))]
use crate::packs::verify_pack;

mod search;

pub use search::{
    search_ayahs, AyahSearchField, AyahSearchMatch, AyahSearchResponse, MatchedAyahField,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Ayah {
    pub number: u16,
    pub arabic: String,
    pub sahih: String,
    pub clear: String,
    pub kemenag: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Surah {
    pub id: u8,
    pub name_ar: String,
    pub name_transliteration: String,
    pub name_id: String,
    pub name_en: String,
    pub ayah_count: usize,
    pub revelation_type: String,
    pub ayahs: Vec<Ayah>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct QuranFile {
    surahs: Vec<Surah>,
}

static SURAHS: RwLock<Option<Arc<[Surah]>>> = RwLock::new(None);

/// Workspace/dev fallback: load the committed, signed baseline pack from the
/// development workspace layout. Test and debug builds only — production
/// builds must never resolve that path, and production seeds the store
/// through `PackManager` from bundled resources instead.
#[cfg(any(test, debug_assertions))]
fn load_bundled_surahs() -> Arc<[Surah]> {
    let packs_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src-tauri/assets/packs");
    let bytes = std::fs::read(packs_dir.join("quran.rafiqpack"))
        .expect("committed quran.rafiqpack baseline must be readable");
    let verified = verify_pack(&bytes).expect("committed quran.rafiqpack must verify");
    surahs_from_payload(&verified.payload).expect("verified quran payload must parse")
}

/// Live Quran store. Returns a cheap `Arc` clone so callers keep a consistent
/// snapshot even while a pack install swaps the underlying data.
pub fn all_surahs() -> Arc<[Surah]> {
    {
        let guard = SURAHS.read().unwrap();
        if let Some(surahs) = guard.as_ref() {
            return Arc::clone(surahs);
        }
    }
    #[cfg(any(test, debug_assertions))]
    {
        let mut guard = SURAHS.write().unwrap();
        Arc::clone(guard.get_or_insert_with(load_bundled_surahs))
    }
    #[cfg(not(any(test, debug_assertions)))]
    {
        // Production: `PackManager` seeds the store from bundled resources
        // at startup, and `reload_surahs` overwrites unconditionally. Until
        // seeding has run, return an empty snapshot without caching it, so
        // no workspace path is touched and a later seeding load is observed.
        Arc::from(Vec::<Surah>::new().into_boxed_slice())
    }
}

/// Replace the live store after a pack install, rollback or reset.
pub fn reload_surahs(surahs: Arc<[Surah]>) {
    *SURAHS.write().unwrap() = Some(surahs);
}

/// Parse an already-verified pack payload into the live store's data shape.
pub(crate) fn surahs_from_payload(payload: &[u8]) -> Result<Arc<[Surah]>, serde_json::Error> {
    let file: QuranFile = serde_json::from_slice(payload)?;
    Ok(Arc::from(file.surahs.into_boxed_slice()))
}

pub fn load_quran() -> Vec<Surah> {
    all_surahs().to_vec()
}

pub fn get_surah(id: u8) -> Option<Surah> {
    all_surahs().iter().find(|s| s.id == id).cloned()
}

pub const QURAN_TRANSLATION_KEY: &str = "quran_translation";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum QuranTranslation {
    #[default]
    Sahih,
    Clear,
    Kemenag,
}

pub fn parse_quran_translation(s: &str) -> Result<QuranTranslation, String> {
    match s.trim().to_ascii_lowercase().as_str() {
        "sahih" => Ok(QuranTranslation::Sahih),
        "clear" => Ok(QuranTranslation::Clear),
        "kemenag" => Ok(QuranTranslation::Kemenag),
        _ => Err(format!("unknown quran translation: {}", s.trim())),
    }
}

pub fn list_surahs() -> Vec<Surah> {
    all_surahs().to_vec()
}

/// Maps a (surah, ayah) position to the global ayah number (1..=6236) used by
/// the recitation audio CDN — surahs in Mushaf order, ayahs in order.
/// `None` for an unknown surah or an ayah number outside that surah.
pub fn global_ayah(surah_id: u8, ayah_number: u16) -> Option<u32> {
    let mut offset: u32 = 0;
    for surah in all_surahs().iter() {
        if surah.id == surah_id {
            if ayah_number == 0 || (ayah_number as usize) > surah.ayah_count {
                return None;
            }
            return Some(offset + u32::from(ayah_number));
        }
        offset += surah.ayah_count as u32;
    }
    None
}

pub fn search_surahs(query: &str, limit: usize) -> Vec<Surah> {
    let q = query.trim();
    if q.is_empty() || limit == 0 {
        return Vec::new();
    }
    let q_lower = q.to_ascii_lowercase();
    let mut scored: Vec<(u8, &Surah)> = Vec::new();
    let surahs = all_surahs();
    for s in surahs.iter() {
        let transliteration_lower = s.name_transliteration.to_ascii_lowercase();
        let name_en_lower = s.name_en.to_ascii_lowercase();
        let name_id_lower = s.name_id.to_ascii_lowercase();
        let id_str = s.id.to_string();
        let mut score: Option<u8> = None;
        if transliteration_lower == q_lower || name_en_lower == q_lower || name_id_lower == q_lower
        {
            score = Some(0);
        } else if transliteration_lower.starts_with(&q_lower)
            || name_en_lower.starts_with(&q_lower)
            || name_id_lower.starts_with(&q_lower)
        {
            score = Some(1);
        } else if transliteration_lower.contains(&q_lower)
            || name_en_lower.contains(&q_lower)
            || name_id_lower.contains(&q_lower)
        {
            score = Some(2);
        } else if s.name_ar == q {
            score = Some(3);
        } else if s.name_ar.contains(q) {
            score = Some(4);
        } else if id_str == q {
            score = Some(5);
        } else if id_str.contains(q) && q.chars().all(|c| c.is_ascii_digit()) {
            score = Some(6);
        }
        if let Some(sc) = score {
            scored.push((sc, s));
        }
    }
    scored.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then_with(|| {
                a.1.name_transliteration
                    .len()
                    .cmp(&b.1.name_transliteration.len())
            })
            .then_with(|| a.1.name_transliteration.cmp(&b.1.name_transliteration))
            .then_with(|| a.1.id.cmp(&b.1.id))
    });
    scored
        .into_iter()
        .take(limit)
        .map(|(_, s)| s.clone())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dataset_has_114_surahs() {
        assert_eq!(all_surahs().len(), 114);
    }

    #[test]
    fn dataset_has_6236_ayahs_total() {
        let total: usize = all_surahs().iter().map(|s| s.ayahs.len()).sum();
        assert_eq!(total, 6236);
    }

    #[test]
    fn al_fatihah_has_7_ayahs_and_bismillah() {
        let f = get_surah(1).expect("surah 1 must exist");
        assert_eq!(f.ayah_count, 7);
        assert_eq!(f.ayahs.len(), 7);
        assert!(!f.ayahs[0].arabic.is_empty());
    }

    #[test]
    fn every_ayah_has_arabic_and_translations() {
        assert!(!all_surahs().is_empty());
        for s in all_surahs().iter() {
            assert_eq!(
                s.ayah_count,
                s.ayahs.len(),
                "surah {} ayah_count mismatch",
                s.id
            );
            for a in &s.ayahs {
                assert!(
                    !a.arabic.trim().is_empty(),
                    "surah {} ayah {} arabic empty",
                    s.id,
                    a.number
                );
                assert!(
                    !a.sahih.trim().is_empty(),
                    "surah {} ayah {} sahih empty",
                    s.id,
                    a.number
                );
                assert!(
                    !a.clear.trim().is_empty(),
                    "surah {} ayah {} clear empty",
                    s.id,
                    a.number
                );
                assert!(
                    !a.kemenag.trim().is_empty(),
                    "surah {} ayah {} kemenag empty",
                    s.id,
                    a.number
                );
            }
        }
    }

    #[test]
    fn surah_ids_unique_and_ordered() {
        let ids: Vec<u8> = all_surahs().iter().map(|s| s.id).collect();
        assert_eq!(ids.len(), 114);
        for (i, id) in ids.iter().enumerate() {
            assert_eq!(*id, (i + 1) as u8);
        }
    }

    #[test]
    fn all_surahs_have_names_and_type() {
        assert!(!all_surahs().is_empty());
        for s in all_surahs().iter() {
            assert!(!s.name_ar.trim().is_empty());
            assert!(!s.name_transliteration.trim().is_empty());
            assert!(!s.name_id.trim().is_empty());
            assert!(!s.name_en.trim().is_empty());
            assert!(s.revelation_type == "Meccan" || s.revelation_type == "Medinan");
        }
    }

    // Red — Task 2.1 search + translation + list
    #[test]
    fn list_surahs_returns_114_in_order() {
        let list = list_surahs();
        assert_eq!(list.len(), 114);
        assert_eq!(list[0].id, 1);
        assert_eq!(list[113].id, 114);
    }

    #[test]
    fn get_surah_returns_valid_and_none_for_invalid() {
        assert!(get_surah(1).is_some());
        assert!(get_surah(114).is_some());
        assert!(get_surah(0).is_none());
        assert!(get_surah(115).is_none());
    }

    #[test]
    fn search_returns_baqara_for_baqara_query() {
        let r = search_surahs("baqara", 5);
        assert!(!r.is_empty());
        assert!(r.iter().any(|s| s.id == 2));
    }

    #[test]
    fn search_is_case_insensitive() {
        let a = search_surahs("Al-Faatiha", 5);
        let b = search_surahs("AL-FAATIHA", 5);
        assert_eq!(a.len(), b.len());
        assert!(!a.is_empty());
    }

    #[test]
    fn search_by_number_substring() {
        let r = search_surahs("2", 10);
        assert!(r.iter().any(|s| s.id == 2));
    }

    #[test]
    fn search_by_arabic_substring() {
        let r = search_surahs("البَقَر", 5);
        assert!(!r.is_empty());
        assert!(r.iter().any(|s| s.id == 2));
    }

    #[test]
    fn search_empty_returns_empty() {
        assert!(search_surahs("", 5).is_empty());
        assert!(search_surahs("   ", 5).is_empty());
    }

    #[test]
    fn search_not_found_returns_empty() {
        assert!(search_surahs("xyznotfound999", 5).is_empty());
    }

    #[test]
    fn search_respects_limit() {
        let r = search_surahs("a", 3);
        assert!(r.len() <= 3);
        let r2 = search_surahs("a", 1);
        assert_eq!(r2.len(), 1);
    }

    #[test]
    fn search_ranking_prefix_first() {
        let r = search_surahs("al-faa", 5);
        assert!(!r.is_empty());
        assert_eq!(r[0].id, 1);
    }

    #[test]
    fn parse_quran_translation_valid() {
        assert_eq!(
            parse_quran_translation("sahih").unwrap(),
            QuranTranslation::Sahih
        );
        assert_eq!(
            parse_quran_translation("clear").unwrap(),
            QuranTranslation::Clear
        );
        assert_eq!(
            parse_quran_translation("kemenag").unwrap(),
            QuranTranslation::Kemenag
        );
    }

    #[test]
    fn parse_quran_translation_invalid() {
        assert!(parse_quran_translation("invalid").is_err());
        assert!(parse_quran_translation("").is_err());
    }

    // Red — audio recitation track, Phase 2: (surah, ayah) → global ayah number.
    #[test]
    fn global_ayah_first_ayah_of_quran_is_1() {
        assert_eq!(global_ayah(1, 1), Some(1));
    }

    #[test]
    fn global_ayah_last_ayah_of_quran_is_6236() {
        assert_eq!(global_ayah(114, 6), Some(6236));
    }

    #[test]
    fn global_ayah_maps_across_surah_boundaries() {
        assert_eq!(global_ayah(1, 7), Some(7));
        assert_eq!(global_ayah(2, 1), Some(8));
        assert_eq!(global_ayah(2, 286), Some(293));
    }

    #[test]
    fn global_ayah_rejects_unknown_surah() {
        assert_eq!(global_ayah(0, 1), None);
        assert_eq!(global_ayah(115, 1), None);
    }

    #[test]
    fn global_ayah_rejects_ayah_outside_surah() {
        assert_eq!(global_ayah(1, 0), None);
        assert_eq!(global_ayah(1, 8), None);
        assert_eq!(global_ayah(2, 287), None);
        assert_eq!(global_ayah(114, 7), None);
    }

    #[test]
    fn global_ayah_is_continuous_across_all_surahs() {
        let mut end_of_previous: u32 = 0;
        for surah in all_surahs().iter() {
            assert_eq!(
                global_ayah(surah.id, 1),
                Some(end_of_previous + 1),
                "surah {} must start at global {}",
                surah.id,
                end_of_previous + 1
            );
            assert_eq!(
                global_ayah(surah.id, surah.ayah_count as u16),
                Some(end_of_previous + surah.ayah_count as u32),
                "surah {} must end at global {}",
                surah.id,
                end_of_previous + surah.ayah_count as u32
            );
            end_of_previous += surah.ayah_count as u32;
        }
        assert_eq!(end_of_previous, 6236);
    }

    /// Installed-layout payload path: a pack placed outside the development
    /// workspace layout loads through the same verify -> parse -> reload path
    /// production startup uses (`PackManager::sync_store`). Note this test
    /// reloads the store itself, so it does not lock the empty-store fallback
    /// defect — that lock is `workspace_fallback_is_test_or_debug_only` below
    /// plus `tests/pack_startup_seeding.rs`.
    #[test]
    fn store_loads_from_pack_outside_workspace_layout() {
        const BASELINE_QURAN: &[u8] =
            include_bytes!("../../../../src-tauri/assets/packs/quran.rafiqpack");

        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("clock before epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "rafiq-quran-installed-layout-{}-{stamp}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).expect("create temp installed-layout dir");
        let pack_path = dir.join("quran.rafiqpack");
        std::fs::write(&pack_path, BASELINE_QURAN).expect("copy baseline pack to temp dir");

        // The temp dir sits outside the workspace layout the fallback reads.
        let workspace = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        assert!(
            !pack_path.starts_with(workspace),
            "temp pack must sit outside the workspace: {}",
            pack_path.display()
        );

        // Same path as production startup: read the bytes from the installed
        // location, verify with the embedded key, parse, reload the store.
        let bytes = std::fs::read(&pack_path).expect("read copied pack");
        let verified = verify_pack(&bytes).expect("copied baseline pack must verify");
        let surahs = surahs_from_payload(&verified.payload).expect("verified payload must parse");
        reload_surahs(surahs);

        let loaded = all_surahs();
        assert_eq!(loaded.len(), 114);
        assert_eq!(loaded[0].id, 1);
        assert_eq!(loaded[113].id, 114);
        assert_eq!(get_surah(1).expect("surah 1").ayah_count, 7);

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Architecture guard: the workspace fallback in the Quran load path must
    /// stay test/debug-only. Scans this module's non-test source with
    /// whitespace removed, so formatting changes do not break it.
    #[test]
    fn workspace_fallback_is_test_or_debug_only() {
        let source = include_str!("mod.rs");
        let production = source
            .split("#[cfg(test)]")
            .next()
            .expect("module must have a cfg(test) section");
        let stripped: String = production.chars().filter(|c| !c.is_whitespace()).collect();

        let gate = "#[cfg(any(test,debug_assertions))]";
        let load_idx = stripped
            .find("fnload_bundled_surahs")
            .expect("fallback loader definition must exist");
        let window_start = load_idx.saturating_sub(80);
        assert!(
            stripped[window_start..load_idx].contains(gate),
            "fallback loader must be cfg(test/debug)-gated"
        );

        let all_idx = stripped
            .find("pubfnall_surahs")
            .expect("live-store accessor definition must exist");
        assert!(load_idx < all_idx);

        // Every workspace-path lookup sits inside the gated loader, i.e.
        // before the accessor that production builds compile.
        let needle = concat!("CARGO", "_MANIFEST_DIR");
        for (idx, _) in stripped.match_indices(needle) {
            assert!(
                idx > load_idx && idx < all_idx,
                "workspace fallback lookup outside the gated loader at {idx}"
            );
        }

        // The production accessor branch is the cfg'd-out counterpart.
        assert!(
            stripped[all_idx..].contains("#[cfg(not(any(test,debug_assertions)))]"),
            "production accessor path must be cfg(test/debug)-excluded"
        );
    }
}
