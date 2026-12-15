use crate::{
    error::AppError,
    routes::admin::audit,
    services::{
        auth::{verify_password, AuthUser},
        mfa,
    },
    state::AppState,
};
use axum::{extract::State, Json};
use serde::Deserialize;
use serde_json::json;

pub async fn status(State(state): State<AppState>, user: AuthUser) -> Result<Json<serde_json::Value>, AppError> {
    let enabled: bool = sqlx::query_scalar("SELECT totp_enabled FROM users WHERE id = $1")
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
    Ok(Json(json!({ "enabled": enabled })))
}

/// Buat secret baru (belum aktif sampai dibuktikan dengan satu kode).
pub async fn setup(State(state): State<AppState>, user: AuthUser) -> Result<Json<serde_json::Value>, AppError> {
    let (secret, url) = mfa::generate(&user.email)?;
    let done = sqlx::query("UPDATE users SET totp_secret = $1 WHERE id = $2 AND totp_enabled = FALSE")
        .bind(&secret)
        .bind(user.id)
        .execute(&state.db)
        .await?;
    if done.rows_affected() == 0 {
        return Err(AppError::BadRequest("MFA sudah aktif.".to_string()));
    }
    Ok(Json(json!({ "secret": secret, "url": url, "qr": mfa::qr_svg(&url)? })))
}

#[derive(Deserialize)]
pub struct CodePayload {
    code: String,
}

pub async fn enable(
    State(state): State<AppState>,
    user: AuthUser,
    Json(p): Json<CodePayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    if !mfa::consume_code(&state.db, user.id, &p.code).await? {
        return Err(AppError::BadRequest("Kode verifikasi salah atau sudah dipakai.".to_string()));
    }
    sqlx::query("UPDATE users SET totp_enabled = TRUE WHERE id = $1")
        .bind(user.id)
        .execute(&state.db)
        .await?;
    audit(&state.db, &user, "user.mfa_enable", &user.email).await;
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct DisablePayload {
    password: String,
    code: String,
}

pub async fn disable(
    State(state): State<AppState>,
    user: AuthUser,
    Json(p): Json<DisablePayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
    if !verify_password(&p.password, &hash) || !mfa::consume_code(&state.db, user.id, &p.code).await? {
        return Err(AppError::BadRequest("Password atau kode verifikasi salah.".to_string()));
    }
    sqlx::query("UPDATE users SET totp_enabled = FALSE, totp_secret = NULL, totp_last_step = NULL WHERE id = $1")
        .bind(user.id)
        .execute(&state.db)
        .await?;
    audit(&state.db, &user, "user.mfa_disable", &user.email).await;
    Ok(Json(json!({ "ok": true })))
}
