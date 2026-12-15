//! Laporan KPI dan ekspor CSV untuk rentang tanggal (WIB).

use crate::{
    error::AppError,
    services::auth::{require_staff, AuthUser},
    state::AppState,
};
use axum::{
    extract::{Query, State},
    Json,
};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{FromRow, PgPool};

/// Filter periode; `$1` = dari, `$2` = sampai (inklusif).
const IN_RANGE: &str = "(t.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1 AND $2";

#[derive(Deserialize)]
pub struct RangeQuery {
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
}

impl RangeQuery {
    /// Bawaan: 30 hari terakhir.
    fn range(&self) -> (NaiveDate, NaiveDate) {
        let today = (Utc::now() + Duration::hours(7)).date_naive();
        let to = self.to.unwrap_or(today);
        (self.from.unwrap_or(to - Duration::days(30)), to)
    }
}

#[derive(Serialize, FromRow)]
struct Count {
    label: String,
    total: i64,
}

#[derive(Serialize, FromRow)]
struct Technician {
    name: String,
    active: i64,
    resolved: i64,
    sla_met: i64,
    mttr_hours: Option<f64>,
}

#[derive(FromRow)]
struct Summary {
    total: i64,
    closed: i64,
    resolved: i64,
    resolution_met: i64,
    responded: i64,
    response_met: i64,
    reopened: i64,
    mtta_hours: Option<f64>,
    mttr_hours: Option<f64>,
}

async fn grouped(db: &PgPool, expr: &str, joins: &str, filter: &str, range: (NaiveDate, NaiveDate)) -> Result<Vec<Count>, AppError> {
    // `expr`, `joins`, dan `filter` hanya berasal dari konstanta di berkas ini.
    let sql = format!(
        "SELECT {expr} AS label, COUNT(*) AS total FROM tickets t {joins} WHERE {filter} AND {IN_RANGE}
         GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 20"
    );
    Ok(sqlx::query_as::<_, Count>(&sql).bind(range.0).bind(range.1).fetch_all(db).await?)
}

fn percent(part: i64, whole: i64) -> Option<f64> {
    (whole > 0).then(|| (part as f64 / whole as f64 * 1000.0).round() / 10.0)
}

fn round1(v: Option<f64>) -> Option<f64> {
    v.map(|v| (v * 10.0).round() / 10.0)
}

pub async fn reports_kpi(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<RangeQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let db = &state.db;
    let range = q.range();
    const REAL: &str = "t.status != 'spam'";

    let s: Summary = sqlx::query_as(&format!(
        "SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE t.status = 'closed') AS closed,
            COUNT(t.resolved_at) AS resolved,
            COUNT(*) FILTER (WHERE t.resolved_at <= t.resolution_due_at) AS resolution_met,
            COUNT(t.first_response_at) AS responded,
            COUNT(*) FILTER (WHERE t.first_response_at <= t.response_due_at) AS response_met,
            COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM ticket_events e WHERE e.ticket_id = t.id AND e.event = 'reopen')) AS reopened,
            (AVG(GREATEST(0, EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)))) / 3600.0)::float8 AS mtta_hours,
            (AVG(GREATEST(0, EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) - t.sla_paused_seconds)) FILTER (WHERE t.resolved_at IS NOT NULL) / 3600.0)::float8 AS mttr_hours
         FROM tickets t WHERE {REAL} AND {IN_RANGE}"
    ))
    .bind(range.0)
    .bind(range.1)
    .fetch_one(db)
    .await?;

    let (backlog, breached): (i64, i64) = sqlx::query_as(
        "SELECT COUNT(*), COUNT(*) FILTER (WHERE status IN ('open', 'in_progress') AND resolution_due_at < NOW())
         FROM tickets WHERE status IN ('open', 'in_progress', 'pending', 'review')",
    )
    .fetch_one(db)
    .await?;

    let (csat_avg, csat_count): (Option<f64>, i64) = sqlx::query_as(&format!(
        "SELECT AVG(f.rating)::float8, COUNT(*) FROM feedback f JOIN tickets t ON t.id = f.ticket_id WHERE {IN_RANGE}"
    ))
    .bind(range.0)
    .bind(range.1)
    .fetch_one(db)
    .await?;

    let (kb_yes, kb_votes): (i64, i64) = sqlx::query_as(
        "SELECT COALESCE(SUM(helpful_yes), 0)::BIGINT, COALESCE(SUM(helpful_yes + helpful_no), 0)::BIGINT
         FROM kb_articles WHERE is_published = TRUE",
    )
    .fetch_one(db)
    .await?;

    let technicians: Vec<Technician> = sqlx::query_as(&format!(
        "SELECT u.full_name AS name,
            COUNT(t.id) FILTER (WHERE t.status IN ('open', 'in_progress', 'pending', 'review')) AS active,
            COUNT(t.resolved_at) FILTER (WHERE {IN_RANGE}) AS resolved,
            COUNT(t.id) FILTER (WHERE t.resolved_at <= t.resolution_due_at AND {IN_RANGE}) AS sla_met,
            (AVG(GREATEST(0, EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) - t.sla_paused_seconds))
                FILTER (WHERE t.resolved_at IS NOT NULL AND {IN_RANGE}) / 3600.0)::float8 AS mttr_hours
         FROM users u
         LEFT JOIN tickets t ON t.assigned_to = u.id AND t.status != 'spam'
         WHERE u.role IN ('technician', 'admin', 'superadmin') AND u.is_active = TRUE
         GROUP BY u.id, u.full_name ORDER BY resolved DESC, active DESC, name"
    ))
    .bind(range.0)
    .bind(range.1)
    .fetch_all(db)
    .await?;
    let technicians: Vec<Technician> = technicians.into_iter().map(|mut t| { t.mttr_hours = round1(t.mttr_hours); t }).collect();

    Ok(Json(json!({
        "from": range.0,
        "to": range.1,
        "total": s.total,
        "resolved": s.resolved,
        "closed": s.closed,
        "active_backlog": backlog,
        "active_breached": breached,
        "mtta_hours": round1(s.mtta_hours),
        "mttr_hours": round1(s.mttr_hours),
        "sla_response": percent(s.response_met, s.responded),
        "sla_resolution": percent(s.resolution_met, s.resolved),
        "reopen_count": s.reopened,
        "reopen_rate": percent(s.reopened, s.resolved),
        "csat_avg": csat_avg.map(|v| (v * 100.0).round() / 100.0),
        "csat_count": csat_count,
        "kb_helpful_rate": percent(kb_yes, kb_votes),
        "kb_votes": kb_votes,
        "technicians": technicians,
        "by_status": grouped(db, "t.status", "", "TRUE", range).await?,
        "by_category": grouped(db, "c.name", "JOIN categories c ON c.id = t.category_id", REAL, range).await?,
        "by_location": grouped(db, "t.location", "", "t.status != 'spam' AND COALESCE(t.location, '') != ''", range).await?,
        "by_asset": grouped(db, "'[' || a.asset_tag || '] ' || a.name", "JOIN assets a ON a.id = t.asset_id", REAL, range).await?,
        "by_type": grouped(db, "t.ticket_type", "", REAL, range).await?,
        "by_reporter": grouped(db, "t.reporter_type", "", REAL, range).await?,
        "by_priority": grouped(db, "t.priority", "", REAL, range).await?,
    })))
}

#[derive(FromRow)]
struct ExportRow {
    ticket_number: String,
    title: String,
    ticket_type: String,
    category: String,
    urgency: String,
    priority: String,
    reporter_type: String,
    status: String,
    requester_name: String,
    location: Option<String>,
    created_at: DateTime<Utc>,
    first_response_at: Option<DateTime<Utc>>,
    resolved_at: Option<DateTime<Utc>>,
    closed_at: Option<DateTime<Utc>>,
    resolution_due_at: Option<DateTime<Utc>>,
    sla_paused_seconds: i32,
    rating: Option<i16>,
}

/// Sel CSV selalu dikutip; awalan rumus dinetralkan agar tidak dieksekusi spreadsheet.
fn cell(s: &str) -> String {
    let safe = if s.starts_with(['=', '+', '-', '@', '\t', '\r']) { format!("'{s}") } else { s.to_string() };
    format!("\"{}\"", safe.replace('"', "\"\""))
}

/// Waktu dalam WIB.
fn time(t: Option<DateTime<Utc>>) -> String {
    t.map(|t| (t + Duration::hours(7)).format("%Y-%m-%d %H:%M").to_string()).unwrap_or_default()
}

pub async fn reports_export(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<RangeQuery>,
) -> Result<impl axum::response::IntoResponse, AppError> {
    require_staff(&user)?;
    let (from, to) = q.range();

    let rows: Vec<ExportRow> = sqlx::query_as(&format!(
        "SELECT t.ticket_number, t.title, t.ticket_type, c.name AS category, t.urgency, t.priority, t.reporter_type,
                t.status, t.requester_name, t.location, t.created_at, t.first_response_at, t.resolved_at, t.closed_at,
                t.resolution_due_at, t.sla_paused_seconds, f.rating
         FROM tickets t
         JOIN categories c ON c.id = t.category_id
         LEFT JOIN feedback f ON f.ticket_id = t.id
         WHERE {IN_RANGE}
         ORDER BY t.id"
    ))
    .bind(from)
    .bind(to)
    .fetch_all(&state.db)
    .await?;

    let mut csv = String::from("\u{FEFF}Nomor,Judul,Jenis Tiket,Kategori,Urgensi,Prioritas,Jenis Pelapor,Status,Pelapor,Lokasi,Dibuat,Respons Pertama,Diperbaiki,Ditutup,Tenggat SLA,Total Jeda (menit),Status SLA,Rating CSAT\n");
    for r in &rows {
        let sla = match (r.resolved_at, r.resolution_due_at) {
            (Some(done), Some(due)) if done <= due => "Terpenuhi",
            (Some(_), Some(_)) => "Melewati SLA",
            _ => "",
        };
        let cells = [
            cell(&r.ticket_number), cell(&r.title), cell(&r.ticket_type), cell(&r.category), cell(&r.urgency),
            cell(&r.priority), cell(&r.reporter_type), cell(&r.status), cell(&r.requester_name),
            cell(r.location.as_deref().unwrap_or("")), time(Some(r.created_at)), time(r.first_response_at),
            time(r.resolved_at), time(r.closed_at), time(r.resolution_due_at), (r.sla_paused_seconds / 60).to_string(),
            sla.to_string(), r.rating.map(|v| v.to_string()).unwrap_or_default(),
        ];
        csv.push_str(&cells.join(","));
        csv.push('\n');
    }

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, actor_name, action, target) VALUES ($1, $2, 'reports.export', $3)")
        .bind(user.id)
        .bind(&user.full_name)
        .bind(format!("{from}..{to} ({} baris)", rows.len()))
        .execute(&state.db)
        .await;

    Ok((
        [
            (axum::http::header::CONTENT_TYPE, "text/csv; charset=utf-8".to_string()),
            (axum::http::header::CONTENT_DISPOSITION, format!("attachment; filename=\"tiket_{from}_{to}.csv\"")),
        ],
        csv,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_csv_cell_and_percent() {
        assert_eq!(cell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
        assert_eq!(percent(1, 3), Some(33.3));
        assert_eq!(percent(0, 0), None);
    }
}
