use crate::error::AppError;
use rand::Rng;
use sqlx::PgPool;
use std::path::Path;
use tokio::fs;

pub const MAX_FILES: usize = 10;
pub const MAX_SIZE: usize = 5 * 1024 * 1024;
pub const MAX_TOTAL: usize = 30 * 1024 * 1024;
pub const MAX_DIMENSION: u32 = 12000;

pub fn allowed_extension(ext: &str, bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    let ext_lower = ext.to_lowercase();
    let detected = infer::get(bytes).map(|k| k.mime_type());

    match ext_lower.as_str() {
        "jpg" | "jpeg" if detected == Some("image/jpeg") => Some(("image/jpeg", "jpg")),
        "png" if detected == Some("image/png") => Some(("image/png", "png")),
        "webp" if detected == Some("image/webp") => Some(("image/webp", "webp")),
        "pdf" if detected == Some("application/pdf") => Some(("application/pdf", "pdf")),
        "txt" | "log" if !bytes.contains(&0) => Some(("text/plain", "txt")),
        _ => None,
    }
}

pub async fn save_uploaded_file(
    db: &PgPool,
    upload_dir: &str,
    ticket_id: i64,
    message_id: Option<i64>,
    original_name: &str,
    bytes: &[u8],
    is_internal: bool,
) -> Result<(), AppError> {
    if bytes.len() > MAX_SIZE {
        return Err(AppError::BadRequest("Setiap file maksimal 5 MB.".to_string()));
    }
    let ext = Path::new(original_name)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("");

    let Some((mime, safe_ext)) = allowed_extension(ext, bytes) else {
        return Err(AppError::BadRequest(
            "Tipe file tidak diizinkan (hanya JPG, PNG, WEBP, PDF, TXT, LOG).".to_string(),
        ));
    };

    if mime.starts_with("image/") {
        // Baca dimensi dari header dulu: gambar raksasa ditolak tanpa di-decode.
        let dims = image::ImageReader::new(std::io::Cursor::new(bytes))
            .with_guessed_format()
            .map_err(image::ImageError::IoError)
            .and_then(|r| r.into_dimensions())
            .map_err(|_| AppError::BadRequest("File gambar tidak valid.".to_string()))?;
        if dims.0 < 1 || dims.1 < 1 || dims.0 > MAX_DIMENSION || dims.1 > MAX_DIMENSION {
            return Err(AppError::BadRequest("Dimensi gambar terlalu besar.".to_string()));
        }
    }

    let (files, total, status): (i64, i64, String) = sqlx::query_as(
        "SELECT COUNT(a.id), COALESCE(SUM(a.size), 0)::BIGINT, t.status
         FROM tickets t LEFT JOIN attachments a ON a.ticket_id = t.id
         WHERE t.id = $1 GROUP BY t.status",
    )
    .bind(ticket_id)
    .fetch_one(db)
    .await?;
    if status == "closed" || status == "spam" {
        return Err(AppError::BadRequest("Tiket sudah ditutup.".to_string()));
    }
    if files >= MAX_FILES as i64 || total as usize + bytes.len() > MAX_TOTAL {
        return Err(AppError::BadRequest("Batas lampiran tiket tercapai (10 file / 30 MB).".to_string()));
    }

    fs::create_dir_all(upload_dir)
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let mut rand_bytes = [0u8; 16];
    rand::thread_rng().fill(&mut rand_bytes);
    let hex_name: String = rand_bytes.iter().map(|b| format!("{:02x}", b)).collect();
    let stored_name = format!("{}.{}", hex_name, safe_ext);
    let target_path = Path::new(upload_dir).join(&stored_name);

    fs::write(&target_path, bytes)
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let safe_orig: String = original_name
        .chars()
        .map(|c| if c.is_alphanumeric() || "._- ".contains(c) { c } else { '_' })
        .take(190)
        .collect();

    sqlx::query(
        "INSERT INTO attachments (ticket_id, message_id, original_name, stored_name, mime, size, is_internal)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(ticket_id)
    .bind(message_id)
    .bind(safe_orig)
    .bind(stored_name)
    .bind(mime)
    .bind(bytes.len() as i32)
    .bind(is_internal)
    .execute(db)
    .await?;

    Ok(())
}
