//! Content pack schema, signature verification and domain validation.
//!
//! A `.rafiqpack` is a small allowlisted zip archive containing exactly:
//! `manifest.json`, `manifest.json.minisig` and one payload (`quran.json`,
//! `cities.json` or `daily-hijri.json`). The manifest's raw bytes are signed
//! with minisign; the
//! payload is protected by a SHA-256 digest recorded in that signed manifest.

mod archive;
mod error;
mod manager;
mod manifest;
mod validate;
mod verify;

pub use error::PackError;
pub use manager::{PackInspection, PackManager, PackSource, PackStatus, RecoveryNotice};
pub use manifest::{
    compare_versions, PackId, PackManifest, FORMAT_VERSION, MAX_UNCOMPRESSED_BYTES,
};
pub use validate::{
    validate_cities_payload, validate_daily_hijri_payload, validate_quran_payload,
    QURAN_AYAH_COUNT, QURAN_SURAH_COUNT,
};
pub use verify::{
    verify_pack, verify_pack_with_key, PackVerifier, VerifiedPack, EMBEDDED_PUBLIC_KEY,
};
