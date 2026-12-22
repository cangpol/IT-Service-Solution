use crate::{
    error::AppError,
    services::auth::{
        client_ip, hash_token, is_login_locked, new_session_token, record_login_attempt,
        verify_password, AuthUser,
    },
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
    /// Kode autentikator, diisi bila akun memakai MFA.
    pub code: Option<String>,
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
    let mfa_enabled: bool = sqlx::query_scalar("SELECT totp_enabled FROM users WHERE id = $1")
        .bind(user_id)
        .fetch_one(&state.db)
        .await?;
    if mfa_enabled {
        let Some(code) = payload.code.as_deref().filter(|c| !c.trim().is_empty()) else {
            return Ok(Json(json!({ "mfa_required": true })).into_response());
        };
        // Kode salah dihitung sebagai login gagal agar 6 digit tidak bisa ditebak beruntun.
        if !crate::services::mfa::consume_code(&state.db, user_id, code).await? {
            record_login_attempt(&state.db, &email, &ip, false).await;
            return Err(AppError::Unauthorized("Kode verifikasi salah atau sudah dipakai.".to_string()));
        }
    }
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
    )
        .into_response())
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
        "https://login.microsoftonline.com/{}/oauth2/v2.0/authorize?client_id={}&response_type=code&redirect_uri={}&response_mode=query&prompt=select_account&scope={}&state={}",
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
    mail: Option<String>,
    user_principal_name: Option<String>,
    display_name: Option<String>,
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
        .get("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName")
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

    // Akun Microsoft kampus yang belum terdaftar dibuat sebagai 'user'; peran lain hanya diberikan Admin.
    // Akun yang sudah ada (termasuk yang dinonaktifkan) tidak diubah. Hash "!" = tidak bisa login dengan password.
    let full_name: String = ms_user.display_name.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or(&email).chars().take(120).collect();
    let (uid, _) = new_session_token();
    sqlx::query(
        "INSERT INTO users (username, email, password_hash, full_name, role)
         SELECT $1, $2::text, '!', $3, 'user' WHERE NOT EXISTS (SELECT 1 FROM users WHERE LOWER(email) = $2::text)
         ON CONFLICT DO NOTHING",
    )
    .bind(format!("sso_{}", &uid[..32]))
    .bind(&email)
    .bind(&full_name)
    .execute(&state.db)
    .await?;
    let user_id: i64 = sqlx::query_scalar(
        "SELECT id FROM users WHERE LOWER(email) = $1 AND is_active = TRUE AND role IN ('superadmin', 'admin', 'technician', 'dosen', 'tendik', 'user')",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::Forbidden("Akun Anda dinonaktifkan. Hubungi Admin.".to_string()))?;

    // Lewat Microsoft berarti identitas sudah terbukti: tidak perlu ganti password sementara.
    // Password sementara dimatikan ('!') agar tidak bisa dipakai masuk lagi.
    sqlx::query("UPDATE users SET microsoft_linked = TRUE, force_password_reset = FALSE, password_hash = CASE WHEN force_password_reset THEN '!' ELSE password_hash END WHERE id = $1").bind(user_id).execute(&state.db).await?;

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
