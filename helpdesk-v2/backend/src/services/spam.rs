use crate::error::AppError;
use chrono::{Duration, Utc};
use sqlx::PgPool;

pub const THRESHOLD: i32 = 50;
pub const MIN_FILL_SECONDS: i64 = 5;
pub const MAX_PER_EMAIL_DAY: i64 = 5;
pub const MAX_PER_IP_DAY: i64 = 10;

const KEYWORDS: &[&str] = &[
    "judi", "slot gacor", "togel", "casino", "poker online", "viagra", "cialis", "pinjol",
    "pinjaman cepat", "bitcoin", "crypto", "investasi cepat", "forex", "bokep", "porn", "xxx",
    "seo service", "backlink", "click here", "klik disini", "klik di sini", "whatsapp.com/",
    "wa.me/", "t.me/", "bit.ly", "tinyurl",
];

// Dicocokkan per kata utuh, agar "asuransi" tidak ikut terjaring.
const PROFANITY: &[&str] = &[
    "anjing", "anjir", "anjg", "asu", "babi", "bangsat", "bajingan", "brengsek", "kampret", "keparat",
    "kontol", "memek", "ngentot", "jancok", "jancuk", "goblok", "goblog", "tolol", "bego", "idiot",
    "tai", "taik", "setan", "monyet", "pelacur", "lonte", "fuck", "shit", "bitch", "asshole", "bastard",
];

/// Nama perangkat ringkas dari User-Agent. Browser tidak mengirim nama komputer maupun MAC address.
pub fn device_name(user_agent: &str) -> String {
    let pick = |list: &[(&str, &'static str)]| list.iter().find(|(k, _)| user_agent.contains(k)).map(|(_, v)| *v);
    let os = pick(&[("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Windows", "Windows"),
        ("Mac OS X", "Mac"), ("CrOS", "ChromeOS"), ("Linux", "Linux")]);
    let browser = pick(&[("Edg", "Edge"), ("OPR/", "Opera"), ("SamsungBrowser", "Samsung Internet"), ("Firefox", "Firefox"),
        ("FxiOS", "Firefox"), ("CriOS", "Chrome"), ("Chrome", "Chrome"), ("Safari", "Safari")]);
    format!("{} · {}", os.unwrap_or("Perangkat tidak dikenal"), browser.unwrap_or("browser lain"))
}

const DISPOSABLE: &[&str] = &[
    "mailinator.com", "guerrillamail.com", "tempmail.com", "10minutemail.com", "yopmail.com",
    "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com", "maildrop.cc",
    "throwawaymail.com",
];

pub async fn reject_if_invalid(
    db: &PgPool,
    email: &str,
    ip: &str,
    device_id: Option<&str>,
    title: &str,
    filled_seconds: Option<i64>,
    trusted: bool,
) -> Result<Option<String>, AppError> {
    let email_lower = email.trim().to_lowercase();

    let blocked: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM blocklist WHERE (type = 'email' AND value = $1) OR (type = 'ip' AND value = $2) OR (type = 'device' AND value = $3)",
    )
    .bind(&email_lower)
    .bind(ip)
    .bind(device_id)
    .fetch_one(db)
    .await?;

    if blocked > 0 {
        return Ok(Some(
            "Laporan dari akun/alamat ini tidak dapat diterima. Silakan hubungi Biro IT secara langsung."
                .to_string(),
        ));
    }

    if filled_seconds.map(|s| s < MIN_FILL_SECONDS).unwrap_or(false) {
        return Ok(Some(
            "Form terkirim terlalu cepat. Mohon periksa isian Anda lalu kirim kembali.".to_string(),
        ));
    }

    let since = Utc::now() - Duration::hours(24);
    let by_email: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tickets WHERE LOWER(requester_email) = $1 AND created_at >= $2",
    )
    .bind(&email_lower)
    .bind(since)
    .fetch_one(db)
    .await?;

    let email_limit = if trusted { 15 } else { MAX_PER_EMAIL_DAY };
    if by_email >= email_limit {
        return Ok(Some(
            "Batas pengiriman laporan harian untuk email ini tercapai. Coba lagi besok atau hubungi Biro IT."
                .to_string(),
        ));
    }

    if !trusted {
        let by_ip: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM tickets WHERE submit_ip = $1 AND created_at >= $2",
        )
        .bind(ip)
        .bind(since)
        .fetch_one(db)
        .await?;
        if by_ip >= MAX_PER_IP_DAY {
            return Ok(Some(
                "Terlalu banyak laporan dari jaringan Anda hari ini. Coba lagi nanti.".to_string(),
            ));
        }
    }

    let dupe: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tickets WHERE LOWER(requester_email) = $1 AND title = $2 AND created_at >= $3",
    )
    .bind(&email_lower)
    .bind(title)
    .bind(since)
    .fetch_one(db)
    .await?;

    if dupe > 0 {
        return Ok(Some(
            "Laporan dengan judul yang sama sudah Anda kirim dalam 24 jam terakhir. Gunakan Lacak Tiket untuk memantaunya."
                .to_string(),
        ));
    }

    Ok(None)
}

pub fn score_ticket(title: &str, description: &str, email: &str, phone: Option<&str>) -> (i32, Vec<String>) {
    let mut score = 0i32;
    let mut flags = Vec::new();
    let text = format!("{} {}", title, description).to_lowercase();

    for kw in KEYWORDS {
        if text.contains(kw) {
            score += 60;
            flags.push(format!("kata terlarang: {}", kw));
            break;
        }
    }

    if let Some(word) = text.split(|c: char| !c.is_alphanumeric()).find(|w| PROFANITY.contains(w)) {
        score += 60;
        flags.push(format!("bahasa tidak pantas: {word}"));
    }

    let link_count = text.matches("http://").count() + text.matches("https://").count() + text.matches("www.").count();
    if link_count >= 2 {
        score += 35;
        flags.push(format!("banyak tautan ({})", link_count));
    } else if link_count == 1 {
        score += 10;
        flags.push("berisi tautan".to_string());
    }

    if let Some(domain) = email.rsplit('@').next() {
        if DISPOSABLE.contains(&domain.to_lowercase().as_str()) {
            score += 40;
            flags.push("email sekali-pakai".to_string());
        }
    }

    if title.trim().to_lowercase() == description.trim().to_lowercase() {
        score += 25;
        flags.push("judul sama dengan uraian".to_string());
    }

    if description.chars().count() < 25 {
        score += 10;
        flags.push("uraian sangat singkat".to_string());
    }

    let letters: Vec<char> = text.chars().filter(|c| c.is_ascii_alphabetic()).collect();
    if letters.len() >= 20 {
        let vowels = letters
            .iter()
            .filter(|c| matches!(c, 'a' | 'e' | 'i' | 'o' | 'u'))
            .count();
        if (vowels as f64 / letters.len() as f64) < 0.18 {
            score += 30;
            flags.push("teks seperti acak".to_string());
        }
    }

    if let Some(ph) = phone {
        let digits: Vec<char> = ph.chars().filter(|c| c.is_ascii_digit()).collect();
        if digits.len() >= 7 && digits.iter().all(|&d| d == digits[0]) {
            score += 15;
            flags.push("nomor telepon tidak wajar".to_string());
        }
    }

    (score.min(100), flags)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_spam_scoring() {
        let (clean, _) = score_ticket(
            "Wifi gedung A tidak bisa tersambung",
            "Sejak pagi ini laptop saya tidak bisa terhubung ke Wi-Fi kampus di lantai 2.",
            "mhs@upitra.ac.id",
            Some("081234567890"),
        );
        assert!(clean < THRESHOLD);

        let (spam, flags) = score_ticket(
            "Slot gacor klik disini",
            "Kunjungi https://bit.ly/abc dan https://wa.me/123 untuk promo slot gacor",
            "bot@mailinator.com",
            Some("1111111111"),
        );
        assert!(spam >= THRESHOLD);
        assert!(!flags.is_empty());
    }

    #[test]
    fn test_profanity_whole_word_and_device_name() {
        let body = "Printer di ruang keuangan tidak bisa mencetak sejak pagi.";
        let (rude, _) = score_ticket("Printer rusak, dasar GOBLOK!", body, "a@upitra.ac.id", None);
        assert!(rude >= THRESHOLD);
        let (ok, _) = score_ticket("Klaim asuransi lewat sistem gagal", body, "a@upitra.ac.id", None);
        assert!(ok < THRESHOLD);
        let ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36 Edg/126";
        assert_eq!(device_name(ua), "Windows · Edge");
    }
}
