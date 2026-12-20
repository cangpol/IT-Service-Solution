use crate::{
    error::AppError,
    routes::admin::audit,
    services::{
        auth::{require_admin, AuthUser},
        notifier,
    },
    state::AppState,
};
use axum::{
    extract::{Path, State},
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{FromRow, PgPool};

const PRODUCTS: [(&str, &str); 6] = [
    ("windows", "Windows"),
    ("office365", "Microsoft Office 365"),
    ("adobe", "Adobe Creative Cloud"),
    ("canva", "Canva"),
    ("capcut", "CapCut"),
    ("other", ""),
];

#[derive(Serialize, FromRow)]
pub struct LicenseRequest {
    pub id: i64,
    pub product: String,
    pub product_name: String,
    pub reason: String,
    pub status: String,
    pub admin_note: Option<String>,
    pub decided_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub requester_name: String,
    pub requester_email: String,
    pub requester_role: String,
    pub reviewed_by_name: Option<String>,
}

const SELECT: &str = "SELECT l.id, l.product, l.product_name, l.reason, l.status, l.admin_note, l.decided_at, l.created_at,
    u.full_name AS requester_name, u.email AS requester_email, u.role AS requester_role, r.full_name AS reviewed_by_name
    FROM license_requests l JOIN users u ON u.id = l.user_id LEFT JOIN users r ON r.id = l.reviewed_by";

/// Pemohon: akun non-pengelola (User, Dosen, Tendik) yang pernah masuk dengan Microsoft.
async fn eligible(db: &PgPool, user: &AuthUser) -> Result<bool, AppError> {
    if user.is_staff() {
        return Ok(false);
    }
    Ok(sqlx::query_scalar("SELECT microsoft_linked FROM users WHERE id = $1").bind(user.id).fetch_one(db).await?)
}

pub async fn mine(State(state): State<AppState>, user: AuthUser) -> Result<Json<serde_json::Value>, AppError> {
    let rows = sqlx::query_as::<_, LicenseRequest>(&format!("{SELECT} WHERE l.user_id = $1 ORDER BY l.id DESC"))
        .bind(user.id)
        .fetch_all(&state.db)
        .await?;
    Ok(Json(json!({ "eligible": eligible(&state.db, &user).await?, "rows": rows })))
}

#[derive(Deserialize)]
pub struct CreatePayload {
    pub product: String,
    pub product_other: Option<String>,
    pub reason: String,
}

pub async fn create(State(state): State<AppState>, user: AuthUser, Json(p): Json<CreatePayload>) -> Result<Json<serde_json::Value>, AppError> {
    if !eligible(&state.db, &user).await? {
        return Err(AppError::Forbidden("Permintaan lisensi hanya untuk pengguna yang masuk dengan akun Microsoft.".to_string()));
    }
    let Some((key, label)) = PRODUCTS.iter().find(|(k, _)| *k == p.product) else {
        return Err(AppError::BadRequest("Pilih software.".to_string()));
    };
    let name = if *key == "other" { p.product_other.as_deref().unwrap_or("").trim() } else { label };
    if !(2..=80).contains(&name.chars().count()) {
        return Err(AppError::BadRequest("Tulis nama software (2-80 karakter).".to_string()));
    }
    let reason = p.reason.trim();
    if !(20..=2000).contains(&reason.chars().count()) {
        return Err(AppError::BadRequest("Keperluan 20 sampai 2000 karakter.".to_string()));
    }
    let id: i64 = sqlx::query_scalar("INSERT INTO license_requests (user_id, product, product_name, reason) VALUES ($1, $2, $3, $4) RETURNING id")
        .bind(user.id)
        .bind(key)
        .bind(name)
        .bind(reason)
        .fetch_one(&state.db)
        .await?;
    for email in notifier::staff_emails(&state.db).await {
        notifier::send_async(
            state.config.clone(),
            email,
            format!("[Lisensi] Permintaan baru: {name}"),
            format!("{} meminta lisensi {name}.\n\nIT Helpdesk UPITRA", user.full_name),
        );
    }
    Ok(Json(json!({ "ok": true, "id": id })))
}

pub async fn cancel(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>) -> Result<Json<serde_json::Value>, AppError> {
    let res = sqlx::query("UPDATE license_requests SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'submitted'")
        .bind(id)
        .bind(user.id)
        .execute(&state.db)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::BadRequest("Permintaan tidak ditemukan atau sudah diputuskan.".to_string()));
    }
    Ok(Json(json!({ "ok": true })))
}

pub async fn admin_list(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<LicenseRequest>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, LicenseRequest>(&format!("{SELECT} ORDER BY (l.status = 'submitted') DESC, l.id DESC LIMIT 200"))
        .fetch_all(&state.db)
        .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct ReviewPayload {
    pub action: String,
    pub note: Option<String>,
}

pub async fn review(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>, Json(p): Json<ReviewPayload>) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let (status, word) = match p.action.as_str() {
        "approve" => ("approved", "disetujui"),
        "reject" => ("rejected", "ditolak"),
        _ => return Err(AppError::BadRequest("Aksi tidak valid.".to_string())),
    };
    let note = p.note.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if status == "rejected" && note.is_none() {
        return Err(AppError::BadRequest("Tulis alasan penolakan.".to_string()));
    }
    let row: Option<(String, i64)> = sqlx::query_as(
        "UPDATE license_requests SET status = $1, admin_note = $2, reviewed_by = $3, decided_at = NOW()
         WHERE id = $4 AND status = 'submitted' RETURNING product_name, user_id",
    )
    .bind(status)
    .bind(note)
    .bind(user.id)
    .bind(id)
    .fetch_optional(&state.db)
    .await?;
    let Some((product, requester)) = row else {
        return Err(AppError::BadRequest("Permintaan tidak ditemukan atau sudah diputuskan.".to_string()));
    };
    audit(&state.db, &user, &format!("license.{}", p.action), &format!("#{id} {product}")).await;
    let email: String = sqlx::query_scalar("SELECT email FROM users WHERE id = $1").bind(requester).fetch_one(&state.db).await?;
    notifier::send_async(
        state.config.clone(),
        email,
        format!("[Lisensi] {product} {word}"),
        format!("Permintaan lisensi {product} Anda {word}.\n{}\n\nIT Helpdesk UPITRA", note.unwrap_or("")),
    );
    Ok(Json(json!({ "ok": true })))
}
