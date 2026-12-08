use std::collections::HashSet;

use serde::Deserialize;

use super::error::PackError;
use crate::city::{validate_coordinates, City};
use crate::quran::Surah;

/// Canonical Mushaf counts every Quran pack must preserve.
pub const QURAN_SURAH_COUNT: usize = 114;
pub const QURAN_AYAH_COUNT: usize = 6_236;

#[derive(Debug, Deserialize)]
struct QuranFile {
    surahs: Vec<Surah>,
}

/// Validate a Quran payload against the domain invariants shared with the
/// bundled asset: 114 surahs in Mushaf order, 6,236 ayahs, contiguous IDs.
pub fn validate_quran_payload(bytes: &[u8]) -> Result<(), PackError> {
    let file: QuranFile = serde_json::from_slice(bytes)
        .map_err(|error| PackError::Domain(format!("quran JSON parse: {error}")))?;
    let surahs = file.surahs;

    if surahs.len() != QURAN_SURAH_COUNT {
        return Err(PackError::Domain(format!(
            "expected {QURAN_SURAH_COUNT} surahs, got {}",
            surahs.len()
        )));
    }

    let mut ayah_total = 0usize;
    for (index, surah) in surahs.iter().enumerate() {
        let expected_id = (index + 1) as u8;
        if surah.id != expected_id {
            return Err(PackError::Domain(format!(
                "surah at index {index} has id {}, expected {expected_id}",
                surah.id
            )));
        }
        if surah.ayah_count != surah.ayahs.len() {
            return Err(PackError::Domain(format!(
                "surah {} declares {} ayahs but contains {}",
                surah.id,
                surah.ayah_count,
                surah.ayahs.len()
            )));
        }
        for (ayah_index, ayah) in surah.ayahs.iter().enumerate() {
            let expected_number = (ayah_index + 1) as u16;
            if ayah.number != expected_number {
                return Err(PackError::Domain(format!(
                    "surah {} ayah at index {ayah_index} has number {}, expected {expected_number}",
                    surah.id, ayah.number
                )));
            }
        }
        ayah_total = ayah_total.saturating_add(surah.ayahs.len());
    }
    if ayah_total != QURAN_AYAH_COUNT {
        return Err(PackError::Domain(format!(
            "expected {QURAN_AYAH_COUNT} ayahs, got {ayah_total}"
        )));
    }
    Ok(())
}

/// Validate a Cities payload: non-empty array, unique IDs, required fields and
/// finite, in-range coordinates.
pub fn validate_cities_payload(bytes: &[u8]) -> Result<(), PackError> {
    let cities: Vec<City> = serde_json::from_slice(bytes)
        .map_err(|error| PackError::Domain(format!("cities JSON parse: {error}")))?;
    if cities.is_empty() {
        return Err(PackError::Domain("cities payload is empty".to_owned()));
    }

    let mut ids = HashSet::with_capacity(cities.len());
    for (index, city) in cities.iter().enumerate() {
        if city.id.trim().is_empty() {
            return Err(PackError::Domain(format!("city {index} has an empty id")));
        }
        if !ids.insert(city.id.as_str()) {
            return Err(PackError::Domain(format!("duplicate city id: {}", city.id)));
        }
        for (field, value) in [
            ("id", city.id.as_str()),
            ("name", city.name.as_str()),
            ("country", city.country.as_str()),
            ("country_code", city.country_code.as_str()),
            ("timezone", city.timezone.as_str()),
        ] {
            if value.trim().is_empty() {
                return Err(PackError::Domain(format!(
                    "city {} has an empty {field}",
                    city.id
                )));
            }
        }
        validate_coordinates(city.latitude, city.longitude)
            .map_err(|error| PackError::Domain(format!("city {}: {error}", city.id)))?;
    }
    Ok(())
}

/// Validate a DailyHijri aggregate payload: it must deserialize into the
/// domain shapes, every dataset must be non-empty, and the structural
/// invariants the embedded assets are tested against must hold — unique ids
/// within hadiths/ayahs/events, in-range Hijri month/day, non-empty trimmed
/// hadith text fields, content entries covering every event exactly once,
/// and ayah refs resolving against the Quran. Counts are deliberately not
/// pinned, so legitimate dataset revisions stay installable.
pub fn validate_daily_hijri_payload(bytes: &[u8]) -> Result<(), PackError> {
    let data = crate::hijri_events::daily_hijri_from_payload(bytes)
        .map_err(|error| PackError::Domain(format!("daily-hijri JSON parse: {error}")))?;
    for (name, count) in [
        ("hadiths", data.hadiths.len()),
        ("ayahs", data.ayahs.len()),
        ("events", data.events.len()),
        ("content", data.content.len()),
    ] {
        if count == 0 {
            return Err(PackError::Domain(format!(
                "daily-hijri payload has empty {name}"
            )));
        }
    }

    let mut hadith_ids = HashSet::with_capacity(data.hadiths.len());
    for hadith in &data.hadiths {
        for (field, value) in [
            ("id", hadith.id.as_str()),
            ("arabic", hadith.arabic.as_str()),
            ("en", hadith.en.as_str()),
            ("id_translation", hadith.id_translation.as_str()),
            ("source", hadith.source.as_str()),
        ] {
            if value.trim().is_empty() {
                return Err(PackError::Domain(format!(
                    "hadith {} has an empty {field}",
                    hadith.id
                )));
            }
        }
        if !hadith_ids.insert(hadith.id.as_str()) {
            return Err(PackError::Domain(format!(
                "duplicate hadith id: {}",
                hadith.id
            )));
        }
    }

    let mut ayah_ids = HashSet::with_capacity(data.ayahs.len());
    for ayah in &data.ayahs {
        if ayah.id.trim().is_empty() {
            return Err(PackError::Domain(format!(
                "ayah ref {}:{} has an empty id",
                ayah.surah_id, ayah.ayah_number
            )));
        }
        if !ayah_ids.insert(ayah.id.as_str()) {
            return Err(PackError::Domain(format!("duplicate ayah id: {}", ayah.id)));
        }
        if crate::quran::global_ayah(ayah.surah_id, ayah.ayah_number).is_none() {
            return Err(PackError::Domain(format!(
                "ayah {} ({}:{}) does not resolve against the Quran",
                ayah.id, ayah.surah_id, ayah.ayah_number
            )));
        }
    }

    let mut event_ids = HashSet::with_capacity(data.events.len());
    for event in &data.events {
        if event.id.trim().is_empty() {
            return Err(PackError::Domain("event has an empty id".to_owned()));
        }
        if !(1..=12).contains(&event.hijri_month) {
            return Err(PackError::Domain(format!(
                "event {} has hijri_month {} outside 1..=12",
                event.id, event.hijri_month
            )));
        }
        if !(1..=30).contains(&event.hijri_day) {
            return Err(PackError::Domain(format!(
                "event {} has hijri_day {} outside 1..=30",
                event.id, event.hijri_day
            )));
        }
        if !event_ids.insert(event.id.as_str()) {
            return Err(PackError::Domain(format!(
                "duplicate event id: {}",
                event.id
            )));
        }
    }

    let mut uncovered = event_ids;
    for entry in &data.content {
        let hadith = &entry.hadith;
        for (field, value) in [
            ("id", hadith.id.as_str()),
            ("arabic", hadith.arabic.as_str()),
            ("en", hadith.en.as_str()),
            ("id_translation", hadith.id_translation.as_str()),
            ("source", hadith.source.as_str()),
        ] {
            if value.trim().is_empty() {
                return Err(PackError::Domain(format!(
                    "content for {} has an empty hadith {field}",
                    entry.event_id
                )));
            }
        }
        if entry.ayah.id.trim().is_empty() {
            return Err(PackError::Domain(format!(
                "content for {} has an empty ayah id",
                entry.event_id
            )));
        }
        if crate::quran::global_ayah(entry.ayah.surah_id, entry.ayah.ayah_number).is_none() {
            return Err(PackError::Domain(format!(
                "content ayah {} ({}:{}) for event {} does not resolve against the Quran",
                entry.ayah.id, entry.ayah.surah_id, entry.ayah.ayah_number, entry.event_id
            )));
        }
        if !uncovered.remove(entry.event_id.as_str()) {
            return Err(PackError::Domain(format!(
                "content event_id '{}' is an orphan or duplicate",
                entry.event_id
            )));
        }
    }
    if !uncovered.is_empty() {
        return Err(PackError::Domain(format!(
            "events without content: {uncovered:?}"
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn city_json(duplicate: bool, bad_coordinate: bool) -> String {
        let latitude = if bad_coordinate { "91.0" } else { "-6.2" };
        let second_id = if duplicate { "jakarta" } else { "surabaya" };
        format!(
            r#"[{{"id":"jakarta","name":"Jakarta","country":"Indonesia","country_code":"ID","latitude":{latitude},"longitude":106.8,"timezone":"Asia/Jakarta"}},{{"id":"{second_id}","name":"Surabaya","country":"Indonesia","country_code":"ID","latitude":-7.25,"longitude":112.75,"timezone":"Asia/Jakarta"}}]"#
        )
    }

    #[test]
    fn cities_validation_accepts_valid_payload() {
        assert!(validate_cities_payload(city_json(false, false).as_bytes()).is_ok());
    }

    #[test]
    fn cities_validation_rejects_empty_duplicate_and_bad_coordinates() {
        assert!(matches!(
            validate_cities_payload(b"[]"),
            Err(PackError::Domain(_))
        ));
        assert!(validate_cities_payload(city_json(true, false).as_bytes()).is_err());
        assert!(validate_cities_payload(city_json(false, true).as_bytes()).is_err());
    }

    const DH_HADITH: &str =
        r#"[{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}]"#;
    const DH_AYAH: &str = r#"[{"id":"a1","surah_id":36,"ayah_number":65}]"#;
    const DH_EVENT: &str = r#"[{"id":"e1","hijri_month":9,"hijri_day":1,"estimated":false}]"#;
    const DH_CONTENT: &str = r#"[{"event_id":"e1","ayah":{"id":"a1","surah_id":36,"ayah_number":65},"hadith":{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}}]"#;

    fn daily_hijri_parts(hadiths: &str, ayahs: &str, events: &str, content: &str) -> String {
        format!(r#"{{"hadiths":{hadiths},"ayahs":{ayahs},"events":{events},"content":{content}}}"#)
    }

    fn daily_hijri_json(hadiths: &str) -> String {
        daily_hijri_parts(hadiths, DH_AYAH, DH_EVENT, DH_CONTENT)
    }

    #[test]
    fn daily_hijri_validation_accepts_valid_and_rejects_empty_datasets() {
        assert!(validate_daily_hijri_payload(daily_hijri_json(DH_HADITH).as_bytes()).is_ok());
        assert!(matches!(
            validate_daily_hijri_payload(daily_hijri_json("[]").as_bytes()),
            Err(PackError::Domain(_))
        ));
        assert!(validate_daily_hijri_payload(b"not json").is_err());
        assert!(validate_daily_hijri_payload(b"{\"hadiths\":{}}").is_err());
    }

    #[test]
    fn daily_hijri_validation_rejects_structural_invariant_violations() {
        let valid = |hadiths, ayahs, events, content| {
            validate_daily_hijri_payload(
                daily_hijri_parts(hadiths, ayahs, events, content).as_bytes(),
            )
        };
        // Duplicate event id.
        let dup_events = r#"[{"id":"e1","hijri_month":9,"hijri_day":1,"estimated":false},{"id":"e1","hijri_month":10,"hijri_day":1,"estimated":false}]"#;
        assert!(matches!(
            valid(DH_HADITH, DH_AYAH, dup_events, DH_CONTENT),
            Err(PackError::Domain(_))
        ));
        // Out-of-range Hijri month and day.
        let bad_month = r#"[{"id":"e1","hijri_month":13,"hijri_day":1,"estimated":false}]"#;
        assert!(valid(DH_HADITH, DH_AYAH, bad_month, DH_CONTENT).is_err());
        let bad_day = r#"[{"id":"e1","hijri_month":9,"hijri_day":99,"estimated":false}]"#;
        assert!(valid(DH_HADITH, DH_AYAH, bad_day, DH_CONTENT).is_err());
        // Orphan content entry (event_id matches no event def).
        let orphan = r#"[{"event_id":"nope","ayah":{"id":"a1","surah_id":36,"ayah_number":65},"hadith":{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}}]"#;
        assert!(valid(DH_HADITH, DH_AYAH, DH_EVENT, orphan).is_err());
        // Event def without content.
        let two_events = r#"[{"id":"e1","hijri_month":9,"hijri_day":1,"estimated":false},{"id":"e2","hijri_month":10,"hijri_day":10,"estimated":false}]"#;
        assert!(valid(DH_HADITH, DH_AYAH, two_events, DH_CONTENT).is_err());
        // Unresolvable ayah refs, top-level and in content.
        let bad_ayah = r#"[{"id":"a1","surah_id":200,"ayah_number":1}]"#;
        assert!(valid(DH_HADITH, bad_ayah, DH_EVENT, DH_CONTENT).is_err());
        let bad_content_ayah = r#"[{"event_id":"e1","ayah":{"id":"a1","surah_id":200,"ayah_number":1},"hadith":{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}}]"#;
        assert!(valid(DH_HADITH, DH_AYAH, DH_EVENT, bad_content_ayah).is_err());
        // Duplicate hadith / ayah ids and blank (whitespace-only) text fields.
        let dup_hadith = r#"[{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"},{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}]"#;
        assert!(valid(dup_hadith, DH_AYAH, DH_EVENT, DH_CONTENT).is_err());
        let dup_ayah = r#"[{"id":"a1","surah_id":36,"ayah_number":65},{"id":"a1","surah_id":36,"ayah_number":66}]"#;
        assert!(valid(DH_HADITH, dup_ayah, DH_EVENT, DH_CONTENT).is_err());
        let blank_hadith =
            r#"[{"id":"h1","arabic":"x","en":"  ","id_translation":"z","source":"s"}]"#;
        assert!(valid(blank_hadith, DH_AYAH, DH_EVENT, DH_CONTENT).is_err());
    }

    #[test]
    fn quran_validation_enforces_counts_and_order() {
        // The canonical distribution is not needed for the invariant check;
        // put all 6,236 ayahs in surah 1 and leave the rest empty.
        let mut surahs: Vec<String> = (1..=QURAN_SURAH_COUNT)
            .map(|id| {
                format!(
                    r#"{{"id":{id},"name_ar":"س","name_transliteration":"n","name_id":"n","name_en":"n","ayah_count":0,"revelation_type":"meccan","ayahs":[]}}"#
                )
            })
            .collect();
        surahs[0] = format!(
            r#"{{"id":1,"name_ar":"س","name_transliteration":"n","name_id":"n","name_en":"n","ayah_count":{QURAN_AYAH_COUNT},"revelation_type":"meccan","ayahs":[{}]}}"#,
            (1..=QURAN_AYAH_COUNT)
                .map(|n| format!(
                    r#"{{"number":{n},"arabic":"آية","sahih":"s","clear":"c","kemenag":"k"}}"#
                ))
                .collect::<Vec<_>>()
                .join(",")
        );
        let canonical = format!(r#"{{"surahs":[{}]}}"#, surahs.join(","));
        assert!(
            validate_quran_payload(canonical.as_bytes()).is_ok(),
            "fixture should be valid"
        );
        assert!(validate_quran_payload(b"{\"surahs\":[]}").is_err());
    }
}
