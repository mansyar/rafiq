use std::cmp::Ordering;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::error::PackError;

/// The latest manifest schema version understood by this build.
pub const FORMAT_VERSION: u32 = 1;
/// Maximum allowed uncompressed size of any single entry, and of all entries.
pub const MAX_UNCOMPRESSED_BYTES: u64 = 32 * 1024 * 1024;

/// Identifier of a domain payload carried by a content pack.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PackId {
    Quran,
    Cities,
    DailyHijri,
}

impl PackId {
    /// Stable archive entry name for this pack's payload.
    pub fn payload_file(self) -> &'static str {
        match self {
            Self::Quran => "quran.json",
            Self::Cities => "cities.json",
            Self::DailyHijri => "daily-hijri.json",
        }
    }
}

impl std::fmt::Display for PackId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Quran => write!(f, "quran"),
            Self::Cities => write!(f, "cities"),
            Self::DailyHijri => write!(f, "daily-hijri"),
        }
    }
}

/// Signed metadata describing one content pack.
///
/// The exact serialized bytes of `manifest.json` are what minisign signs, so
/// every consumer must preserve the original bytes until the signature has
/// been checked.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackManifest {
    pub format_version: u32,
    pub pack_id: PackId,
    pub version: String,
    pub created_at: String,
    pub payload_file: String,
    pub payload_sha256: String,
    pub payload_bytes: u64,
    pub min_app_version: String,
    pub license: String,
}

impl PackManifest {
    /// Parse and schema-check a manifest from its exact JSON bytes.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, PackError> {
        let manifest: Self = serde_json::from_slice(bytes)
            .map_err(|error| PackError::Manifest(error.to_string()))?;
        manifest.validate()?;
        Ok(manifest)
    }

    /// Enforce the static schema invariants shared by all pack versions.
    pub fn validate(&self) -> Result<(), PackError> {
        if self.format_version != FORMAT_VERSION {
            if self.format_version > FORMAT_VERSION {
                return Err(PackError::UnsupportedFormatVersion(self.format_version));
            }
            return Err(PackError::Manifest(format!(
                "format_version {} is obsolete; expected {FORMAT_VERSION}",
                self.format_version
            )));
        }
        parse_semver(&self.version)?;
        parse_semver(&self.min_app_version)?;
        parse_timestamp(&self.created_at)?;

        let expected = self.pack_id.payload_file();
        if !is_plain_filename(&self.payload_file) || self.payload_file != expected {
            return Err(PackError::Manifest(format!(
                "payload_file must be '{expected}', got '{}'",
                self.payload_file
            )));
        }
        if self.payload_sha256.len() != 64
            || !self
                .payload_sha256
                .bytes()
                .all(|byte| byte.is_ascii_hexdigit())
        {
            return Err(PackError::Manifest(
                "payload_sha256 must be 64 lowercase hex characters".to_owned(),
            ));
        }
        if self.payload_sha256 != self.payload_sha256.to_ascii_lowercase() {
            return Err(PackError::Manifest(
                "payload_sha256 must use lowercase hex".to_owned(),
            ));
        }
        if self.payload_bytes > MAX_UNCOMPRESSED_BYTES {
            return Err(PackError::TooLarge(
                "declared payload_bytes exceeds the 32 MiB limit".to_owned(),
            ));
        }
        if self.license.trim().is_empty() {
            return Err(PackError::Manifest("license must not be empty".to_owned()));
        }
        Ok(())
    }

    /// Compare this manifest's version with another using semver ordering.
    pub fn compare_version(&self, other: &Self) -> Ordering {
        compare_versions(&self.version, &other.version)
    }
}

/// A path is safe only when it is a bare filename (no separators, no traversal,
/// no drive letter and no `.`/`..` component).
pub(crate) fn is_plain_filename(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains(':')
        && !name.starts_with('.')
        && !name.chars().any(|ch| ch.is_control())
        && Path::new(name).file_name().and_then(|v| v.to_str()) == Some(name)
}

/// Parse a strict `MAJOR.MINOR.PATCH` triple. Leading zeros are rejected.
pub(crate) fn parse_semver(version: &str) -> Result<(u64, u64, u64), PackError> {
    let invalid = || PackError::InvalidVersion(version.to_owned());
    let mut parts = version.split('.');
    let mut numbers = [0u64; 3];
    for slot in &mut numbers {
        let part = parts.next().ok_or_else(invalid)?;
        if part.is_empty()
            || (part.len() > 1 && part.starts_with('0'))
            || !part.bytes().all(|byte| byte.is_ascii_digit())
        {
            return Err(invalid());
        }
        *slot = part.parse::<u64>().map_err(|_| invalid())?;
    }
    if parts.next().is_some() {
        return Err(invalid());
    }
    Ok((numbers[0], numbers[1], numbers[2]))
}

/// Order two strict semver strings (`1.10.0` > `1.9.9`).
pub fn compare_versions(left: &str, right: &str) -> Ordering {
    let left = parse_semver(left).expect("versions used for comparison must be valid semver");
    let right = parse_semver(right).expect("versions used for comparison must be valid semver");
    left.cmp(&right)
}

/// Validate an RFC 3339 / ISO 8601 UTC timestamp.
fn parse_timestamp(value: &str) -> Result<(), PackError> {
    chrono::DateTime::parse_from_rfc3339(value)
        .map(|_| ())
        .map_err(|error| PackError::Manifest(format!("created_at is not RFC 3339: {error}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn manifest() -> PackManifest {
        PackManifest {
            format_version: 1,
            pack_id: PackId::Quran,
            version: "1.2.0".to_owned(),
            created_at: "2026-12-07T00:00:00Z".to_owned(),
            payload_file: "quran.json".to_owned(),
            payload_sha256: "a".repeat(64),
            payload_bytes: 12,
            min_app_version: "1.6.0".to_owned(),
            license: "MIT".to_owned(),
        }
    }

    #[test]
    fn semver_ordering_is_numeric() {
        assert_eq!(compare_versions("1.10.0", "1.9.9"), Ordering::Greater);
        assert_eq!(compare_versions("2.0.0", "10.0.0"), Ordering::Less);
        assert_eq!(compare_versions("1.2.3", "1.2.3"), Ordering::Equal);
    }

    #[test]
    fn invalid_versions_are_rejected() {
        for value in ["1.2", "1.2.3.4", "v1.2.3", "1.02.3", "1.2.x", ""] {
            assert!(
                parse_semver(value).is_err(),
                "accepted invalid version {value:?}"
            );
        }
    }

    #[test]
    fn manifest_rejects_unknown_pack_and_unsafe_payload_name() {
        let bytes = serde_json::to_vec(&manifest()).unwrap();
        let json = String::from_utf8(bytes)
            .unwrap()
            .replace("\"quran\"", "\"other\"");
        assert!(PackManifest::from_bytes(json.as_bytes()).is_err());

        let mut bad = manifest();
        bad.payload_file = "../quran.json".to_owned();
        assert!(matches!(bad.validate(), Err(PackError::Manifest(_))));
    }

    #[test]
    fn round_trip_serialization() {
        let manifest = manifest();
        let bytes = serde_json::to_vec(&manifest).unwrap();
        assert_eq!(PackManifest::from_bytes(&bytes).unwrap(), manifest);
    }
}
