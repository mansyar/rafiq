//! Rafiq core: Tauri-free domain logic shared by the desktop app.
//!
//! Nothing in this crate may depend on `tauri`, a `tauri-plugin-*`, or
//! app-specific OS glue (NFR-3). Bundled assets stay in `src-tauri/assets/` and
//! are mostly embedded with `include_str!` from the workspace-relative path;
//! Quran and City data load from signed baseline packs at runtime instead.

pub mod city;
pub mod daily;
pub mod hijri;
pub mod hijri_events;
pub mod log;
pub mod packs;
pub mod prayer;
pub mod quran;
pub mod recitation;
pub mod storage;
