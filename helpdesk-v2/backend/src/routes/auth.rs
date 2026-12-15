use crate::{
    error::AppError,
    services::auth::{
        client_ip, hash_password, hash_token, is_login_locked, new_session_token, record_login_attempt,
        verify_password, AuthUser,
    },
    services::notifier,
    state::AppState,
};
use axum::{
    extract::{ConnectInfo, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{Duration, Utc};
use serde::Deserialize;
use serde_json::json;
use std::net::SocketAddr;

#[derive(Deserialize)]
pub struct LoginPayload {
    pub email: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct RegisterPayload {
    pub full_name: String,
    pub identifier: String,
    pub department: String,
    pub email: String,
    pub phone: Option<String>,
    pub password: String,
}

pub async fn login(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(payload): Json<LoginPayload>,
) -> Result<impl IntoResponse, AppError> {
    let email = payload.email.trim().to_lowercase();
    let ip = client_ip(&headers, addr.ip());

    if is_login_locked(&state.db, &email, &ip).await? {
        return Err(AppError::TooManyRequests(
            "Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.".to_string(),
        ));
    }

    let row: Option<(i64, String, bool)> = sqlx::query_as(
        "SELECT id, password_hash, is_active FROM users WHERE LOWER(email) = $1",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?;

    let valid = match &row {
        Some((_, hash, active)) if *active => verify_password(&payload.password, hash),
        _ => false,
    };

    if !valid {
        record_login_attempt(&state.db, &email, &ip, false).await;
        return Err(AppError::Unauthorized("Email atau password salah.".to_string()));
    }

    let user_id = row.unwrap().0;
    record_login_attempt(&state.db, &email, &ip, true).await;

    let (raw_token, token_hash) = new_session_token();
    let expires = Utc::now() + Duration::days(7);
    sqlx::query("INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)")
        .bind(&token_hash)
        .bind(user_id)
        .bind(expires)
        .execute(&state.db)
        .await?;

    let user = sqlx::query_as::<_, AuthUser>(
        "SELECT id, username, email, full_name, identifier, department, phone, role, is_active, force_password_reset
         FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(&state.db)
    .await?;

    let cookie = state.config.session_cookie(&raw_token, 7 * 86400);

    Ok((
        [(header::SET_COOKIE, cookie)],
        Json(json!({ "user": user })),
    ))
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, AppError> {
    if let Some(raw) = crate::services::auth::extract_cookie(&headers, "helpdesk_session") {
        let token_hash = hash_token(&raw);
        let _ = sqlx::query("DELETE FROM sessions WHERE id = $1")
            .bind(token_hash)
            .execute(&state.db)
            .await;
    }

    let clear_cookie = state.config.session_cookie("", 0);
    Ok((
        StatusCode::OK,
        [(header::SET_COOKIE, clear_cookie)],
        Json(json!({ "ok": true })),
    ))
}

pub async fn me(user: AuthUser) -> Json<AuthUser> {
    Json(user)
}

pub async fn register_mahasiswa(
    State(state): State<AppState>,
    Json(payload): Json<RegisterPayload>,
) -> Result<impl IntoResponse, AppError> {
    if payload.full_name.trim().len() < 3 || payload.identifier.trim().len() < 4 || payload.password.len() < 10 {
        return Err(AppError::BadRequest(
            "Nama, NIM, dan password (minimal 10 karakter) wajib diisi dengan benar.".to_string(),
        ));
    }

    let email = payload.email.trim().to_lowercase();
    if !state.config.campus_email_domains.is_empty() {
        let domain = email.rsplit('@').next().unwrap_or("");
        if !state.config.campus_email_domains.iter().any(|d| d == domain) {
            return Err(AppError::BadRequest(format!(
                "Gunakan email kampus ({}) untuk mendaftar.",
                state.config.campus_email_domains.join(" / ")
            )));
        }
    }

    let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE LOWER(email) = $1")
        .bind(&email)
        .fetch_one(&state.db)
        .await?;
    if exists > 0 {
        return Err(AppError::BadRequest("Email sudah terdaftar.".to_string()));
    }

    if state.config.smtp_host.is_none() {
        return Err(AppError::BadRequest(
            "Pendaftaran mandiri belum tersedia. Masuk dengan Microsoft Office 365 atau hubungi Biro IT.".to_string(),
        ));
    }

    sqlx::query("DELETE FROM pending_registrations WHERE expires_at < NOW()")
        .execute(&state.db)
        .await?;
    let recent: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM pending_registrations WHERE email = $1")
        .bind(&email)
        .fetch_one(&state.db)
        .await?;
    if recent >= 3 {
        return Err(AppError::TooManyRequests(
            "Tautan verifikasi sudah dikirim beberapa kali. Periksa email Anda atau coba lagi besok.".to_string(),
        ));
    }

    let (raw_token, token_hash) = new_session_token();
    sqlx::query(
        "INSERT INTO pending_registrations (token_hash, email, password_hash, full_name, identifier, department, phone, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(&token_hash)
    .bind(&email)
    .bind(hash_password(&payload.password)?)
    .bind(payload.full_name.trim())
    .bind(payload.identifier.trim())
    .bind(payload.department.trim())
    .bind(payload.phone.as_deref().map(str::trim).filter(|s| !s.is_empty()))
    .bind(Utc::now() + Duration::hours(24))
    .execute(&state.db)
    .await?;

    notifier::send_async(
        state.config.clone(),
        email,
        "Verifikasi email pendaftaran IT Helpdesk".to_string(),
        format!(
            "Buka tautan berikut lalu tekan tombol verifikasi (berlaku 24 jam):\n{}/verifikasi-email?token={}\n\nAbaikan email ini bila Anda tidak mendaftar.\n\nIT Helpdesk UPITRA",
            state.config.frontend_url.trim_end_matches('/'),
            raw_token
        ),
    );

    Ok(Json(json!({ "message": "Tautan verifikasi telah dikirim ke email kampus Anda." })))
}

#[derive(Deserialize)]
pub struct VerifyEmailPayload {
    pub token: String,
}

pub async fn verify_email(
    State(state): State<AppState>,
    Json(payload): Json<VerifyEmailPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let invalid = || AppError::BadRequest("Tautan verifikasi tidak valid atau kedaluwarsa.".to_string());
    let mut tx = state.db.begin().await?;
    let email: String = sqlx::query_scalar(
        "SELECT email FROM pending_registrations WHERE token_hash = $1 AND expires_at > NOW()",
    )
    .bind(hash_token(payload.token.trim()))
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(invalid)?;

    // Username = email: dijamin unik tanpa perlu mencari nomor urut.
    let created = sqlx::query(
        "INSERT INTO users (username, email, password_hash, full_name, identifier, department, phone, role, is_active)
         SELECT LEFT(email, 60), email, password_hash, full_name, identifier, department, phone, 'user', TRUE
         FROM pending_registrations WHERE token_hash = $1
         ON CONFLICT DO NOTHING",
    )
    .bind(hash_token(payload.token.trim()))
    .execute(&mut *tx)
    .await?;
    sqlx::query("DELETE FROM pending_registrations WHERE email = $1")
        .bind(&email)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    if created.rows_affected() == 0 {
        return Err(AppError::BadRequest("Email sudah terdaftar. Silakan masuk.".to_string()));
    }
    Ok(Json(json!({ "message": "Email terverifikasi. Silakan masuk." })))
}

pub async fn sso_status(State(state): State<AppState>) -> Json<serde_json::Value> {
    let enabled = state.config.m365_client_id.is_some() && state.config.m365_client_secret.is_some();
    Json(json!({ "office365_enabled": enabled }))
}

pub async fn office365_login(State(state): State<AppState>) -> Result<impl IntoResponse, AppError> {
    let Some(client_id) = state.config.m365_client_id.as_deref() else {
        return Err(AppError::BadRequest(
            "SSO Office 365 belum dikonfigurasi (M365_CLIENT_ID kosong).".to_string(),
        ));
    };

    let (oauth_state, _) = new_session_token();
    let expires = Utc::now() + Duration::minutes(10);
    sqlx::query("INSERT INTO oauth_states (state, expires_at) VALUES ($1, $2)")
        .bind(&oauth_state)
        .bind(expires)
        .execute(&state.db)
        .await?;

    let authorize_url = format!(
        "https://login.microsoftonline.com/{}/oauth2/v2.0/authorize?client_id={}&response_type=code&redirect_uri={}&response_mode=query&scope={}&state={}",
        urlencoding::encode(&state.config.m365_tenant_id),
        urlencoding::encode(client_id),
        urlencoding::encode(&state.config.m365_redirect_uri),
        urlencoding::encode("openid profile email User.Read"),
        urlencoding::encode(&oauth_state),
    );

    let secure = if state.config.frontend_url.starts_with("https://") { "; Secure" } else { "" };
    let state_cookie = format!("helpdesk_sso={oauth_state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600{secure}");
    Ok((
        [(header::SET_COOKIE, state_cookie)],
        axum::response::Redirect::temporary(&authorize_url),
    ))
}

#[derive(Deserialize)]
pub struct OAuthCallbackQuery {
    pub code: Option<String>,
    pub state: Option<String>,
    pub error: Option<String>,
    pub error_description: Option<String>,
}

#[derive(Deserialize)]
struct MsTokenResponse {
    access_token: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MsGraphUser {
    display_name: Option<String>,
    mail: Option<String>,
    user_principal_name: Option<String>,
    department: Option<String>,
    mobile_phone: Option<String>,
}

pub async fn office365_callback(
    State(state): State<AppState>,
    headers: HeaderMap,
    axum::extract::Query(q): axum::extract::Query<OAuthCallbackQuery>,
) -> Result<impl IntoResponse, AppError> {
    if let Some(err) = q.error {
        let desc = q.error_description.unwrap_or(err);
        return Err(AppError::Unauthorized(format!("Login Office 365 dibatalkan: {}", desc)));
    }

    let Some(code) = q.code else {
        return Err(AppError::BadRequest("Kode otorisasi Office 365 tidak ditemukan.".to_string()));
    };
    let Some(oauth_state) = q.state else {
        return Err(AppError::BadRequest("Parameter state OAuth2 tidak ditemukan.".to_string()));
    };

    if crate::services::auth::extract_cookie(&headers, "helpdesk_sso").as_deref() != Some(oauth_state.as_str()) {
        return Err(AppError::Unauthorized("Sesi login Office 365 tidak cocok dengan browser ini.".to_string()));
    }

    // Validasi & hapus state sekali pakai (anti-CSRF)
    let deleted: Option<String> = sqlx::query_scalar(
        "DELETE FROM oauth_states WHERE state = $1 AND expires_at > NOW() RETURNING state",
    )
    .bind(&oauth_state)
    .fetch_optional(&state.db)
    .await?;

    if deleted.is_none() {
        return Err(AppError::Unauthorized("Sesi login Office 365 kedaluwarsa atau tidak valid.".to_string()));
    }

    let client_id = state
        .config
        .m365_client_id
        .as_deref()
        .ok_or_else(|| AppError::Internal("M365_CLIENT_ID tidak tersedia.".to_string()))?;
    let client_secret = state
        .config
        .m365_client_secret
        .as_deref()
        .ok_or_else(|| AppError::Internal("M365_CLIENT_SECRET tidak tersedia.".to_string()))?;

    let http = reqwest::Client::new();
    let token_url = format!(
        "https://login.microsoftonline.com/{}/oauth2/v2.0/token",
        state.config.m365_tenant_id
    );

    let token_res = http
        .post(&token_url)
        .form(&[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("code", code.as_str()),
            ("redirect_uri", state.config.m365_redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Gagal menghubungi Microsoft token endpoint: {}", e)))?;

    if !token_res.status().is_success() {
        return Err(AppError::Unauthorized("Gagal menukar kode otorisasi Office 365.".to_string()));
    }
    let ms_token: MsTokenResponse = token_res
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("Respon token Office 365 tidak valid: {}", e)))?;

    let me_res = http
        .get("https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName,department,mobilePhone")
        .bearer_auth(&ms_token.access_token)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Gagal mengambil profil Microsoft Graph: {}", e)))?;

    if !me_res.status().is_success() {
        return Err(AppError::Unauthorized("Gagal mengambil profil pengguna Office 365.".to_string()));
    }
    let ms_user: MsGraphUser = me_res
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("Profil Office 365 tidak valid: {}", e)))?;

    let email = ms_user
        .mail
        .or(ms_user.user_principal_name)
        .unwrap_or_default()
        .trim()
        .to_lowercase();
    if email.is_empty() || !email.contains('@') {
        return Err(AppError::Unauthorized("Email Office 365 tidak ditemukan.".to_string()));
    }

    if !state.config.campus_email_domains.is_empty() {
        let domain = email.rsplit('@').next().unwrap_or("");
        if !state.config.campus_email_domains.iter().any(|d| d == domain) {
            return Err(AppError::Forbidden(format!(
                "Akun Office 365 harus menggunakan domain kampus ({}).",
                state.config.campus_email_domains.join(" / ")
            )));
        }
    }

    let existing: Option<(i64, bool)> = sqlx::query_as(
        "SELECT id, is_active FROM users WHERE LOWER(email) = $1",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?;

    let user_id = match existing {
        Some((id, true)) => id,
        Some((_, false)) => {
            return Err(AppError::Forbidden("Akun Anda dinonaktifkan. Hubungi administrator.".to_string()));
        }
        None => {
            let full_name = ms_user
                .display_name
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| email.split('@').next().unwrap_or("Mahasiswa").to_string());
            let base_uname: String = email
                .split('@')
                .next()
                .unwrap_or("sso")
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '_' || *c == '-')
                .collect();
            let uname = format!("{}_{}", if base_uname.is_empty() { "sso" } else { &base_uname }, Utc::now().timestamp() % 10000);
            let random_pw = new_session_token().0;
            let pw_hash = hash_password(&random_pw)?;

            sqlx::query_scalar(
                "INSERT INTO users (username, email, password_hash, full_name, department, phone, role, is_active)
                 VALUES ($1, $2, $3, $4, $5, $6, 'user', TRUE) RETURNING id",
            )
            .bind(uname)
            .bind(&email)
            .bind(pw_hash)
            .bind(full_name.trim())
            .bind(ms_user.department.as_deref().map(str::trim))
            .bind(ms_user.mobile_phone.as_deref().map(str::trim))
            .fetch_one(&state.db)
            .await?
        }
    };

    let (raw_token, token_hash) = new_session_token();
    let expires = Utc::now() + Duration::days(7);
    sqlx::query("INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)")
        .bind(&token_hash)
        .bind(user_id)
        .bind(expires)
        .execute(&state.db)
        .await?;

    let cookie = state.config.session_cookie(&raw_token, 7 * 86400);
    let redirect_to = format!("{}/dashboard", state.config.frontend_url.trim_end_matches('/'));

    Ok((
        [(header::SET_COOKIE, cookie)],
        axum::response::Redirect::temporary(&redirect_to),
    ))
}
