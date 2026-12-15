//! Aturan bisnis permintaan laptop Dosen/Tendik.
//!
//! Alur: `submitted` (Diajukan) -> `verified` (Spesifikasi diverifikasi) -> `approved` | `rejected`.
//! Pemohon dapat membatalkan (`cancelled`) selama belum diputuskan.

use chrono::{DateTime, Datelike, FixedOffset, Utc};
use rand::Rng;
use serde::Serialize;
use sqlx::PgPool;
use std::collections::HashMap;

pub const STATUSES: [(&str, &str); 5] = [
    ("submitted", "Diajukan"),
    ("verified", "Spesifikasi diverifikasi"),
    ("approved", "Disetujui"),
    ("rejected", "Ditolak"),
    ("cancelled", "Dibatalkan"),
];

pub const STAFF_TYPES: [(&str, &str); 2] = [("dosen", "Dosen"), ("tendik", "Tenaga Kependidikan")];

pub const USAGE_TYPES: [(&str, &str); 6] = [
    ("administrasi", "Administrasi & perkantoran"),
    ("pengajaran", "Pengajaran & presentasi"),
    ("riset", "Penelitian & analisis data"),
    ("multimedia", "Desain grafis / multimedia"),
    ("pemrograman", "Pemrograman / pengembangan sistem"),
    ("lainnya", "Lainnya"),
];

#[derive(Serialize, Clone, Copy)]
pub struct SpecTier {
    pub key: &'static str,
    pub label: &'static str,
    pub cpu: &'static str,
    pub ram: &'static str,
    pub storage: &'static str,
    pub display: &'static str,
    pub gpu: &'static str,
    pub os: &'static str,
    pub other: &'static str,
}

/// Paket spesifikasi acuan; Admin bisa menyesuaikan setiap kolom.
pub const SPEC_TIERS: [SpecTier; 4] = [
    SpecTier {
        key: "standar",
        label: "Standar (administrasi & pengajaran)",
        cpu: "Intel Core i5 / AMD Ryzen 5 generasi terbaru",
        ram: "8 GB DDR4/DDR5",
        storage: "SSD NVMe 512 GB",
        display: "14 inci Full HD (1920x1080)",
        gpu: "Grafis terintegrasi",
        os: "Windows 11 Pro (lisensi resmi)",
        other: "Wi-Fi 6, webcam HD, port HDMI & USB-C\nGaransi resmi minimal 2 tahun",
    },
    SpecTier {
        key: "menengah",
        label: "Menengah (riset & multitasking)",
        cpu: "Intel Core i7 / AMD Ryzen 7 generasi terbaru",
        ram: "16 GB DDR5",
        storage: "SSD NVMe 512 GB - 1 TB",
        display: "14-15,6 inci Full HD IPS",
        gpu: "Grafis terintegrasi (Iris Xe / Radeon)",
        os: "Windows 11 Pro (lisensi resmi)",
        other: "Wi-Fi 6, webcam HD, port HDMI & USB-C\nGaransi resmi minimal 2 tahun",
    },
    SpecTier {
        key: "tinggi",
        label: "Tinggi (multimedia & pemrograman)",
        cpu: "Intel Core i7/i9 / AMD Ryzen 7/9 seri H",
        ram: "32 GB DDR5",
        storage: "SSD NVMe 1 TB",
        display: "15,6-16 inci QHD, 100% sRGB",
        gpu: "GPU diskrit NVIDIA RTX 4060 8 GB atau setara",
        os: "Windows 11 Pro (lisensi resmi)",
        other: "Wi-Fi 6E, webcam HD, port HDMI & USB-C/Thunderbolt\nGaransi resmi minimal 2 tahun",
    },
    SpecTier {
        key: "kustom",
        label: "Kustom (isi manual)",
        cpu: "",
        ram: "",
        storage: "",
        display: "",
        gpu: "",
        os: "",
        other: "",
    },
];

pub fn label<'a>(list: &[(&'a str, &'a str)], key: &str) -> String {
    list.iter().find(|(k, _)| *k == key).map(|(_, v)| v.to_string()).unwrap_or_else(|| key.to_string())
}

pub fn is_key(list: &[(&str, &str)], key: &str) -> bool {
    list.iter().any(|(k, _)| *k == key)
}

pub fn tier_label(key: &str) -> Option<&'static str> {
    SPEC_TIERS.iter().find(|t| t.key == key).map(|t| t.label)
}

pub fn is_open(status: &str) -> bool {
    matches!(status, "submitted" | "verified")
}

/// Kolom spesifikasi wajib sebelum disetujui: prosesor, RAM, penyimpanan, layar, OS.
pub fn has_complete_spec(fields: [&Option<String>; 5]) -> bool {
    fields.iter().all(|f| f.as_deref().map(str::trim).is_some_and(|v| !v.is_empty()))
}

const ROMAN: [&str; 12] = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

/// Contoh: 007/REK-LPT/BTI/XII/2026
pub fn letter_number(seq: i32, month: u32, year: i32, code: &str) -> String {
    format!("{:03}/{}/{}/{}", seq, code, ROMAN[(month as usize).clamp(1, 12) - 1], year)
}

/// Kode verifikasi 20 karakter tanpa huruf/angka yang mirip (0/O, 1/I).
pub fn new_verify_code() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    (0..20).map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char).collect()
}

/// Waktu lokal kampus (WIB) untuk tanggal surat dan nomor surat.
pub fn wib(t: DateTime<Utc>) -> DateTime<FixedOffset> {
    t.with_timezone(&FixedOffset::east_opt(7 * 3600).expect("offset WIB"))
}

const BULAN: [&str; 12] = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/// 12 Desember 2026
pub fn tanggal_id<T: Datelike>(d: &T) -> String {
    format!("{} {} {}", d.day(), BULAN[d.month0() as usize], d.year())
}

pub fn now_year_month() -> (i32, u32) {
    let n = wib(Utc::now());
    (n.year(), n.month())
}

/// Pengaturan surat (kop, kota, penandatangan) dari tabel `app_settings`.
pub async fn letter_settings(db: &PgPool) -> Result<HashMap<String, String>, sqlx::Error> {
    let rows: Vec<(String, String)> = sqlx::query_as("SELECT key, value FROM app_settings WHERE key LIKE 'letter.%'")
        .fetch_all(db)
        .await?;
    Ok(rows.into_iter().map(|(k, v)| (k.trim_start_matches("letter.").to_string(), v)).collect())
}

pub fn signature_dir(upload_dir: &str) -> std::path::PathBuf {
    std::path::Path::new(upload_dir).join("signatures")
}

/// Penandatangan siap bila nama dan file gambar tanda tangan tersedia.
pub fn signer_ready(settings: &HashMap<String, String>, upload_dir: &str) -> bool {
    let name = settings.get("signer_name").map(|s| s.trim()).unwrap_or("");
    let file = settings.get("signer_signature").map(|s| s.as_str()).unwrap_or("");
    !name.is_empty() && is_safe_file_name(file) && signature_dir(upload_dir).join(file).is_file()
}

/// Nama file tanda tangan dibuat server (ttd-<hex>.png|jpg); tolak nama lain untuk mencegah path traversal.
pub fn is_safe_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 120
        && name.starts_with("ttd-")
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.')
        && !name.contains("..")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letter_number_uses_roman_month() {
        assert_eq!(letter_number(7, 12, 2026, "REK-LPT/BTI"), "007/REK-LPT/BTI/XII/2026");
        assert_eq!(letter_number(120, 4, 2027, "X"), "120/X/IV/2027");
    }

    #[test]
    fn verify_code_is_random_and_unambiguous() {
        let a = new_verify_code();
        assert_eq!(a.len(), 20);
        assert!(a.chars().all(|c| c.is_ascii_uppercase() || ('2'..='9').contains(&c)));
        assert!(!a.contains('O') && !a.contains('I'));
        assert_ne!(a, new_verify_code());
    }

    #[test]
    fn workflow_guards() {
        assert!(is_open("submitted") && is_open("verified"));
        assert!(!is_open("approved") && !is_open("rejected") && !is_open("cancelled"));
        let s = |v: &str| Some(v.to_string());
        assert!(has_complete_spec([&s("i5"), &s("8 GB"), &s("512 GB"), &s("14\""), &s("Win 11")]));
        assert!(!has_complete_spec([&s("i5"), &s("8 GB"), &s("512 GB"), &s("14\""), &s("  ")]));
        assert!(!has_complete_spec([&None, &s("8 GB"), &s("512 GB"), &s("14\""), &s("Win 11")]));
    }

    #[test]
    fn safe_signature_names() {
        assert!(is_safe_file_name("ttd-0a1b2c.png"));
        assert!(!is_safe_file_name("../etc/passwd"));
        assert!(!is_safe_file_name("ttd-../../x.png"));
        assert!(!is_safe_file_name("logo.png"));
    }

    #[test]
    fn tanggal_indonesia() {
        let d = chrono::NaiveDate::from_ymd_opt(2026, 12, 12).unwrap();
        assert_eq!(tanggal_id(&d), "12 Desember 2026");
    }
}
