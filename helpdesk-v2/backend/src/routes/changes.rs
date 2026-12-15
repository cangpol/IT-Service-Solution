use crate::{
    error::AppError,
    services::auth::{require_admin, require_staff, AuthUser},
    state::AppState,
};
use axum::{
    extract::{Path, State},
    Json,
};
use chrono::{DateTime, Datelike, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;

#[derive(Serialize, sqlx::FromRow)]
pub struct ChangeRow {
    id: i64,
    change_number: String,
    title: String,
    description: String,
    change_type: String,
    risk: String,
    plan: String,
    rollback_plan: String,
    scheduled_at: Option<DateTime<Utc>>,
    status: String,
    problem_id: Option<i64>,
    requested_by: Option<i64>,
    requester_name: String,
    approver_name: Option<String>,
    decision_note: Option<String>,
    decided_at: Option<DateTime<Utc>>,
    result_note: Option<String>,
    completed_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
}

pub async fn list_changes(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<ChangeRow>>, AppError> {
    require_staff(&user)?;
    let rows = sqlx::query_as::<_, ChangeRow>("SELECT * FROM change_requests ORDER BY id DESC LIMIT 200")
        .fetch_all(&state.db)
        .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct CreateChange {
    title: String,
    description: String,
    change_type: String,
    risk: String,
    plan: String,
    rollback_plan: String,
    scheduled_at: Option<DateTime<Utc>>,
    problem_id: Option<i64>,
}

pub async fn create_change(
    State(state): State<AppState>,
    user: AuthUser,
    Json(p): Json<CreateChange>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    if [&p.title, &p.description, &p.plan, &p.rollback_plan].iter().any(|s| s.trim().is_empty()) {
        return Err(AppError::BadRequest("Judul, uraian, rencana, dan rencana pembatalan (rollback) wajib diisi.".to_string()));
    }
    // Standard change = pekerjaan rutin berisiko rendah yang sudah disetujui di muka.
    let standard = p.change_type == "standard";
    if standard && p.risk != "low" {
        return Err(AppError::BadRequest("Standard change hanya untuk risiko rendah.".to_string()));
    }
    let year = Utc::now().year();
    // shortcut: nomor dari MAX+1; dua pengajuan bersamaan bisa ditolak UNIQUE, cukup untuk tim kecil.
    let next: i64 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(SPLIT_PART(change_number, '-', 3)::BIGINT), 0) + 1 FROM change_requests WHERE change_number LIKE $1",
    )
    .bind(format!("CHG-{year}-%"))
    .fetch_one(&state.db)
    .await?;
    let number = format!("CHG-{year}-{next:04}");
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO change_requests (change_number, title, description, change_type, risk, plan, rollback_plan, scheduled_at, problem_id,
                                      requested_by, requester_name, status, approver_name, decided_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
                 CASE WHEN $12 THEN 'approved' ELSE 'submitted' END,
                 CASE WHEN $12 THEN 'Otomatis (standard change)' END,
                 CASE WHEN $12 THEN NOW() END)
         RETURNING id",
    )
    .bind(&number)
    .bind(p.title.trim())
    .bind(p.description.trim())
    .bind(&p.change_type)
    .bind(&p.risk)
    .bind(p.plan.trim())
    .bind(p.rollback_plan.trim())
    .bind(p.scheduled_at)
    .bind(p.problem_id)
    .bind(user.id)
    .bind(&user.full_name)
    .bind(standard)
    .fetch_one(&state.db)
    .await?;
    audit(&state, &user, "change.create", &number).await;
    Ok(Json(json!({ "id": id, "change_number": number })))
}

#[derive(Deserialize)]
pub struct ChangeAction {
    /// approve | reject | implemented | failed
    action: String,
    note: Option<String>,
}

pub async fn act_on_change(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(p): Json<ChangeAction>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let (number, requested_by): (String, Option<i64>) =
        sqlx::query_as("SELECT change_number, requested_by FROM change_requests WHERE id = $1")
            .bind(id)
            .fetch_one(&state.db)
            .await?;
    let note = p.note.as_deref().map(str::trim).filter(|s| !s.is_empty());

    let (sql, status) = match p.action.as_str() {
        "approve" | "reject" => {
            require_admin(&user)?;
            // Pemisahan tugas: pengaju tidak memutuskan sendiri (kecuali Superadmin, agar tim kecil tidak buntu).
            if requested_by == Some(user.id) && !user.is_superadmin() {
                return Err(AppError::Forbidden("Perubahan harus diputuskan oleh Admin lain.".to_string()));
            }
            if p.action == "reject" && note.is_none() {
                return Err(AppError::BadRequest("Alasan penolakan wajib diisi.".to_string()));
            }
            (
                "UPDATE change_requests SET status = $1, decision_note = $2, approver_name = $3, decided_at = NOW()
                 WHERE id = $4 AND status = 'submitted'",
                if p.action == "approve" { "approved" } else { "rejected" },
            )
        }
        "implemented" | "failed" => {
            if note.is_none() {
                return Err(AppError::BadRequest("Catatan hasil pelaksanaan wajib diisi.".to_string()));
            }
            (
                "UPDATE change_requests SET status = $1, result_note = $2 || ' (' || $3 || ')', completed_at = NOW()
                 WHERE id = $4 AND status = 'approved'",
                if p.action == "implemented" { "implemented" } else { "failed" },
            )
        }
        _ => return Err(AppError::BadRequest("Aksi tidak dikenal.".to_string())),
    };
    // Status awal diperiksa di WHERE agar dua keputusan bersamaan tidak saling menimpa.
    let done = sqlx::query(sql)
        .bind(status)
        .bind(note)
        .bind(&user.full_name)
        .bind(id)
        .execute(&state.db)
        .await?;
    if done.rows_affected() == 0 {
        return Err(AppError::BadRequest("Status perubahan tidak memungkinkan aksi ini.".to_string()));
    }
    audit(&state, &user, &format!("change.{}", p.action), &number).await;
    Ok(Json(json!({ "ok": true, "status": status })))
}

async fn audit(state: &AppState, user: &AuthUser, action: &str, target: &str) {
    crate::routes::admin::audit(&state.db, user, action, target).await;
}
