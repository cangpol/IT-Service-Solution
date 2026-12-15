use crate::{
    error::AppError,
    services::auth::{require_admin, require_staff, AuthUser, ELEVATED_ROLES, ROLES},
    state::AppState,
};
use axum::{
    extract::{Path, Query, State},
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::FromRow;

#[derive(Serialize, FromRow)]
pub struct ProblemRow {
    pub id: i64,
    pub problem_number: String,
    pub title: String,
    pub status: String,
    pub root_cause: Option<String>,
    pub workaround: Option<String>,
    pub permanent_fix: Option<String>,
    pub created_at: DateTime<Utc>,
}

pub async fn list_problems(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<Vec<ProblemRow>>, AppError> {
    require_staff(&user)?;
    let rows = sqlx::query_as::<_, ProblemRow>(
        "SELECT id, problem_number, title, status, root_cause, workaround, permanent_fix, created_at FROM problems ORDER BY id DESC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct CreateProblemPayload {
    pub title: String,
    pub category_id: Option<i64>,
    pub root_cause: Option<String>,
    pub workaround: Option<String>,
}

pub async fn create_problem(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateProblemPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let year = Utc::now().format("%Y").to_string();
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM problems WHERE problem_number LIKE $1")
        .bind(format!("PRB-{}-%", year))
        .fetch_one(&state.db)
        .await?;
    let number = format!("PRB-{}-{:04}", year, count + 1);
    let status = if payload.workaround.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false) {
        "known_error"
    } else {
        "investigating"
    };

    let id: i64 = sqlx::query_scalar(
        "INSERT INTO problems (problem_number, title, category_id, status, root_cause, workaround, assigned_to, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
    )
    .bind(&number)
    .bind(payload.title.trim())
    .bind(payload.category_id)
    .bind(status)
    .bind(payload.root_cause.as_deref().map(str::trim))
    .bind(payload.workaround.as_deref().map(str::trim))
    .bind(user.id)
    .bind(&user.full_name)
    .fetch_one(&state.db)
    .await?;

    Ok(Json(json!({ "id": id, "problem_number": number })))
}

#[derive(Deserialize)]
pub struct ReportQuery {
    pub days: Option<i64>,
}

pub async fn reports_kpi(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<ReportQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let days = q.days.unwrap_or(30).clamp(1, 365);

    let total: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tickets WHERE status != 'spam' AND created_at >= NOW() - ($1 || ' days')::INTERVAL",
    )
    .bind(days.to_string())
    .fetch_one(&state.db)
    .await?;

    let resolved: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tickets WHERE status != 'spam' AND resolved_at IS NOT NULL AND created_at >= NOW() - ($1 || ' days')::INTERVAL",
    )
    .bind(days.to_string())
    .fetch_one(&state.db)
    .await?;

    let active_backlog: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tickets WHERE status IN ('open', 'in_progress', 'pending')",
    )
    .fetch_one(&state.db)
    .await?;

    let active_breached: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tickets WHERE status IN ('open', 'in_progress') AND resolution_due_at IS NOT NULL AND resolution_due_at < NOW()",
    )
    .fetch_one(&state.db)
    .await?;

    let mttr_hours: Option<f64> = sqlx::query_scalar(
        "SELECT AVG(GREATEST(0, EXTRACT(EPOCH FROM (resolved_at - created_at)) - sla_paused_seconds) / 3600.0)
         FROM tickets WHERE status != 'spam' AND resolved_at IS NOT NULL AND created_at >= NOW() - ($1 || ' days')::INTERVAL",
    )
    .bind(days.to_string())
    .fetch_one(&state.db)
    .await?;

    let mtta_hours: Option<f64> = sqlx::query_scalar(
        "SELECT AVG(GREATEST(0, EXTRACT(EPOCH FROM (first_response_at - created_at))) / 3600.0)
         FROM tickets WHERE status != 'spam' AND first_response_at IS NOT NULL AND created_at >= NOW() - ($1 || ' days')::INTERVAL",
    )
    .bind(days.to_string())
    .fetch_one(&state.db)
    .await?;

    let csat_avg: Option<f64> = sqlx::query_scalar(
        "SELECT AVG(f.rating::float8) FROM feedback f JOIN tickets t ON t.id = f.ticket_id WHERE t.created_at >= NOW() - ($1 || ' days')::INTERVAL",
    )
    .bind(days.to_string())
    .fetch_one(&state.db)
    .await?;

    Ok(Json(json!({
        "days": days,
        "total": total,
        "resolved": resolved,
        "active_backlog": active_backlog,
        "active_breached": active_breached,
        "mtta_hours": mtta_hours.map(|v| (v * 10.0).round() / 10.0),
        "mttr_hours": mttr_hours.map(|v| (v * 10.0).round() / 10.0),
        "csat_avg": csat_avg.map(|v| (v * 100.0).round() / 100.0),
    })))
}

#[derive(Deserialize)]
pub struct HolidayPayload {
    pub holiday_date: chrono::NaiveDate,
    pub name: String,
}

pub async fn create_holiday(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<HolidayPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query(
        "INSERT INTO holidays (holiday_date, name) VALUES ($1, $2) ON CONFLICT (holiday_date) DO NOTHING",
    )
    .bind(payload.holiday_date)
    .bind(payload.name.trim())
    .execute(&state.db)
    .await?;

    Ok(Json(json!({ "ok": true })))
}

pub async fn delete_holiday(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query("DELETE FROM holidays WHERE id = $1")
        .bind(id)
        .execute(&state.db)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn show_problem(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let problem = sqlx::query_as::<_, ProblemRow>(
        "SELECT id, problem_number, title, status, root_cause, workaround, permanent_fix, created_at FROM problems WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Problem tidak ditemukan.".to_string()))?;

    let incidents: Vec<serde_json::Value> = sqlx::query_as::<_, (i64, String, String, String)>(
        "SELECT id, ticket_number, title, status FROM tickets WHERE problem_id = $1 ORDER BY id DESC",
    )
    .bind(id)
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, num, title, status)| json!({ "id": id, "ticket_number": num, "title": title, "status": status }))
    .collect();

    Ok(Json(json!({ "problem": problem, "incidents": incidents })))
}

#[derive(Deserialize)]
pub struct UpdateProblemPayload {
    pub title: Option<String>,
    pub status: String,
    pub root_cause: Option<String>,
    pub workaround: Option<String>,
    pub permanent_fix: Option<String>,
}

pub async fn update_problem(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(payload): Json<UpdateProblemPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    if !["investigating", "known_error", "resolved", "closed"].contains(&payload.status.as_str()) {
        return Err(AppError::BadRequest("Status Problem tidak valid.".to_string()));
    }
    let res = sqlx::query(
        "UPDATE problems SET
            title = COALESCE(NULLIF($1, ''), title),
            status = $2,
            root_cause = $3,
            workaround = $4,
            permanent_fix = $5,
            resolved_at = CASE WHEN $2 IN ('resolved', 'closed') THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
            updated_at = NOW()
         WHERE id = $6",
    )
    .bind(payload.title.as_deref().map(str::trim).unwrap_or(""))
    .bind(&payload.status)
    .bind(payload.root_cause.as_deref().map(str::trim).filter(|s| !s.is_empty()))
    .bind(payload.workaround.as_deref().map(str::trim).filter(|s| !s.is_empty()))
    .bind(payload.permanent_fix.as_deref().map(str::trim).filter(|s| !s.is_empty()))
    .bind(id)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Problem tidak ditemukan.".to_string()));
    }
    Ok(Json(json!({ "ok": true })))
}

pub async fn reports_export(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<ReportQuery>,
) -> Result<impl axum::response::IntoResponse, AppError> {
    require_staff(&user)?;
    let days = q.days.unwrap_or(30).clamp(1, 365);

    let rows: Vec<(String, String, String, String, String, String, String, Option<String>, DateTime<Utc>, Option<DateTime<Utc>>, i32)> =
        sqlx::query_as(
            "SELECT t.ticket_number, t.title, t.ticket_type, c.name, t.priority, t.status, t.requester_name, t.location, t.created_at, t.resolved_at, t.sla_paused_seconds
             FROM tickets t
             JOIN categories c ON c.id = t.category_id
             WHERE t.created_at >= NOW() - ($1 || ' days')::INTERVAL
             ORDER BY t.id",
        )
        .bind(days.to_string())
        .fetch_all(&state.db)
        .await?;

    let mut csv = String::from("\u{FEFF}Nomor,Judul,Jenis,Kategori,Prioritas,Status,Pelapor,Lokasi,Dibuat,Selesai,Jeda(menit)\n");
    let sanitize = |s: &str| -> String {
        let safe = if s.starts_with(['=', '+', '-', '@', '\t', '\r']) {
            format!("'{}", s)
        } else {
            s.to_string()
        };
        format!("\"{}\"", safe.replace('"', "\"\""))
    };

    for (num, title, ttype, cat, pri, stat, req, loc, created, resolved, paused) in &rows {
        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{},{}\n",
            sanitize(num),
            sanitize(title),
            sanitize(ttype),
            sanitize(cat),
            sanitize(pri),
            sanitize(stat),
            sanitize(req),
            sanitize(loc.as_deref().unwrap_or("-")),
            created.format("%Y-%m-%d %H:%M"),
            resolved.map(|d| d.format("%Y-%m-%d %H:%M").to_string()).unwrap_or_else(|| "-".to_string()),
            paused / 60
        ));
    }

    let _ = sqlx::query(
        "INSERT INTO audit_logs (actor_id, actor_name, action, target) VALUES ($1, $2, 'reports.export', $3)",
    )
    .bind(user.id)
    .bind(&user.full_name)
    .bind(format!("{} hari ({} baris)", days, rows.len()))
    .execute(&state.db)
    .await;

    Ok((
        [
            (axum::http::header::CONTENT_TYPE, "text/csv; charset=utf-8".to_string()),
            (axum::http::header::CONTENT_DISPOSITION, format!("attachment; filename=\"kpi_helpdesk_{}d.csv\"", days)),
        ],
        csv,
    ))
}

// ---- Admin Catalog (Categories, SLA, Announcements, Holidays) ----

pub async fn get_catalog(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let categories: Vec<serde_json::Value> = sqlx::query_as::<_, (i64, String, Option<String>, bool)>(
        "SELECT id, name, description, is_active FROM categories ORDER BY name",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, name, description, is_active)| json!({ "id": id, "name": name, "description": description, "is_active": is_active }))
    .collect();

    let sla: Vec<serde_json::Value> = sqlx::query_as::<_, (String, i32, i32)>(
        "SELECT priority, response_minutes, resolution_minutes FROM sla_policies ORDER BY id",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(priority, response_minutes, resolution_minutes)| json!({ "priority": priority, "response_minutes": response_minutes, "resolution_minutes": resolution_minutes }))
    .collect();

    let announcements: Vec<serde_json::Value> = sqlx::query_as::<_, (i64, String, String, String, bool)>(
        "SELECT id, title, message, severity, is_active FROM service_announcements ORDER BY id DESC",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, title, message, severity, is_active)| json!({ "id": id, "title": title, "message": message, "severity": severity, "is_active": is_active }))
    .collect();

    let holidays: Vec<serde_json::Value> = sqlx::query_as::<_, (i64, chrono::NaiveDate, String)>(
        "SELECT id, holiday_date, name FROM holidays ORDER BY holiday_date",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, holiday_date, name)| json!({ "id": id, "holiday_date": holiday_date, "name": name }))
    .collect();

    Ok(Json(json!({
        "categories": categories,
        "sla": sla,
        "announcements": announcements,
        "holidays": holidays,
    })))
}

#[derive(Deserialize)]
pub struct SaveCategoryPayload {
    pub id: Option<i64>,
    pub name: String,
    pub description: Option<String>,
    pub is_active: Option<bool>,
}

pub async fn save_category(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<SaveCategoryPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let active = payload.is_active.unwrap_or(true);
    if let Some(id) = payload.id {
        sqlx::query("UPDATE categories SET name = $1, description = $2, is_active = $3 WHERE id = $4")
            .bind(payload.name.trim())
            .bind(payload.description.as_deref().map(str::trim))
            .bind(active)
            .bind(id)
            .execute(&state.db)
            .await?;
    } else {
        sqlx::query("INSERT INTO categories (name, description, is_active) VALUES ($1, $2, $3)")
            .bind(payload.name.trim())
            .bind(payload.description.as_deref().map(str::trim))
            .bind(active)
            .execute(&state.db)
            .await?;
    }
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct SaveSlaPayload {
    pub priority: String,
    pub response_minutes: i32,
    pub resolution_minutes: i32,
}

pub async fn save_sla(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<SaveSlaPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    if payload.response_minutes < 1 || payload.resolution_minutes < payload.response_minutes {
        return Err(AppError::BadRequest("Nilai SLA tidak valid.".to_string()));
    }
    sqlx::query(
        "INSERT INTO sla_policies (priority, response_minutes, resolution_minutes) VALUES ($1, $2, $3)
         ON CONFLICT (priority) DO UPDATE SET response_minutes = $2, resolution_minutes = $3",
    )
    .bind(&payload.priority)
    .bind(payload.response_minutes)
    .bind(payload.resolution_minutes)
    .execute(&state.db)
    .await?;
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct SaveAnnouncementPayload {
    pub title: String,
    pub message: String,
    pub severity: String,
}

pub async fn save_announcement(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<SaveAnnouncementPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query("INSERT INTO service_announcements (title, message, severity, is_active, created_by) VALUES ($1, $2, $3, TRUE, $4)")
        .bind(payload.title.trim())
        .bind(payload.message.trim())
        .bind(&payload.severity)
        .bind(&user.full_name)
        .execute(&state.db)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn delete_announcement(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query("DELETE FROM service_announcements WHERE id = $1").bind(id).execute(&state.db).await?;
    Ok(Json(json!({ "ok": true })))
}

// ---- Admin Assets (CMDB) ----

pub async fn list_assets(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<serde_json::Value>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, (i64, String, String, String, String, String, Option<String>)>(
        "SELECT id, asset_tag, name, type, location, status, notes FROM assets ORDER BY location, name",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, asset_tag, name, rtype, location, status, notes)| {
        json!({ "id": id, "asset_tag": asset_tag, "name": name, "type": rtype, "location": location, "status": status, "notes": notes })
    })
    .collect();
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct SaveAssetPayload {
    pub asset_tag: String,
    pub name: String,
    pub rtype: String,
    pub location: String,
    pub status: String,
    pub notes: Option<String>,
}

pub async fn save_asset(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<SaveAssetPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query(
        "INSERT INTO assets (asset_tag, name, type, location, status, notes) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (asset_tag) DO UPDATE SET name = $2, type = $3, location = $4, status = $5, notes = $6, updated_at = NOW()",
    )
    .bind(payload.asset_tag.trim().to_uppercase())
    .bind(payload.name.trim())
    .bind(payload.rtype.trim())
    .bind(payload.location.trim())
    .bind(&payload.status)
    .bind(payload.notes.as_deref().map(str::trim).filter(|s| !s.is_empty()))
    .execute(&state.db)
    .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn delete_asset(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let used: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM tickets WHERE asset_id = $1").bind(id).fetch_one(&state.db).await?;
    if used > 0 {
        return Err(AppError::BadRequest("Aset sudah terhubung ke tiket, tidak dapat dihapus.".to_string()));
    }
    sqlx::query("DELETE FROM assets WHERE id = $1").bind(id).execute(&state.db).await?;
    Ok(Json(json!({ "ok": true })))
}

// ---- Admin Users, Blocklist, Audit, & Account ----

pub async fn list_users(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<AuthUser>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, AuthUser>(
        "SELECT id, username, email, full_name, identifier, department, phone, role, is_active, force_password_reset FROM users ORDER BY id",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct CreateUserPayload {
    pub full_name: String,
    pub email: String,
    pub role: String,
    pub identifier: Option<String>,
    pub department: Option<String>,
}

pub async fn create_user(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateUserPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    check_assignable_role(&user, &payload.role)?;
    let email = payload.email.trim().to_lowercase();
    let temp_pw = new_temp_password();
    let pw_hash = crate::services::auth::hash_password(&temp_pw)?;
    let uname = email.split('@').next().unwrap_or("user").to_string();

    sqlx::query(
        "INSERT INTO users (username, email, password_hash, full_name, identifier, department, role, is_active, force_password_reset)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, TRUE)",
    )
    .bind(format!("{}_{}", uname, chrono::Utc::now().timestamp() % 10000))
    .bind(&email)
    .bind(pw_hash)
    .bind(payload.full_name.trim())
    .bind(payload.identifier.as_deref().map(str::trim))
    .bind(payload.department.as_deref().map(str::trim))
    .bind(&payload.role)
    .execute(&state.db)
    .await?;

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, actor_name, action, target) VALUES ($1, $2, 'user.create', $3)")
        .bind(user.id)
        .bind(&user.full_name)
        .bind(format!("{} ({})", email, payload.role))
        .execute(&state.db)
        .await;

    Ok(Json(json!({ "ok": true, "temp_password": temp_pw })))
}

fn new_temp_password() -> String {
    format!("{}#7a", crate::services::ticket::new_tracking_token())
}

/// Akun target yang boleh dikelola: bukan akun sendiri, dan Admin/Superadmin hanya oleh Superadmin.
/// Mengembalikan email dan peran saat ini.
async fn manageable_user(db: &sqlx::PgPool, actor: &AuthUser, id: i64) -> Result<(String, String), AppError> {
    require_admin(actor)?;
    if id == actor.id {
        return Err(AppError::BadRequest("Tindakan ini tidak dapat dilakukan pada akun Anda sendiri.".to_string()));
    }
    let (email, role): (String, String) = sqlx::query_as("SELECT email, role FROM users WHERE id = $1")
        .bind(id)
        .fetch_optional(db)
        .await?
        .ok_or_else(|| AppError::NotFound("Akun tidak ditemukan.".to_string()))?;
    if ELEVATED_ROLES.contains(&role.as_str()) && !actor.is_superadmin() {
        return Err(AppError::Forbidden("Akun Admin/Superadmin hanya dapat diubah oleh Superadmin.".to_string()));
    }
    Ok((email, role))
}

async fn audit(db: &sqlx::PgPool, user: &AuthUser, action: &str, target: &str) {
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, actor_name, action, target) VALUES ($1, $2, $3, $4)")
        .bind(user.id)
        .bind(&user.full_name)
        .bind(action)
        .bind(target)
        .execute(db)
        .await;
}

pub async fn reset_user_password(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (email, _) = manageable_user(&state.db, &user, id).await?;
    let temp_pw = new_temp_password();
    let pw_hash = crate::services::auth::hash_password(&temp_pw)?;

    let mut tx = state.db.begin().await?;
    sqlx::query("UPDATE users SET password_hash = $1, force_password_reset = TRUE, updated_at = NOW() WHERE id = $2")
        .bind(pw_hash)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM sessions WHERE user_id = $1").bind(id).execute(&mut *tx).await?;
    tx.commit().await?;

    audit(&state.db, &user, "user.reset_password", &email).await;
    Ok(Json(json!({ "ok": true, "temp_password": temp_pw })))
}

/// Tiket dan permintaan laptop tetap tersimpan (nama/email sudah disalin); hanya tautan akun dilepas.
pub async fn delete_user(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (email, _) = manageable_user(&state.db, &user, id).await?;

    let mut tx = state.db.begin().await?;
    sqlx::query("DELETE FROM users WHERE id = $1").bind(id).execute(&mut *tx).await?;
    let supers: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE role = 'superadmin' AND is_active = TRUE")
        .fetch_one(&mut *tx)
        .await?;
    if supers < 1 {
        tx.rollback().await?;
        return Err(AppError::BadRequest("Harus tersisa minimal satu Superadmin aktif.".to_string()));
    }
    tx.commit().await?;

    audit(&state.db, &user, "user.delete", &email).await;
    Ok(Json(json!({ "ok": true })))
}

// ---- Admin Artikel Bantuan (KB) ----

#[derive(Serialize, FromRow)]
pub struct KbAdminRow {
    pub id: i64,
    pub title: String,
    pub category: String,
    pub excerpt: String,
    pub body: String,
    pub is_published: bool,
}

pub async fn list_kb(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<KbAdminRow>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, KbAdminRow>(
        "SELECT id, title, category, excerpt, body, is_published FROM kb_articles ORDER BY id DESC",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct SaveKbPayload {
    pub id: Option<i64>,
    pub title: String,
    pub category: String,
    pub excerpt: String,
    pub body: String,
    pub is_published: bool,
}

pub async fn save_kb(
    State(state): State<AppState>,
    user: AuthUser,
    Json(p): Json<SaveKbPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    for (label, value, max) in [("Judul", &p.title, 200), ("Kategori", &p.category, 100), ("Ringkasan", &p.excerpt, 300), ("Isi", &p.body, 20000)] {
        let len = value.trim().chars().count();
        if len == 0 || len > max {
            return Err(AppError::BadRequest(format!("{label} wajib diisi (maks. {max} karakter).")));
        }
    }

    let sql = match p.id {
        Some(_) => "UPDATE kb_articles SET title = $1, category = $2, excerpt = $3, body = $4, is_published = $5, updated_at = NOW() WHERE id = $6 RETURNING id",
        None => "INSERT INTO kb_articles (title, category, excerpt, body, is_published) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    };
    let mut query = sqlx::query_scalar::<_, i64>(sql)
        .bind(p.title.trim())
        .bind(p.category.trim())
        .bind(p.excerpt.trim())
        .bind(p.body.trim())
        .bind(p.is_published);
    if let Some(id) = p.id {
        query = query.bind(id);
    }
    let id = query
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Artikel tidak ditemukan.".to_string()))?;

    audit(&state.db, &user, if p.id.is_some() { "kb.update" } else { "kb.create" }, p.title.trim()).await;
    Ok(Json(json!({ "ok": true, "id": id })))
}

pub async fn delete_kb(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let title: String = sqlx::query_scalar("DELETE FROM kb_articles WHERE id = $1 RETURNING title")
        .bind(id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Artikel tidak ditemukan.".to_string()))?;
    audit(&state.db, &user, "kb.delete", &title).await;
    Ok(Json(json!({ "ok": true })))
}

/// Admin biasa hanya boleh memberi peran di bawah Admin; Superadmin boleh semua peran.
fn check_assignable_role(actor: &AuthUser, role: &str) -> Result<(), AppError> {
    if !ROLES.contains(&role) {
        return Err(AppError::BadRequest("Peran tidak valid.".to_string()));
    }
    if ELEVATED_ROLES.contains(&role) && !actor.is_superadmin() {
        return Err(AppError::Forbidden("Hanya Superadmin yang dapat memberi peran Admin atau Superadmin.".to_string()));
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct UpdateUserPayload {
    pub role: String,
    pub is_active: bool,
}

/// Ubah peran / status aktif akun. Akun Admin/Superadmin hanya dapat diubah oleh Superadmin,
/// akun sendiri tidak dapat diubah, dan minimal satu Superadmin aktif harus tersisa.
pub async fn update_user(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(payload): Json<UpdateUserPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (email, _) = manageable_user(&state.db, &user, id).await?;
    check_assignable_role(&user, &payload.role)?;

    let mut tx = state.db.begin().await?;
    sqlx::query("UPDATE users SET role = $1, is_active = $2, updated_at = NOW() WHERE id = $3")
        .bind(&payload.role)
        .bind(payload.is_active)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    let supers: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE role = 'superadmin' AND is_active = TRUE")
        .fetch_one(&mut *tx)
        .await?;
    if supers < 1 {
        tx.rollback().await?;
        return Err(AppError::BadRequest("Harus tersisa minimal satu Superadmin aktif.".to_string()));
    }
    if !payload.is_active {
        sqlx::query("DELETE FROM sessions WHERE user_id = $1").bind(id).execute(&mut *tx).await?;
    }
    tx.commit().await?;

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, actor_name, action, target) VALUES ($1, $2, 'user.update', $3)")
        .bind(user.id)
        .bind(&user.full_name)
        .bind(format!("{} role={} aktif={}", email, payload.role, payload.is_active))
        .execute(&state.db)
        .await;

    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct ChangePasswordPayload {
    pub current_password: String,
    pub new_password: String,
}

pub async fn change_own_password(
    State(state): State<AppState>,
    user: AuthUser,
    headers: axum::http::HeaderMap,
    Json(payload): Json<ChangePasswordPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    if payload.new_password.len() < 10 {
        return Err(AppError::BadRequest("Password baru minimal 10 karakter.".to_string()));
    }
    let old_hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
    if !crate::services::auth::verify_password(&payload.current_password, &old_hash) {
        return Err(AppError::BadRequest("Password saat ini salah.".to_string()));
    }
    if payload.new_password == payload.current_password {
        return Err(AppError::BadRequest("Password baru harus berbeda.".to_string()));
    }
    let pw_hash = crate::services::auth::hash_password(&payload.new_password)?;
    sqlx::query("UPDATE users SET password_hash = $1, force_password_reset = FALSE, updated_at = NOW() WHERE id = $2")
        .bind(pw_hash)
        .bind(user.id)
        .execute(&state.db)
        .await?;
    let current = crate::services::auth::extract_cookie(&headers, "helpdesk_session").unwrap_or_default();
    sqlx::query("DELETE FROM sessions WHERE user_id = $1 AND id <> $2")
        .bind(user.id)
        .bind(crate::services::auth::hash_token(&current))
        .execute(&state.db)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn list_blocklist(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<serde_json::Value>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, (i64, String, String, Option<String>, String, DateTime<Utc>)>(
        "SELECT id, type, value, reason, created_by, created_at FROM blocklist ORDER BY id DESC",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, rtype, value, reason, created_by, created_at)| {
        json!({ "id": id, "type": rtype, "value": value, "reason": reason, "created_by": created_by, "created_at": created_at })
    })
    .collect();
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct AddBlocklistPayload {
    pub rtype: String,
    pub value: String,
    pub reason: Option<String>,
}

pub async fn add_blocklist(State(state): State<AppState>, user: AuthUser, Json(payload): Json<AddBlocklistPayload>) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query("INSERT INTO blocklist (type, value, reason, created_by) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING")
        .bind(&payload.rtype)
        .bind(payload.value.trim().to_lowercase())
        .bind(payload.reason.as_deref().map(str::trim))
        .bind(&user.full_name)
        .execute(&state.db)
        .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn delete_blocklist(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    sqlx::query("DELETE FROM blocklist WHERE id = $1").bind(id).execute(&state.db).await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn list_audit(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<serde_json::Value>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, (i64, String, String, Option<String>, DateTime<Utc>)>(
        "SELECT id, actor_name, action, target, created_at FROM audit_logs ORDER BY id DESC LIMIT 200",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(id, actor_name, action, target, created_at)| {
        json!({ "id": id, "actor_name": actor_name, "action": action, "target": target, "created_at": created_at })
    })
    .collect();
    Ok(Json(rows))
}
