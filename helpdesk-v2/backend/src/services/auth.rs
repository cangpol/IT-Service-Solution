use crate::{error::AppError, state::AppState};
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::FromRequestParts,
    http::{header, request::Parts},
};
use chrono::{Duration, Utc};
use rand::Rng;
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{FromRow, PgPool};

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct AuthUser {
    pub id: i64,
    pub username: String,
    pub email: String,
    pub full_name: String,
    pub identifier: Option<String>,
    pub department: Option<String>,
    pub phone: Option<String>,
    pub role: String,
    pub is_active: bool,
    pub force_password_reset: bool,
}

/// Peran (urut dari terendah). `lecturer` = Dosen/Tendik, `user` = Mahasiswa.
pub const ROLES: [&str; 5] = ["user", "lecturer", "technician", "admin", "superadmin"];
/// Peran yang hanya boleh diberikan/dikelola oleh Superadmin.
pub const ELEVATED_ROLES: [&str; 2] = ["admin", "superadmin"];

impl AuthUser {
    /// Teknisi, Admin, dan Superadmin: menangani tiket.
    pub fn is_staff(&self) -> bool {
        matches!(self.role.as_str(), "superadmin" | "admin" | "technician")
    }

    /// Admin dan Superadmin: katalog, pengguna, audit, verifikasi permintaan laptop.
    pub fn is_admin(&self) -> bool {
        matches!(self.role.as_str(), "superadmin" | "admin")
    }

    /// Superadmin: kelola akun Admin/Superadmin dan penandatangan surat (Kepala Biro IT).
    pub fn is_superadmin(&self) -> bool {
        self.role == "superadmin"
    }

    /// Dosen/Tendik: mengajukan permintaan laptop.
    pub fn is_lecturer(&self) -> bool {
        self.role == "lecturer"
    }
}

pub fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(e.to_string()))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn new_session_token() -> (String, String) {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill(&mut bytes);
    let raw = hex::encode(bytes);
    let hashed = hex::encode(Sha256::digest(raw.as_bytes()));
    (raw, hashed)
}

pub fn hash_token(raw: &str) -> String {
    hex::encode(Sha256::digest(raw.as_bytes()))
}

/// IP asli klien. `X-Real-IP` di-set nginx (menimpa kiriman klien) dan hanya dipercaya
/// bila koneksi datang dari proxy di jaringan lokal.
pub fn client_ip(headers: &axum::http::HeaderMap, peer: std::net::IpAddr) -> String {
    let from_proxy = match peer {
        std::net::IpAddr::V4(v4) => v4.is_loopback() || v4.is_private(),
        std::net::IpAddr::V6(v6) => v6.is_loopback(),
    };
    headers
        .get("x-real-ip")
        .filter(|_| from_proxy)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<std::net::IpAddr>().ok())
        .unwrap_or(peer)
        .to_string()
}

pub async fn is_login_locked(db: &PgPool, email: &str, ip: &str) -> Result<bool, AppError> {
    let since = Utc::now() - Duration::minutes(15);
    let by_email: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM auth_logins WHERE identifier = $1 AND success = FALSE AND created_at >= $2",
    )
    .bind(email)
    .bind(since)
    .fetch_one(db)
    .await?;

    let by_ip: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM auth_logins WHERE ip_address = $1 AND success = FALSE AND created_at >= $2",
    )
    .bind(ip)
    .bind(since)
    .fetch_one(db)
    .await?;

    Ok(by_email >= 5 || by_ip >= 20)
}

pub async fn record_login_attempt(db: &PgPool, identifier: &str, ip: &str, success: bool) {
    let _ = sqlx::query(
        "INSERT INTO auth_logins (identifier, ip_address, success) VALUES ($1, $2, $3)",
    )
    .bind(identifier)
    .bind(ip)
    .bind(success)
    .execute(db)
    .await;
}

pub fn extract_cookie(headers: &axum::http::HeaderMap, name: &str) -> Option<String> {
    let cookie_hdr = headers.get(header::COOKIE)?.to_str().ok()?;
    for part in cookie_hdr.split(';') {
        let mut kv = part.trim().splitn(2, '=');
        if kv.next()?.trim() == name {
            return Some(kv.next()?.trim().to_string());
        }
    }
    None
}

#[axum::async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let raw_token = extract_cookie(&parts.headers, "helpdesk_session")
            .ok_or_else(|| AppError::Unauthorized("Silakan masuk terlebih dahulu.".to_string()))?;
        let token_hash = hash_token(&raw_token);

        let user = sqlx::query_as::<_, AuthUser>(
            "SELECT u.id, u.username, u.email, u.full_name, u.identifier, u.department, u.phone, u.role, u.is_active, u.force_password_reset
             FROM sessions s
             JOIN users u ON u.id = s.user_id
             WHERE s.id = $1 AND s.expires_at > NOW()",
        )
        .bind(&token_hash)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::Unauthorized("Sesi berakhir atau tidak valid.".to_string()))?;

        if !user.is_active {
            return Err(AppError::Forbidden("Akun Anda dinonaktifkan. Hubungi administrator.".to_string()));
        }

        if user.force_password_reset && !matches!(parts.uri.path(), "/api/auth/me" | "/api/account/password") {
            return Err(AppError::Forbidden("Ganti password sementara Anda terlebih dahulu di menu Akun.".to_string()));
        }

        Ok(user)
    }
}

pub fn require_staff(user: &AuthUser) -> Result<(), AppError> {
    if !user.is_staff() {
        return Err(AppError::Forbidden("Akses khusus teknisi atau administrator.".to_string()));
    }
    Ok(())
}

pub fn require_admin(user: &AuthUser) -> Result<(), AppError> {
    if !user.is_admin() {
        return Err(AppError::Forbidden("Akses khusus administrator.".to_string()));
    }
    Ok(())
}

pub fn require_superadmin(user: &AuthUser) -> Result<(), AppError> {
    if !user.is_superadmin() {
        return Err(AppError::Forbidden("Akses khusus Superadmin.".to_string()));
    }
    Ok(())
}

pub fn require_lecturer(user: &AuthUser) -> Result<(), AppError> {
    if !user.is_lecturer() {
        return Err(AppError::Forbidden("Akses khusus Dosen/Tendik.".to_string()));
    }
    Ok(())
}

mod hex {
    pub fn encode(bytes: impl AsRef<[u8]>) -> String {
        bytes.as_ref().iter().map(|b| format!("{:02x}", b)).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::client_ip;
    use axum::http::HeaderMap;

    #[test]
    fn test_client_ip_trusts_header_only_from_local_proxy() {
        let mut h = HeaderMap::new();
        h.insert("x-real-ip", "203.0.113.9".parse().unwrap());
        assert_eq!(client_ip(&h, "172.18.0.2".parse().unwrap()), "203.0.113.9");
        assert_eq!(client_ip(&h, "8.8.8.8".parse().unwrap()), "8.8.8.8");
    }
}
