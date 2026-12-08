use std::collections::HashSet;
use std::io::{Cursor, Read};

use zip::{CompressionMethod, ZipArchive};

#[cfg(test)]
use std::io::Write;
#[cfg(test)]
use zip::{write::SimpleFileOptions, ZipWriter};

use super::error::PackError;
use super::manifest::{is_plain_filename, MAX_UNCOMPRESSED_BYTES};

pub(crate) const MANIFEST_FILE: &str = "manifest.json";
pub(crate) const SIGNATURE_FILE: &str = "manifest.json.minisig";
pub(crate) const QURAN_PAYLOAD: &str = "quran.json";
pub(crate) const CITIES_PAYLOAD: &str = "cities.json";
pub(crate) const DAILY_HIJRI_PAYLOAD: &str = "daily-hijri.json";

/// The three entries extracted from a verified archive shape.
#[derive(Debug)]
pub(crate) struct ArchiveContents {
    pub manifest_bytes: Vec<u8>,
    pub signature_bytes: Vec<u8>,
    pub payload: Vec<u8>,
    pub payload_name: String,
}

/// Read a `.rafiqpack` archive with a strict allowlist and size budget.
///
/// Nothing is written to disk: all entries are decoded into memory so a
/// malicious path can never reach the filesystem.
pub(crate) fn read_pack(bytes: &[u8]) -> Result<ArchiveContents, PackError> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|error| PackError::Archive(error.to_string()))?;

    let mut seen = HashSet::new();
    let mut manifest_bytes = None;
    let mut signature_bytes = None;
    let mut payload = None;
    let mut payload_name = None;
    let mut declared_total = 0u64;
    let mut actual_total = 0u64;

    for index in 0..archive.len() {
        let entry = archive
            .by_index(index)
            .map_err(|error| PackError::Archive(error.to_string()))?;
        let name = entry
            .name()
            .map_err(|error| PackError::Archive(error.to_string()))?
            .into_owned();

        // zip-slip and look-alike paths: only bare, dot-free filenames survive.
        if !is_plain_filename(&name) {
            return Err(PackError::UnsafePath(name));
        }
        if name != MANIFEST_FILE
            && name != SIGNATURE_FILE
            && name != QURAN_PAYLOAD
            && name != CITIES_PAYLOAD
            && name != DAILY_HIJRI_PAYLOAD
        {
            return Err(PackError::UnexpectedEntry(name));
        }
        if !seen.insert(name.clone()) {
            return Err(PackError::DuplicateEntry(name));
        }
        if entry.is_dir() || entry.is_symlink() || !entry.is_file() {
            return Err(PackError::UnexpectedEntry(name));
        }
        // A regular file must not carry executable/device/socket bits.
        if let Some(mode) = entry.unix_mode() {
            if mode & 0o170_000 != 0o100_000 {
                return Err(PackError::UnexpectedEntry(name));
            }
        }
        if entry.encrypted() {
            return Err(PackError::UnexpectedEntry(name));
        }
        match entry.compression() {
            CompressionMethod::Stored | CompressionMethod::Deflated => {}
            other => {
                return Err(PackError::Archive(format!(
                    "unsupported compression method for {name}: {other:?}"
                )))
            }
        }

        let declared = entry.size();
        if declared > MAX_UNCOMPRESSED_BYTES {
            return Err(PackError::TooLarge(format!(
                "entry {name} declares {declared} bytes"
            )));
        }
        declared_total = declared_total.saturating_add(declared);
        if declared_total > MAX_UNCOMPRESSED_BYTES {
            return Err(PackError::TooLarge(
                "combined entries exceed 32 MiB".to_owned(),
            ));
        }

        let remaining = MAX_UNCOMPRESSED_BYTES.saturating_sub(actual_total);
        let mut buffer = Vec::with_capacity(declared.min(remaining) as usize);
        entry
            .take(remaining.saturating_add(1))
            .read_to_end(&mut buffer)
            .map_err(|error| PackError::Archive(format!("cannot read {name}: {error}")))?;
        actual_total = actual_total.saturating_add(buffer.len() as u64);
        if actual_total > MAX_UNCOMPRESSED_BYTES {
            return Err(PackError::TooLarge(format!(
                "entry {name} expanded beyond 32 MiB"
            )));
        }

        match name.as_str() {
            MANIFEST_FILE => manifest_bytes = Some(buffer),
            SIGNATURE_FILE => signature_bytes = Some(buffer),
            QURAN_PAYLOAD | CITIES_PAYLOAD | DAILY_HIJRI_PAYLOAD => {
                if payload.is_some() {
                    return Err(PackError::UnexpectedEntry(name));
                }
                payload_name = Some(name);
                payload = Some(buffer);
            }
            _ => unreachable!("name was allowlisted"),
        }
    }

    Ok(ArchiveContents {
        manifest_bytes: manifest_bytes
            .ok_or_else(|| PackError::MissingEntry(MANIFEST_FILE.to_owned()))?,
        signature_bytes: signature_bytes
            .ok_or_else(|| PackError::MissingEntry(SIGNATURE_FILE.to_owned()))?,
        payload: payload.ok_or_else(|| PackError::MissingEntry("payload".to_owned()))?,
        payload_name: payload_name.expect("payload entry sets its name"),
    })
}

/// Build a zip archive in tests; kept here so every rejection test gets a
/// realistic archive rather than hand-written bytes.
#[cfg(test)]
pub(crate) fn build_zip(entries: &[(&str, &[u8], CompressionMethod)]) -> Vec<u8> {
    let mut cursor = Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut cursor);
        for (name, data, method) in entries {
            let options = SimpleFileOptions::default().compression_method(*method);
            writer
                .start_file(*name, options)
                .expect("start_file in test fixture");
            writer.write_all(data).expect("write in test fixture");
        }
        writer.finish().expect("finish in test fixture");
    }
    cursor.into_inner()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Rename an entry in both local and central headers (equal byte lengths).
    fn rename_entry(bytes: &mut [u8], from: &str, to: &str) {
        assert_eq!(from.len(), to.len());
        let mut found = 0;
        for start in 0..=bytes.len() - from.len() {
            let end = start + from.len();
            if bytes[start..end] == *from.as_bytes() {
                bytes[start..end].copy_from_slice(to.as_bytes());
                found += 1;
            }
        }
        assert!(found > 0, "placeholder not found");
    }

    /// Patch a central-directory compression method, bypassing `ZipWriter`'s
    /// refusal to emit unsupported methods in the first place.
    fn patch_central_method(bytes: &mut [u8], index: usize, method: u16) {
        let eocd = bytes
            .windows(4)
            .rposition(|window| window == 0x0605_4b50u32.to_le_bytes())
            .expect("EOCD signature");
        let count = u16::from_le_bytes([bytes[eocd + 10], bytes[eocd + 11]]) as usize;
        assert!(index < count);
        let mut offset =
            u32::from_le_bytes(bytes[eocd + 16..eocd + 20].try_into().unwrap()) as usize;
        for current in 0..=index {
            assert_eq!(&bytes[offset..offset + 4], &0x0201_4b50u32.to_le_bytes());
            if current == index {
                bytes[offset + 10..offset + 12].copy_from_slice(&method.to_le_bytes());
                return;
            }
            let name = u16::from_le_bytes([bytes[offset + 28], bytes[offset + 29]]) as usize;
            let extra = u16::from_le_bytes([bytes[offset + 30], bytes[offset + 31]]) as usize;
            let comment = u16::from_le_bytes([bytes[offset + 32], bytes[offset + 33]]) as usize;
            offset += 46 + name + extra + comment;
        }
    }

    /// Patch the central-directory uncompressed size of one entry.
    fn patch_central_size(bytes: &mut [u8], index: usize, size: u32) {
        let eocd = bytes
            .windows(4)
            .rposition(|window| window == 0x0605_4b50u32.to_le_bytes())
            .expect("EOCD signature");
        let mut offset =
            u32::from_le_bytes(bytes[eocd + 16..eocd + 20].try_into().unwrap()) as usize;
        for current in 0..=index {
            assert_eq!(&bytes[offset..offset + 4], &0x0201_4b50u32.to_le_bytes());
            if current == index {
                bytes[offset + 24..offset + 28].copy_from_slice(&size.to_le_bytes());
                return;
            }
            let name = u16::from_le_bytes([bytes[offset + 28], bytes[offset + 29]]) as usize;
            let extra = u16::from_le_bytes([bytes[offset + 30], bytes[offset + 31]]) as usize;
            let comment = u16::from_le_bytes([bytes[offset + 32], bytes[offset + 33]]) as usize;
            offset += 46 + name + extra + comment;
        }
    }

    fn valid_entries() -> Vec<(&'static str, &'static [u8], CompressionMethod)> {
        vec![
            (
                MANIFEST_FILE,
                br#"{"format_version":1}"#,
                CompressionMethod::Stored,
            ),
            (SIGNATURE_FILE, b"signature", CompressionMethod::Deflated),
            (QURAN_PAYLOAD, b"payload", CompressionMethod::Stored),
        ]
    }

    #[test]
    fn reads_exactly_three_allowlisted_entries() {
        let bytes = build_zip(&valid_entries());
        let contents = read_pack(&bytes).unwrap();
        assert_eq!(contents.manifest_bytes, br#"{"format_version":1}"#);
        assert_eq!(contents.signature_bytes, b"signature");
        assert_eq!(contents.payload, b"payload");
        assert_eq!(contents.payload_name, QURAN_PAYLOAD);
    }

    #[test]
    fn rejects_zip_slip_and_unexpected_entries() {
        for bad_name in [
            "../evil.txt",
            "/abs.txt",
            "C:\\evil.txt",
            "sub/payload.json",
            "extra.txt",
        ] {
            let mut entries = valid_entries();
            entries.push((bad_name, b"x", CompressionMethod::Stored));
            let bytes = build_zip(&entries);
            assert!(read_pack(&bytes).is_err(), "accepted {bad_name}");
        }
    }

    #[test]
    fn rejects_duplicate_and_missing_entries() {
        let placeholder = "AAAAAAAAAAAAA";
        let mut duplicate = valid_entries();
        duplicate[2].0 = placeholder;
        let mut bytes = build_zip(&duplicate);
        rename_entry(&mut bytes, placeholder, MANIFEST_FILE);
        // The zip crate rejects duplicate names while indexing; either the
        // archive error or our own duplicate check is a safe outcome.
        assert!(read_pack(&bytes).is_err(), "accepted a duplicate entry");

        let missing = &valid_entries()[..2];
        assert!(matches!(
            read_pack(&build_zip(missing)),
            Err(PackError::MissingEntry(_))
        ));
    }

    #[test]
    fn rejects_unsupported_compression() {
        let mut bytes = build_zip(&valid_entries());
        patch_central_method(&mut bytes, 2, 1); // legacy Shrink method
        assert!(matches!(read_pack(&bytes), Err(PackError::Archive(_))));
    }

    #[test]
    fn rejects_oversized_entries_before_reading() {
        let mut bytes = build_zip(&valid_entries());
        // 32 MiB + 1 declared for the payload, while the actual bytes stay tiny.
        patch_central_size(&mut bytes, 2, (MAX_UNCOMPRESSED_BYTES + 1) as u32);
        assert!(matches!(read_pack(&bytes), Err(PackError::TooLarge(_))));
    }

    #[test]
    fn rejects_dual_payload_archive() {
        let mut entries = valid_entries();
        entries.push((CITIES_PAYLOAD, b"[]", CompressionMethod::Stored));
        let bytes = build_zip(&entries);
        assert!(matches!(
            read_pack(&bytes),
            Err(PackError::UnexpectedEntry(name)) if name == CITIES_PAYLOAD
        ));
    }
}
