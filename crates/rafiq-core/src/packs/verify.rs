use minisign_verify::{Error as SignatureError, PublicKey, Signature};
use sha2::{Digest, Sha256};

use super::archive::{read_pack, ArchiveContents};
#[cfg(test)]
use super::archive::{MANIFEST_FILE, SIGNATURE_FILE};
use super::error::PackError;
use super::manifest::{compare_versions, PackId, PackManifest};
use super::validate::{
    validate_cities_payload, validate_daily_hijri_payload, validate_quran_payload,
};

/// The dedicated content-pack minisign public key. Only the public half lives
/// in the repository; the signing key stays strictly outside git.
pub const EMBEDDED_PUBLIC_KEY: &str = include_str!("public_key.pub");

/// A fully verified content pack: signed metadata plus its domain payload.
#[derive(Debug, Clone)]
pub struct VerifiedPack {
    pub manifest: PackManifest,
    pub payload: Vec<u8>,
}

/// Minisign-based verifier for `.rafiqpack` archives.
#[derive(Debug, Clone)]
pub struct PackVerifier {
    public_key: String,
}

impl PackVerifier {
    /// Build a verifier from a base64 minisign public key (`RW...`).
    pub fn new(public_key: impl Into<String>) -> Result<Self, PackError> {
        let public_key = public_key.into();
        PublicKey::from_base64(&public_key)
            .map_err(|error| PackError::InvalidPublicKey(error.to_string()))?;
        Ok(Self { public_key })
    }

    /// Alias of [`PackVerifier::new`], for callers that supply a key explicitly.
    pub fn with_public_key(public_key: impl Into<String>) -> Result<Self, PackError> {
        Self::new(public_key)
    }

    /// Verifier for the committed, signed baseline packs.
    pub fn embedded() -> Result<Self, PackError> {
        Self::new(EMBEDDED_PUBLIC_KEY.trim())
    }

    /// Verify signature, checksum, size and domain invariants of one pack.
    pub fn verify(&self, bytes: &[u8]) -> Result<VerifiedPack, PackError> {
        let contents = read_pack(bytes)?;
        verify_contents(&contents, &self.public_key)
    }
}

/// Convenience: verify a pack with the embedded repository key.
pub fn verify_pack(bytes: &[u8]) -> Result<VerifiedPack, PackError> {
    PackVerifier::embedded()?.verify(bytes)
}

/// Verify a pack with an explicitly supplied base64 public key.
pub fn verify_pack_with_key(bytes: &[u8], public_key: &str) -> Result<VerifiedPack, PackError> {
    PackVerifier::new(public_key)?.verify(bytes)
}

fn verify_contents(
    contents: &ArchiveContents,
    public_key: &str,
) -> Result<VerifiedPack, PackError> {
    let manifest = PackManifest::from_bytes(&contents.manifest_bytes)?;

    if contents.payload_name != manifest.payload_file {
        return Err(PackError::UnexpectedEntry(format!(
            "payload entry '{}' does not match manifest '{}'",
            contents.payload_name, manifest.payload_file
        )));
    }

    let key = PublicKey::from_base64(public_key)
        .map_err(|error| PackError::InvalidPublicKey(error.to_string()))?;
    let signature_text = std::str::from_utf8(&contents.signature_bytes)
        .map_err(|error| PackError::MalformedSignature(error.to_string()))?;
    let signature = Signature::decode(signature_text)
        .map_err(|error| PackError::MalformedSignature(error.to_string()))?;

    match key.verify(&contents.manifest_bytes, &signature, true) {
        Ok(()) => {}
        Err(SignatureError::UnexpectedKeyId) => return Err(PackError::SignatureWrongKey),
        Err(SignatureError::InvalidSignature) => return Err(PackError::SignatureInvalid),
        Err(error) => return Err(PackError::MalformedSignature(error.to_string())),
    }

    let expected_hex = hex_encode(Sha256::digest(&contents.payload));
    if expected_hex != manifest.payload_sha256 {
        return Err(PackError::ChecksumMismatch(format!(
            "expected {}, got {expected_hex}",
            manifest.payload_sha256
        )));
    }
    if contents.payload.len() as u64 != manifest.payload_bytes {
        return Err(PackError::PayloadBytesMismatch {
            expected: manifest.payload_bytes,
            actual: contents.payload.len() as u64,
        });
    }

    // `rafiq-core`'s package version tracks the app version (the
    // version-lockstep check keeps them equal) and is the same source
    // `storage::backup` uses for its `app_version` envelope field. The
    // `min_app_version` floor gates every pack type here, above the
    // pack-id match, so no arm can bypass it; equal or lower minimums
    // fall through to per-pack payload validation unchanged.
    let app_version = env!("CARGO_PKG_VERSION");
    if compare_versions(&manifest.min_app_version, app_version) == std::cmp::Ordering::Greater {
        return Err(PackError::Domain(format!(
            "{} pack requires app version >= {} (running {app_version})",
            manifest.pack_id, manifest.min_app_version
        )));
    }

    match manifest.pack_id {
        PackId::Quran => validate_quran_payload(&contents.payload)?,
        PackId::Cities => validate_cities_payload(&contents.payload)?,
        PackId::DailyHijri => {
            validate_daily_hijri_payload(&contents.payload)?;
        }
    }

    Ok(VerifiedPack {
        manifest,
        payload: contents.payload.clone(),
    })
}

fn hex_encode(bytes: impl AsRef<[u8]>) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let bytes = bytes.as_ref();
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(HEX[(byte >> 4) as usize] as char);
        out.push(HEX[(byte & 0x0f) as usize] as char);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::packs::archive::{build_zip, QURAN_PAYLOAD};
    use std::io::{Cursor, Write};
    use zip::{write::SimpleFileOptions, CompressionMethod, ZipWriter};

    const QURAN_PACK: &[u8] = include_bytes!("fixtures/quran.rafiqpack");
    const CITIES_PACK: &[u8] = include_bytes!("fixtures/cities.rafiqpack");
    const OTHER_KEY: &str = include_str!("fixtures/other.pub");
    const DEV_KEY: &str = include_str!("fixtures/dev.pub");
    const BASELINE_QURAN_PACK: &[u8] =
        include_bytes!("../../../../src-tauri/assets/packs/quran.rafiqpack");
    const BASELINE_CITIES_PACK: &[u8] =
        include_bytes!("../../../../src-tauri/assets/packs/cities.rafiqpack");
    const BASELINE_DAILY_HIJRI_PACK: &[u8] =
        include_bytes!("../../../../src-tauri/assets/packs/daily-hijri.rafiqpack");
    // Dedicated throwaway key for the min_app_version fixtures below; only
    // its public half is committed (same pattern as the dev/manager keys).
    const MINAPP_KEY: &str = include_str!("fixtures/minapp.pub");
    const MINAPP_HIGH_PACK: &[u8] = include_bytes!("fixtures/minapp-daily-hijri-high.rafiqpack");
    const MINAPP_EQUAL_PACK: &[u8] = include_bytes!("fixtures/minapp-daily-hijri-equal.rafiqpack");
    const MINAPP_LOW_PACK: &[u8] = include_bytes!("fixtures/minapp-daily-hijri-low.rafiqpack");

    /// Phase 1 fixtures are signed with the development key, not the
    /// dedicated content-pack key used for the shipped baseline packs.
    fn dev() -> PackVerifier {
        PackVerifier::with_public_key(DEV_KEY.trim()).unwrap()
    }

    /// Rebuild an archive with one entry replaced, preserving the other bytes.
    fn replace_entry(bytes: &[u8], name: &str, replacement: &[u8]) -> Vec<u8> {
        let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
        let mut entries: Vec<(String, Vec<u8>)> = Vec::new();
        for index in 0..archive.len() {
            let mut entry = archive.by_index(index).unwrap();
            let mut data = Vec::new();
            entry.read_to_end(&mut data).unwrap();
            entries.push((entry.name().unwrap().into_owned(), data));
        }
        for (entry_name, data) in &mut entries {
            if entry_name == name {
                *data = replacement.to_vec();
            }
        }
        let mut cursor = Cursor::new(Vec::new());
        {
            let mut writer = ZipWriter::new(&mut cursor);
            for (entry_name, data) in &entries {
                writer
                    .start_file(entry_name.clone(), SimpleFileOptions::default())
                    .unwrap();
                writer.write_all(data).unwrap();
            }
            writer.finish().unwrap();
        }
        cursor.into_inner()
    }

    use std::io::Read;

    #[test]
    fn verifies_script_signed_quran_fixture() {
        let verified = dev().verify(QURAN_PACK).unwrap();
        assert_eq!(verified.manifest.pack_id, PackId::Quran);
        assert_eq!(verified.manifest.version, "1.0.0");
        assert_eq!(
            verified.payload.len() as u64,
            verified.manifest.payload_bytes
        );
    }

    #[test]
    fn verifies_script_signed_cities_fixture() {
        let verified = dev().verify(CITIES_PACK).unwrap();
        assert_eq!(verified.manifest.pack_id, PackId::Cities);
    }

    #[test]
    fn rejects_wrong_key_and_invalid_signature() {
        assert!(matches!(
            verify_pack_with_key(QURAN_PACK, OTHER_KEY.trim()),
            Err(PackError::SignatureWrongKey)
        ));

        let broken_comment = replace_entry(QURAN_PACK, SIGNATURE_FILE, b"untrusted comment: x\n");
        assert!(matches!(
            dev().verify(&broken_comment),
            Err(PackError::MalformedSignature(_))
        ));
    }

    #[test]
    fn rejects_tampered_manifest_and_payload() {
        let contents = read_pack(QURAN_PACK).unwrap();
        let mut manifest: serde_json::Value =
            serde_json::from_slice(&contents.manifest_bytes).unwrap();
        manifest["version"] = serde_json::Value::from("9.9.9");
        let bytes = serde_json::to_vec(&manifest).unwrap();
        let tampered = replace_entry(QURAN_PACK, MANIFEST_FILE, &bytes);
        assert!(matches!(
            dev().verify(&tampered),
            Err(PackError::SignatureInvalid)
        ));

        let tampered = replace_entry(QURAN_PACK, QURAN_PAYLOAD, b"{}");
        assert!(matches!(
            dev().verify(&tampered),
            Err(PackError::ChecksumMismatch(_) | PackError::Domain(_))
        ));
    }

    #[test]
    fn rejects_payload_name_mismatch() {
        // A valid signed manifest whose payload entry has been renamed.
        let contents = read_pack(QURAN_PACK).unwrap();
        let bytes = build_zip(&[
            (
                MANIFEST_FILE,
                &contents.manifest_bytes,
                CompressionMethod::Deflated,
            ),
            (
                SIGNATURE_FILE,
                &contents.signature_bytes,
                CompressionMethod::Deflated,
            ),
            (
                "cities.json",
                &contents.payload,
                CompressionMethod::Deflated,
            ),
        ]);
        assert!(matches!(
            dev().verify(&bytes),
            Err(PackError::UnexpectedEntry(_))
        ));
    }

    #[test]
    fn embedded_key_verifies_real_baseline_packs() {
        let verifier = PackVerifier::embedded().unwrap();

        let quran = verifier.verify(BASELINE_QURAN_PACK).unwrap();
        assert_eq!(quran.manifest.pack_id, PackId::Quran);
        assert_eq!(quran.manifest.version, "1.0.0");
        assert_eq!(quran.manifest.payload_file, "quran.json");
        assert!(!quran.manifest.license.trim().is_empty());

        let cities = verifier.verify(BASELINE_CITIES_PACK).unwrap();
        assert_eq!(cities.manifest.pack_id, PackId::Cities);
        assert_eq!(cities.manifest.version, "1.0.0");
        assert_eq!(cities.manifest.payload_file, "cities.json");
        assert!(!cities.manifest.license.trim().is_empty());

        let daily_hijri = verifier.verify(BASELINE_DAILY_HIJRI_PACK).unwrap();
        assert_eq!(daily_hijri.manifest.pack_id, PackId::DailyHijri);
        assert_eq!(daily_hijri.manifest.version, "1.0.0");
        assert_eq!(daily_hijri.manifest.payload_file, "daily-hijri.json");
        assert!(!daily_hijri.manifest.license.trim().is_empty());

        // The development key must not verify the dedicated-key baselines.
        assert!(matches!(
            dev().verify(BASELINE_QURAN_PACK),
            Err(PackError::SignatureWrongKey)
        ));
    }

    #[test]
    fn daily_hijri_min_app_version_above_current_is_rejected() {
        let verifier = PackVerifier::with_public_key(MINAPP_KEY.trim()).unwrap();
        assert!(matches!(
            verifier.verify(MINAPP_HIGH_PACK),
            Err(PackError::Domain(message)) if message.contains("requires app version")
        ));
        // Equal to the current version (`1.6.1` at fixture time) and lower
        // both verify; a future version bump only turns equal into lower.
        assert!(verifier.verify(MINAPP_EQUAL_PACK).is_ok());
        assert!(verifier.verify(MINAPP_LOW_PACK).is_ok());
    }

    #[test]
    fn hex_encode_is_lowercase() {
        assert_eq!(hex_encode([0x00, 0x0f, 0xa0, 0xff]), "000fa0ff");
    }
}
