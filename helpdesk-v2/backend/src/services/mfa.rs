//! Kode sekali pakai (TOTP, RFC 6238) untuk login dua langkah.
use crate::error::AppError;
use sqlx::PgPool;
use totp_rs::{Builder, Secret, Totp};

fn totp(secret: Option<&str>, account: &str) -> Result<Totp, AppError> {
    let mut b = Builder::new().with_issuer(Some("UPITRA Helpdesk")).with_account_name(account);
    if let Some(s) = secret {
        b = b.with_secret(Secret::try_from_base32(s).map_err(|e| AppError::Internal(e.to_string()))?);
    }
    b.build().map_err(|e| AppError::Internal(e.to_string()))
}

/// Secret baru (base32) beserta URL `otpauth://` untuk aplikasi autentikator.
pub fn generate(account: &str) -> Result<(String, String), AppError> {
    let t = totp(None, account)?;
    let url = t.to_url().map_err(|e| AppError::Internal(e.to_string()))?;
    Ok((t.secret().to_base32(), url))
}

pub fn qr_svg(url: &str) -> Result<String, AppError> {
    let qr = qrcode::QrCode::new(url.as_bytes()).map_err(|e| AppError::Internal(e.to_string()))?;
    let w = qr.width();
    let mut path = String::new();
    for (i, c) in qr.to_colors().iter().enumerate() {
        if *c == qrcode::Color::Dark {
            path.push_str(&format!("M{} {}h1v1h-1z", i % w + 4, i / w + 4));
        }
    }
    let side = w + 8;
    Ok(format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {side} {side}\"><rect width=\"{side}\" height=\"{side}\" fill=\"#fff\"/><path d=\"{path}\" fill=\"#000\"/></svg>"
    ))
}

/// True bila kode benar dan belum pernah dipakai; kode langsung ditandai terpakai.
pub async fn consume_code(db: &PgPool, user_id: i64, code: &str) -> Result<bool, AppError> {
    let secret: Option<String> = sqlx::query_scalar("SELECT totp_secret FROM users WHERE id = $1")
        .bind(user_id)
        .fetch_one(db)
        .await?;
    let Some(secret) = secret else { return Ok(false) };
    let code: String = code.chars().filter(|c| !c.is_whitespace()).collect();
    let Some(step) = totp(Some(&secret), "user")?.check_current(&code) else { return Ok(false) };
    // Satu UPDATE bersyarat: dua permintaan bersamaan dengan kode sama, hanya satu yang lolos.
    let done = sqlx::query("UPDATE users SET totp_last_step = $1 WHERE id = $2 AND COALESCE(totp_last_step, 0) < $1")
        .bind(step as i64)
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(done.rows_affected() == 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generated_secret_round_trips() {
        let (secret, url) = generate("a@upitra.ac.id").unwrap();
        assert!(url.starts_with("otpauth://totp/"));
        let t = totp(Some(&secret), "a@upitra.ac.id").unwrap();
        assert!(t.check_current(&t.generate_current().to_string()).is_some());
        assert!(qr_svg(&url).unwrap().starts_with("<svg"));
    }
}
