use std::fmt;

use super::manifest::PackId;

/// Typed failures for content-pack inspection and verification.
///
/// Keeping each rejection reason distinct lets the IPC layer (Phase 4) turn a
/// verification failure into an actionable message rather than a generic
/// "invalid pack" error.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PackError {
    /// The bytes are not a readable zip archive.
    Archive(String),
    /// An archive entry is not one of the three permitted files.
    UnexpectedEntry(String),
    /// An archive entry uses an unsafe path (traversal, absolute or drive path).
    UnsafePath(String),
    /// An archive entry or the sum of all entries exceeds the size budget.
    TooLarge(String),
    /// A required archive entry is absent.
    MissingEntry(String),
    /// A required archive entry occurs more than once.
    DuplicateEntry(String),
    /// The manifest is malformed or violates the schema.
    Manifest(String),
    /// `format_version` is greater than the supported version.
    UnsupportedFormatVersion(u32),
    /// `pack_id` is not `quran` or `cities`.
    UnknownPackId(String),
    /// A version string is not strict `MAJOR.MINOR.PATCH`.
    InvalidVersion(String),
    /// The embedded/injected minisign public key cannot be decoded.
    InvalidPublicKey(String),
    /// The minisign document is malformed.
    MalformedSignature(String),
    /// The signature was produced by a different minisign key.
    SignatureWrongKey,
    /// The signature is well formed but does not match the manifest bytes.
    SignatureInvalid,
    /// The payload SHA-256 does not match the signed manifest.
    ChecksumMismatch(String),
    /// The payload byte count does not match the signed manifest.
    PayloadBytesMismatch { expected: u64, actual: u64 },
    /// A domain payload (Quran/Cities) failed its invariant checks.
    Domain(String),
    /// A filesystem operation failed while reading, staging or committing a pack.
    Io(String),
    /// The state sidecar could not be serialized or committed.
    State(String),
    /// The process-wide pack lock was poisoned or unavailable.
    Busy(String),
    /// A bundled baseline pack is missing or fails verification.
    BundledUnavailable(String),
    /// An import is not strictly newer than the active version.
    Downgrade { requested: String, active: String },
    /// Rollback was requested but no previous installed version exists.
    NoPrevious(PackId),
}

impl fmt::Display for PackError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Archive(detail) => write!(f, "invalid content-pack archive: {detail}"),
            Self::UnexpectedEntry(name) => write!(f, "unexpected archive entry: {name}"),
            Self::UnsafePath(name) => write!(f, "unsafe archive path: {name}"),
            Self::TooLarge(detail) => write!(f, "content pack exceeds size limit: {detail}"),
            Self::MissingEntry(name) => write!(f, "missing archive entry: {name}"),
            Self::DuplicateEntry(name) => write!(f, "duplicate archive entry: {name}"),
            Self::Manifest(detail) => write!(f, "invalid pack manifest: {detail}"),
            Self::UnsupportedFormatVersion(version) => {
                write!(f, "unsupported pack format_version: {version}")
            }
            Self::UnknownPackId(id) => write!(f, "unknown pack_id: {id}"),
            Self::InvalidVersion(version) => write!(f, "invalid semver version: {version}"),
            Self::InvalidPublicKey(detail) => {
                write!(f, "invalid content-pack public key: {detail}")
            }
            Self::MalformedSignature(detail) => write!(f, "malformed minisign signature: {detail}"),
            Self::SignatureWrongKey => write!(f, "pack signature was made by a different key"),
            Self::SignatureInvalid => write!(f, "pack signature does not verify"),
            Self::ChecksumMismatch(detail) => write!(f, "payload checksum mismatch: {detail}"),
            Self::PayloadBytesMismatch { expected, actual } => {
                write!(
                    f,
                    "payload byte count mismatch: expected {expected}, got {actual}"
                )
            }
            Self::Domain(detail) => write!(f, "invalid pack payload: {detail}"),
            Self::Io(detail) => write!(f, "content-pack filesystem error: {detail}"),
            Self::State(detail) => write!(f, "invalid content-pack state: {detail}"),
            Self::Busy(detail) => write!(f, "content-pack operation unavailable: {detail}"),
            Self::BundledUnavailable(detail) => {
                write!(f, "bundled content pack is unavailable: {detail}")
            }
            Self::Downgrade { requested, active } => write!(
                f,
                "pack version {requested} is not newer than the active version {active}; \
                 use rollback or reset instead"
            ),
            Self::NoPrevious(id) => {
                write!(
                    f,
                    "no previous installed {id} pack is available to roll back to"
                )
            }
        }
    }
}

impl std::error::Error for PackError {}
