//! Normalized ayah full-text search over the live Quran corpus.

use serde::{Deserialize, Serialize};

use super::{all_surahs, Ayah};

const DEFAULT_LIMIT: usize = 50;
const MAX_LIMIT: usize = 50;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AyahSearchField {
    Arabic,
    Sahih,
    Clear,
    Kemenag,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MatchedAyahField {
    pub field: AyahSearchField,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AyahSearchMatch {
    pub surah_id: u8,
    pub ayah_number: u16,
    pub surah_name_ar: String,
    pub surah_name_en: String,
    pub surah_name_id: String,
    pub surah_name_transliteration: String,
    pub matched_fields: Vec<MatchedAyahField>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct AyahSearchResponse {
    pub matches: Vec<AyahSearchMatch>,
    pub total_matches: usize,
}

/// Returns true for Arabic harakat/Quranic marks, tatweel, and invisible
/// bidi/format characters that must not affect matching.
fn is_ignored_char(ch: char) -> bool {
    matches!(
        ch as u32,
        0x0610..=0x061A
            | 0x061C
            | 0x0640
            | 0x064B..=0x065F
            | 0x0670
            | 0x06D6..=0x06ED
            | 0x08D3..=0x08FF
            | 0x200B..=0x200F
            | 0x202A..=0x202E
            | 0x2060..=0x2069
            | 0xFE00..=0xFE0F
            | 0xFEFF
    )
}

fn fold_arabic_variant(ch: char) -> char {
    match ch {
        'آ' | 'أ' | 'إ' | 'ٱ' | 'ٲ' | 'ٳ' => 'ا',
        'ى' => 'ي',
        'ة' => 'ه',
        'ؤ' => 'و',
        'ئ' => 'ي',
        other => other,
    }
}

/// Normalizes Latin case, Arabic harakat/tatweel, and common Arabic letter
/// variants so query tokens and field text compare on the same form.
fn normalize_text(input: &str) -> String {
    let mut normalized = String::with_capacity(input.len());
    for ch in input.chars() {
        if is_ignored_char(ch) {
            continue;
        }
        for lower in fold_arabic_variant(ch).to_lowercase() {
            normalized.push(lower);
        }
    }
    normalized
}

fn query_tokens(query: &str) -> Vec<String> {
    normalize_text(query)
        .split_whitespace()
        .filter(|token| token.chars().any(|ch| ch.is_alphanumeric()))
        .map(str::to_owned)
        .collect()
}

fn field_matches(normalized_field: &str, tokens: &[String]) -> bool {
    tokens
        .iter()
        .all(|token| normalized_field.contains(token.as_str()))
}

fn matching_fields<'a>(ayah: &'a Ayah, tokens: &[String]) -> Vec<(AyahSearchField, &'a str)> {
    let fields = [
        (AyahSearchField::Arabic, ayah.arabic.as_str()),
        (AyahSearchField::Sahih, ayah.sahih.as_str()),
        (AyahSearchField::Clear, ayah.clear.as_str()),
        (AyahSearchField::Kemenag, ayah.kemenag.as_str()),
    ];
    fields
        .into_iter()
        .filter(|&(_, text)| field_matches(&normalize_text(text), tokens))
        .collect()
}

/// Searches all ayahs for normalized token-AND matches within any single
/// field (Arabic, Sahih, Clear, Kemenag). Matches are returned in Mushaf
/// order, capped by `limit` (default/cap 50, clamped to 1..=50), with
/// `total_matches` counting every matching ayah.
pub fn search_ayahs(query: &str, limit: Option<usize>) -> AyahSearchResponse {
    let trimmed = query.trim();
    if trimmed.chars().count() < 2 {
        return AyahSearchResponse::default();
    }
    let tokens = query_tokens(query);
    if tokens.is_empty() {
        return AyahSearchResponse::default();
    }
    let cap = limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
    let surahs = all_surahs();
    let mut matches = Vec::new();
    let mut total_matches = 0usize;
    for surah in surahs.iter() {
        for ayah in &surah.ayahs {
            let matched_fields = matching_fields(ayah, &tokens);
            if matched_fields.is_empty() {
                continue;
            }
            total_matches += 1;
            if matches.len() < cap {
                matches.push(AyahSearchMatch {
                    surah_id: surah.id,
                    ayah_number: ayah.number,
                    surah_name_ar: surah.name_ar.clone(),
                    surah_name_en: surah.name_en.clone(),
                    surah_name_id: surah.name_id.clone(),
                    surah_name_transliteration: surah.name_transliteration.clone(),
                    matched_fields: matched_fields
                        .into_iter()
                        .map(|(field, text)| MatchedAyahField {
                            field,
                            text: text.to_owned(),
                        })
                        .collect(),
                });
            }
        }
    }
    AyahSearchResponse {
        matches,
        total_matches,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::quran::get_surah;

    // ── Normalization ───────────────────────────────────────────────────────

    #[test]
    fn normalize_lowercases_latin_text() {
        assert_eq!(
            normalize_text("In the NAME of Allah"),
            "in the name of allah"
        );
    }

    #[test]
    fn normalize_strips_arabic_harakat_and_tatweel() {
        assert_eq!(normalize_text("بِسْمِ"), "بسم");
        assert_eq!(normalize_text("مَـــرحبا"), "مرحبا");
    }

    #[test]
    fn normalize_folds_arabic_letter_variants() {
        assert_eq!(normalize_text("أإآٱٲٳ"), "اااااا");
        assert_eq!(normalize_text("مُوسَى"), "موسي");
        assert_eq!(normalize_text("رَحْمَة"), "رحمه");
        assert_eq!(normalize_text("مُؤْمِن"), "مومن");
        assert_eq!(normalize_text("بِئْسَ"), "بيس");
    }

    #[test]
    fn normalize_handles_mixed_script_and_bidi_marks() {
        assert_eq!(normalize_text("Aَbـc ٱلرَّحْمَٰن"), "abc الرحمن");
        assert_eq!(normalize_text("\u{200F}GOD\u{200E}"), "god");
    }

    #[test]
    fn normalize_keeps_punctuation_literal() {
        assert_eq!(normalize_text("Allah[1]!"), "allah[1]!");
    }

    #[test]
    fn query_tokens_split_whitespace_and_drop_empty_tokens() {
        assert_eq!(
            query_tokens("  God\tMerciful\n"),
            vec!["god".to_owned(), "merciful".to_owned()]
        );
        assert_eq!(
            query_tokens("إِيَّاكَ   نَعْبُدُ"),
            vec!["اياك".to_owned(), "نعبد".to_owned()]
        );
        assert!(query_tokens("   ").is_empty());
        assert!(query_tokens("...!?;,\u{200F}").is_empty());
        assert!(query_tokens("\u{064E}\u{0650}\u{0670}\u{0640}").is_empty());
    }

    // ── Matching ────────────────────────────────────────────────────────────

    #[test]
    fn latin_matching_is_case_insensitive() {
        let lower = search_ayahs("the worlds", None);
        let upper = search_ayahs("THE WORLDS", None);
        assert_eq!(lower, upper);
        assert!(!lower.matches.is_empty());
        assert!(lower
            .matches
            .iter()
            .any(|m| m.surah_id == 1 && m.ayah_number == 2));
    }

    #[test]
    fn arabic_matching_ignores_harakat_and_alef_variants() {
        let plain = search_ayahs("إياك نعبد", None);
        let vocalized = search_ayahs("إِيَّاكَ نَعْبُدُ", None);
        assert_eq!(plain, vocalized);
        assert_eq!(plain.total_matches, 1);
        assert_eq!(plain.matches.len(), 1);
        let matched = &plain.matches[0];
        assert_eq!((matched.surah_id, matched.ayah_number), (1, 5));
        let original = get_surah(1).expect("surah 1").ayahs[4].arabic.clone();
        assert_eq!(
            matched.matched_fields,
            vec![MatchedAyahField {
                field: AyahSearchField::Arabic,
                text: original,
            }]
        );

        // `ٱلْحَمْدُ` in the Uthmani text folds its alef wasla to plain alef.
        let hamd = search_ayahs("الحمد لله", None);
        assert!(hamd
            .matches
            .iter()
            .any(|m| m.surah_id == 1 && m.ayah_number == 2));
    }

    #[test]
    fn arabic_matching_folds_ta_marbuta_and_alef_maqsura() {
        let wife = search_ayahs("امرأة", None);
        assert!(wife
            .matches
            .iter()
            .any(|m| m.surah_id == 4 && m.ayah_number == 12));

        let ya_variant = search_ayahs("شىء", None);
        let ya_plain = search_ayahs("شيء", None);
        assert_eq!(ya_variant, ya_plain);
        assert!(ya_variant.total_matches > 0);
    }

    #[test]
    fn mixed_script_query_returns_no_matches() {
        let result = search_ayahs("Godبسم", None);
        assert!(result.matches.is_empty());
        assert_eq!(result.total_matches, 0);
    }

    #[test]
    fn token_and_requires_all_tokens_in_one_field() {
        let name = search_ayahs("name", None);
        assert!(name
            .matches
            .iter()
            .any(|m| m.surah_id == 1 && m.ayah_number == 1));
        let nama = search_ayahs("nama", None);
        assert!(nama
            .matches
            .iter()
            .any(|m| m.surah_id == 1 && m.ayah_number == 1));

        // 1:1 has "name" in Sahih/Clear and "nama" in Kemenag, but no single
        // field contains both tokens.
        let combined = search_ayahs("name nama", None);
        assert!(combined.matches.is_empty());
        assert_eq!(combined.total_matches, 0);
    }

    #[test]
    fn token_order_does_not_matter() {
        let natural = search_ayahs("Most Merciful", None);
        let reversed = search_ayahs("Merciful Most", None);
        assert_eq!(natural, reversed);
        assert!(!natural.matches.is_empty());
        assert!(natural
            .matches
            .iter()
            .any(|m| m.surah_id == 1 && m.ayah_number == 1));
    }

    #[test]
    fn regex_metacharacters_are_matched_literally() {
        assert_eq!(search_ayahs("God.*", None).total_matches, 0);
        assert_eq!(search_ayahs(".*+?[]()", None).total_matches, 0);
        assert_eq!(search_ayahs("^$", None).total_matches, 0);

        let literal = search_ayahs("Allah[1]", None);
        assert_eq!(literal.total_matches, 1);
        assert_eq!(literal.matches.len(), 1);
        let matched = &literal.matches[0];
        assert_eq!((matched.surah_id, matched.ayah_number), (1, 2));
        assert!(matched
            .matched_fields
            .iter()
            .any(|field| field.field == AyahSearchField::Sahih));
    }

    #[test]
    fn empty_short_and_normalization_empty_queries_return_no_matches() {
        for query in [
            "",
            " ",
            "\t\n",
            "a",
            "  a  ",
            "...",
            "!?",
            ".*+?[]()",
            "\u{064E}\u{0650}\u{0670}\u{0640}",
            "\u{200F}\u{200E}\u{061C}",
        ] {
            let result = search_ayahs(query, None);
            assert!(
                result.matches.is_empty(),
                "query {query:?} should return no matches"
            );
            assert_eq!(
                result.total_matches, 0,
                "query {query:?} should count no matches"
            );
        }
    }

    // ── Ordering, limits, totals, and response shape ────────────────────────

    #[test]
    fn results_are_in_mushaf_order() {
        let result = search_ayahs("the worlds", None);
        assert_eq!(result.total_matches, 54);
        assert_eq!(result.matches.len(), 50);
        assert_eq!(
            (result.matches[0].surah_id, result.matches[0].ayah_number),
            (1, 2)
        );
        assert!(result.matches.windows(2).all(|pair| {
            (pair[0].surah_id, pair[0].ayah_number) < (pair[1].surah_id, pair[1].ayah_number)
        }));
    }

    #[test]
    fn limit_defaults_to_50_and_clamps_out_of_range_values() {
        let default = search_ayahs("the", None);
        assert_eq!(default.matches.len(), 50);
        assert!(default.total_matches > 50);

        let capped = search_ayahs("the", Some(999));
        assert_eq!(capped.matches.len(), 50);
        assert_eq!(capped.total_matches, default.total_matches);

        assert_eq!(search_ayahs("the", Some(0)).matches.len(), 1);
        assert_eq!(search_ayahs("the", Some(1)).matches.len(), 1);
        assert_eq!(search_ayahs("the", Some(5)).matches.len(), 5);
        assert_eq!(search_ayahs("the", Some(50)).matches.len(), 50);
    }

    #[test]
    fn total_matches_counts_every_match_beyond_the_cap() {
        let expected_total = all_surahs()
            .iter()
            .flat_map(|surah| surah.ayahs.iter())
            .filter(|ayah| {
                [&ayah.arabic, &ayah.sahih, &ayah.clear, &ayah.kemenag]
                    .iter()
                    .any(|text| normalize_text(text).contains("merciful"))
            })
            .count();
        let result = search_ayahs("merciful", Some(5));
        assert_eq!(result.matches.len(), 5);
        assert_eq!(result.total_matches, expected_total);
        assert!(result.total_matches > 5);
    }

    #[test]
    fn match_includes_surah_identity_and_matched_fields_with_original_text() {
        let result = search_ayahs("Allah", None);
        let matched = result
            .matches
            .iter()
            .find(|m| m.surah_id == 1 && m.ayah_number == 1)
            .expect("1:1 must match Allah");
        let surah = get_surah(1).expect("surah 1");
        assert_eq!(matched.surah_name_ar, surah.name_ar);
        assert_eq!(matched.surah_name_en, surah.name_en);
        assert_eq!(matched.surah_name_id, surah.name_id);
        assert_eq!(
            matched.surah_name_transliteration,
            surah.name_transliteration
        );

        let ayah = &surah.ayahs[0];
        assert_eq!(
            matched.matched_fields,
            vec![
                MatchedAyahField {
                    field: AyahSearchField::Sahih,
                    text: ayah.sahih.clone(),
                },
                MatchedAyahField {
                    field: AyahSearchField::Kemenag,
                    text: ayah.kemenag.clone(),
                },
            ]
        );

        let arabic_result = search_ayahs("الله", None);
        let arabic_matched = arabic_result
            .matches
            .iter()
            .find(|m| m.surah_id == 1 && m.ayah_number == 1)
            .expect("1:1 must match Arabic Allah");
        assert_eq!(
            arabic_matched.matched_fields,
            vec![MatchedAyahField {
                field: AyahSearchField::Arabic,
                text: ayah.arabic.clone(),
            }]
        );
    }
}
