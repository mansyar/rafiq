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
/// domain shapes and every dataset must be non-empty (an empty dataset would
/// leave the corresponding daily/hijri loaders with nothing to serve).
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

    fn daily_hijri_json(hadiths: &str) -> String {
        format!(
            r#"{{"hadiths":{hadiths},"ayahs":[{{"id":"a1","surah_id":36,"ayah_number":65}}],"events":[{{"id":"e1","hijri_month":9,"hijri_day":1,"estimated":false}}],"content":[{{"event_id":"e1","ayah":{{"id":"a1","surah_id":36,"ayah_number":65}},"hadith":{{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}}}}]}}"#
        )
    }

    #[test]
    fn daily_hijri_validation_accepts_valid_and_rejects_empty_datasets() {
        let hadith = r#"[{"id":"h1","arabic":"x","en":"y","id_translation":"z","source":"s"}]"#;
        assert!(validate_daily_hijri_payload(daily_hijri_json(hadith).as_bytes()).is_ok());
        assert!(matches!(
            validate_daily_hijri_payload(daily_hijri_json("[]").as_bytes()),
            Err(PackError::Domain(_))
        ));
        assert!(validate_daily_hijri_payload(b"not json").is_err());
        assert!(validate_daily_hijri_payload(b"{\"hadiths\":{}}").is_err());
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
