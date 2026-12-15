use crate::{
    error::AppError,
    services::{
        attachment,
        auth::{require_staff, AuthUser},
        notifier, spam,
        ticket::{
            allowed_transitions, compute_sla_dates, log_ticket_event, sla_state, PRIORITIES,
        },
    },
    state::AppState,
};
use axum::{
    extract::{Multipart, Path, Query, State},
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{FromRow, PgPool};

#[derive(Serialize, FromRow)]
pub struct TicketSummary {
    pub id: i64,
    pub ticket_number: String,
    pub title: String,
    pub category_id: i64,
    pub ticket_type: String,
    pub urgency: String,
    pub approval_status: String,
    pub priority: String,
    pub status: String,
    pub requester_name: String,
    pub reporter_type: String,
    pub resolution_due_at: Option<DateTime<Utc>>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub sla_paused_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub suspicious: bool,
}

#[derive(Serialize, FromRow)]
pub struct TicketDetail {
    pub id: i64,
    pub ticket_number: String,
    pub title: String,
    pub description: String,
    pub category_id: i64,
    pub problem_id: Option<i64>,
    pub ticket_type: String,
    pub urgency: String,
    pub approval_status: String,
    pub approved_by: Option<String>,
    pub approved_at: Option<DateTime<Utc>>,
    pub approval_note: Option<String>,
    pub priority: String,
    pub status: String,
    pub requester_user_id: Option<i64>,
    pub requester_name: String,
    pub requester_email: String,
    pub requester_phone: Option<String>,
    pub requester_identifier: Option<String>,
    pub reporter_type: String,
    pub location: Option<String>,
    pub asset_id: Option<i64>,
    pub assigned_to: Option<i64>,
    pub response_due_at: Option<DateTime<Utc>>,
    pub resolution_due_at: Option<DateTime<Utc>>,
    pub sla_paused_at: Option<DateTime<Utc>>,
    pub sla_paused_seconds: i32,
    pub first_response_at: Option<DateTime<Utc>>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub closed_at: Option<DateTime<Utc>>,
    pub spam_score: i32,
    pub spam_flags: Option<String>,
    pub spam_reviewed: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize, FromRow)]
pub struct MessageRow {
    pub id: i64,
    pub sender_name: String,
    pub sender_type: String,
    pub body: String,
    pub is_internal: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize, FromRow)]
pub struct EventRow {
    pub id: i64,
    pub actor_name: String,
    pub event: String,
    pub detail: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize, FromRow)]
pub struct AttachmentRow {
    pub id: i64,
    pub message_id: Option<i64>,
    pub original_name: String,
    pub mime: String,
    pub size: i32,
    pub is_internal: bool,
}

#[derive(Serialize, FromRow)]
pub struct FeedbackRow {
    pub rating: i16,
    pub comment: Option<String>,
    pub created_at: DateTime<Utc>,
}

pub async fn load_ticket_bundle(
    db: &PgPool,
    ticket_id: i64,
    staff: bool,
) -> Result<serde_json::Value, AppError> {
    let ticket = sqlx::query_as::<_, TicketDetail>(
        "SELECT id, ticket_number, title, description, category_id, problem_id, ticket_type, urgency,
                approval_status, approved_by, approved_at, approval_note, priority, status,
                requester_user_id, requester_name, requester_email, requester_phone, requester_identifier,
                reporter_type, location, asset_id, assigned_to, response_due_at, resolution_due_at,
                sla_paused_at, sla_paused_seconds, first_response_at, resolved_at, closed_at,
                spam_score, spam_flags, spam_reviewed, created_at
         FROM tickets WHERE id = $1",
    )
    .bind(ticket_id)
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Tiket tidak ditemukan.".to_string()))?;

    let messages = if staff {
        sqlx::query_as::<_, MessageRow>(
            "SELECT id, sender_name, sender_type, body, is_internal, created_at FROM ticket_messages WHERE ticket_id = $1 ORDER BY id",
        )
        .bind(ticket_id)
        .fetch_all(db)
        .await?
    } else {
        sqlx::query_as::<_, MessageRow>(
            "SELECT id, sender_name, sender_type, body, is_internal, created_at FROM ticket_messages WHERE ticket_id = $1 AND is_internal = FALSE ORDER BY id",
        )
        .bind(ticket_id)
        .fetch_all(db)
        .await?
    };

    let events = if staff {
        sqlx::query_as::<_, EventRow>(
            "SELECT id, actor_name, event, detail, created_at FROM ticket_events WHERE ticket_id = $1 ORDER BY id DESC",
        )
        .bind(ticket_id)
        .fetch_all(db)
        .await?
    } else {
        sqlx::query_as::<_, EventRow>(
            "SELECT id, actor_name, event, detail, created_at FROM ticket_events WHERE ticket_id = $1 AND event NOT IN ('note', 'assign') ORDER BY id DESC",
        )
        .bind(ticket_id)
        .fetch_all(db)
        .await?
    };

    let attachments = if staff {
        sqlx::query_as::<_, AttachmentRow>(
            "SELECT id, message_id, original_name, mime, size, is_internal FROM attachments WHERE ticket_id = $1 ORDER BY id",
        )
        .bind(ticket_id)
        .fetch_all(db)
        .await?
    } else {
        sqlx::query_as::<_, AttachmentRow>(
            "SELECT id, message_id, original_name, mime, size, is_internal FROM attachments WHERE ticket_id = $1 AND is_internal = FALSE ORDER BY id",
        )
        .bind(ticket_id)
        .fetch_all(db)
        .await?
    };

    let feedback = sqlx::query_as::<_, FeedbackRow>(
        "SELECT rating, comment, created_at FROM feedback WHERE ticket_id = $1",
    )
    .bind(ticket_id)
    .fetch_optional(db)
    .await?;

    let sla = sla_state(ticket.resolution_due_at, ticket.resolved_at, ticket.sla_paused_at, Utc::now());
    let transitions = allowed_transitions(&ticket.status);

    let problem: Option<serde_json::Value> = if let Some(pid) = ticket.problem_id {
        sqlx::query_as::<_, (i64, String, String, Option<String>)>(
            "SELECT id, problem_number, title, workaround FROM problems WHERE id = $1",
        )
        .bind(pid)
        .fetch_optional(db)
        .await?
        .map(|(id, num, title, wa)| json!({ "id": id, "problem_number": num, "title": title, "workaround": wa }))
    } else {
        None
    };

    let asset: Option<serde_json::Value> = if let Some(aid) = ticket.asset_id {
        sqlx::query_as::<_, (i64, String, String, String)>(
            "SELECT id, asset_tag, name, location FROM assets WHERE id = $1",
        )
        .bind(aid)
        .fetch_optional(db)
        .await?
        .map(|(id, tag, name, loc)| json!({ "id": id, "asset_tag": tag, "name": name, "location": loc }))
    } else {
        None
    };

    let staff_list: Vec<serde_json::Value> = if staff {
        sqlx::query_as::<_, (i64, String)>(
            "SELECT id, full_name FROM users WHERE role IN ('superadmin', 'admin', 'technician') AND is_active = TRUE ORDER BY full_name",
        )
        .fetch_all(db)
        .await?
        .into_iter()
        .map(|(id, name)| json!({ "id": id, "full_name": name }))
        .collect()
    } else {
        vec![]
    };

    let problems_list: Vec<serde_json::Value> = if staff {
        sqlx::query_as::<_, (i64, String, String)>(
            "SELECT id, problem_number, title FROM problems ORDER BY id DESC LIMIT 50",
        )
        .fetch_all(db)
        .await?
        .into_iter()
        .map(|(id, num, title)| json!({ "id": id, "problem_number": num, "title": title }))
        .collect()
    } else {
        vec![]
    };

    Ok(json!({
        "ticket": ticket,
        "messages": messages,
        "events": events,
        "attachments": attachments,
        "feedback": feedback,
        "sla": sla,
        "transitions": transitions,
        "problem": problem,
        "asset": asset,
        "staff_list": staff_list,
        "problems_list": problems_list,
    }))
}

#[derive(Deserialize)]
pub struct TicketListQuery {
    pub q: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub ticket_type: Option<String>,
    pub reporter_type: Option<String>,
    pub sla: Option<String>,
    pub mine: Option<bool>,
    pub suspicious: Option<bool>,
    pub page: Option<i64>,
}

const PER_PAGE: i64 = 20;

/// `$1` = staf (false: hanya tiket milik `$2`); `$13` = ambang skor spam.
const LIST_WHERE: &str = "($1 OR requester_user_id = $2)
    AND ($3::text IS NULL OR status = $3)
    AND ($4::text IS NULL OR priority = $4)
    AND ($5::text IS NULL OR ticket_type = $5)
    AND (NOT $1 OR $6::text IS NULL OR reporter_type = $6)
    AND (NOT $1 OR NOT $7 OR assigned_to = $2)
    AND (NOT $1 OR NOT $8 OR (spam_score >= $13 AND NOT spam_reviewed AND status != 'spam'))
    AND ($9::text IS NULL OR ticket_number ILIKE $9 OR title ILIKE $9 OR requester_name ILIKE $9)
    AND (NOT $10 OR (status IN ('open', 'in_progress') AND resolution_due_at < NOW()))
    AND (NOT $11 OR (status IN ('open', 'in_progress') AND resolution_due_at BETWEEN NOW() AND NOW() + INTERVAL '1 hour'))
    AND $12";

pub async fn list_tickets(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<TicketListQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    let staff = user.is_staff();
    let page = q.page.unwrap_or(1).clamp(1, 1_000_000);
    let text = |v: &Option<String>| v.clone().filter(|s| !s.trim().is_empty());
    let search = text(&q.q).map(|s| format!("%{}%", s.trim().replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_")));

    macro_rules! filtered {
        ($query:expr) => {
            $query
                .bind(staff)
                .bind(user.id)
                .bind(text(&q.status))
                .bind(text(&q.priority))
                .bind(text(&q.ticket_type))
                .bind(text(&q.reporter_type))
                .bind(q.mine.unwrap_or(false))
                .bind(q.suspicious.unwrap_or(false))
                .bind(search.clone())
                .bind(q.sla.as_deref() == Some("breached"))
                .bind(q.sla.as_deref() == Some("at_risk"))
                .bind(true)
                .bind(spam::THRESHOLD)
        };
    }

    let count_sql = format!("SELECT COUNT(*) FROM tickets WHERE {LIST_WHERE}");
    let total: i64 = filtered!(sqlx::query_scalar(&count_sql)).fetch_one(&state.db).await?;

    let list_sql = format!(
        "SELECT id, ticket_number, title, category_id, ticket_type, urgency, approval_status,
                priority, status, requester_name, reporter_type, resolution_due_at, resolved_at,
                sla_paused_at, created_at,
                ($1 AND spam_score >= $13 AND NOT spam_reviewed AND status != 'spam') AS suspicious
         FROM tickets WHERE {LIST_WHERE} ORDER BY id DESC LIMIT $14 OFFSET $15"
    );
    let rows: Vec<TicketSummary> = filtered!(sqlx::query_as(&list_sql))
        .bind(PER_PAGE)
        .bind((page - 1) * PER_PAGE)
        .fetch_all(&state.db)
        .await?;

    // Statistik mencakup semua tiket yang boleh dilihat, tidak terpengaruh filter.
    let counts: Vec<(String, i64)> = sqlx::query_as("SELECT status, COUNT(*) FROM tickets WHERE ($1 OR requester_user_id = $2) GROUP BY status")
        .bind(staff)
        .bind(user.id)
        .fetch_all(&state.db)
        .await?;
    let counts: serde_json::Map<String, serde_json::Value> = counts.into_iter().map(|(k, v)| (k, json!(v))).collect();
    let (suspicious, lecturer_open): (i64, i64) = if staff {
        sqlx::query_as(
            "SELECT COUNT(*) FILTER (WHERE spam_score >= $1 AND NOT spam_reviewed AND status != 'spam'),
                    COUNT(*) FILTER (WHERE reporter_type = 'dosen' AND status IN ('open', 'in_progress', 'pending'))
             FROM tickets",
        )
        .bind(spam::THRESHOLD)
        .fetch_one(&state.db)
        .await?
    } else {
        (0, 0)
    };

    let now = Utc::now();
    let rows: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|t| {
            let sla = sla_state(t.resolution_due_at, t.resolved_at, t.sla_paused_at, now);
            json!({ "ticket": t, "sla": sla })
        })
        .collect();

    Ok(Json(json!({
        "rows": rows,
        "total": total,
        "page": page,
        "per_page": PER_PAGE,
        "counts": counts,
        "suspicious": suspicious,
        "lecturer_open": lecturer_open,
    })))
}

async fn authorize_ticket(db: &PgPool, number: &str, user: &AuthUser) -> Result<(i64, Option<i64>), AppError> {
    let row: Option<(i64, Option<i64>)> = sqlx::query_as(
        "SELECT id, requester_user_id FROM tickets WHERE ticket_number = $1",
    )
    .bind(number)
    .fetch_optional(db)
    .await?;

    let Some((id, req_uid)) = row else {
        return Err(AppError::NotFound("Tiket tidak ditemukan.".to_string()));
    };
    if !user.is_staff() && req_uid != Some(user.id) {
        return Err(AppError::NotFound("Tiket tidak ditemukan.".to_string()));
    }
    Ok((id, req_uid))
}

pub async fn show_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (id, _) = authorize_ticket(&state.db, &number, &user).await?;
    load_ticket_bundle(&state.db, id, user.is_staff()).await.map(Json)
}

#[derive(Deserialize)]
pub struct UpdateTicketPayload {
    pub priority: Option<String>,
    pub assigned_to: Option<i64>,
    pub unassign: Option<bool>,
    pub status: Option<String>,
    pub note: Option<String>,
}

pub async fn update_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<UpdateTicketPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;

    let row: Option<(i64, String, String, Option<i64>, DateTime<Utc>, Option<DateTime<Utc>>, i32, Option<DateTime<Utc>>, Option<DateTime<Utc>>, String, String)> =
        sqlx::query_as(
            "SELECT id, status, priority, assigned_to, created_at, sla_paused_at, sla_paused_seconds,
                    response_due_at, resolution_due_at, requester_email, title
             FROM tickets WHERE ticket_number = $1",
        )
        .bind(&number)
        .fetch_optional(&state.db)
        .await?;

    let Some((ticket_id, cur_status, cur_pri, cur_assigned, created_at, sla_paused_at, paused_secs, resp_due, reso_due, req_email, title)) = row else {
        return Err(AppError::NotFound("Tiket tidak ditemukan.".to_string()));
    };

    let note = payload.note.as_deref().map(str::trim).unwrap_or("");
    if let Some(new_status) = payload.status.as_deref().filter(|s| *s != cur_status) {
        let simulated_from = if payload.assigned_to.is_some() && cur_status == "open" {
            "in_progress"
        } else {
            cur_status.as_str()
        };
        if !allowed_transitions(simulated_from).contains(&new_status) {
            return Err(AppError::BadRequest("Perubahan status tidak diizinkan.".to_string()));
        }
        if (new_status == "resolved" || new_status == "spam") && note.is_empty() {
            return Err(AppError::BadRequest(
                "Catatan/alasan wajib diisi untuk status Sudah diperbaiki atau Spam.".to_string(),
            ));
        }
    }

    if let Some(new_pri) = payload.priority.as_deref().filter(|p| *p != cur_pri) {
        if !PRIORITIES.contains(&new_pri) {
            return Err(AppError::BadRequest("Prioritas tidak valid.".to_string()));
        }
        let (r_due, s_due) = compute_sla_dates(&state.db, new_pri, created_at, paused_secs).await?;
        sqlx::query("UPDATE tickets SET priority = $1, response_due_at = $2, resolution_due_at = $3, updated_at = NOW() WHERE id = $4")
            .bind(new_pri)
            .bind(r_due)
            .bind(s_due)
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "priority", Some(&format!("{} → {}", cur_pri, new_pri))).await;
    }

    let mut effective_status = cur_status.clone();
    if payload.unassign.unwrap_or(false) && cur_assigned.is_some() {
        sqlx::query("UPDATE tickets SET assigned_to = NULL, updated_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "assign", Some("Penugasan dilepas")).await;
    } else if let Some(uid) = payload.assigned_to {
        if Some(uid) != cur_assigned {
            let assignee: Option<(String, String)> = sqlx::query_as(
                "SELECT full_name, email FROM users WHERE id = $1 AND role IN ('superadmin', 'admin', 'technician') AND is_active = TRUE",
            )
            .bind(uid)
            .fetch_optional(&state.db)
            .await?;
            let Some((assignee_name, assignee_email)) = assignee else {
                return Err(AppError::BadRequest("Penerima tugas harus teknisi atau admin aktif.".to_string()));
            };
            let auto_progress = effective_status == "open";
            if auto_progress {
                effective_status = "in_progress".to_string();
            }
            sqlx::query("UPDATE tickets SET assigned_to = $1, status = $2, updated_at = NOW() WHERE id = $3")
                .bind(uid)
                .bind(&effective_status)
                .bind(ticket_id)
                .execute(&state.db)
                .await?;
            log_ticket_event(&state.db, ticket_id, &user.full_name, "assign", Some(&format!("Ditugaskan ke {}", assignee_name))).await;
            notifier::send_async(
                state.config.clone(),
                assignee_email,
                format!("[Penugasan] {} - {}", number, title),
                format!("Halo {},\n\nAnda ditugaskan menangani tiket {}.\n\nIT Helpdesk UPITRA", assignee_name, number),
            );
        }
    }

    if let Some(new_status) = payload.status.as_deref().filter(|s| *s != effective_status) {
        let now = Utc::now();
        let mut new_paused_at = sla_paused_at;
        let mut new_paused_secs = paused_secs;
        let mut new_resp_due = resp_due;
        let mut new_reso_due = reso_due;

        if new_status == "pending" && sla_paused_at.is_none() {
            new_paused_at = Some(now);
        } else if effective_status == "pending" && new_status != "pending" {
            if let Some(paused_since) = sla_paused_at {
                let delta = (now - paused_since).num_seconds().max(0) as i32;
                new_paused_secs += delta;
                new_paused_at = None;
                new_resp_due = new_resp_due.map(|d| d + chrono::Duration::seconds(delta as i64));
                new_reso_due = new_reso_due.map(|d| d + chrono::Duration::seconds(delta as i64));
            }
        }

        let resolved_at_val: Option<DateTime<Utc>> = if new_status == "resolved" { Some(now) } else { None };
        let closed_at_val: Option<DateTime<Utc>> = if new_status == "closed" { Some(now) } else { None };

        sqlx::query(
            "UPDATE tickets SET status = $1, sla_paused_at = $2, sla_paused_seconds = $3,
             response_due_at = $4, resolution_due_at = $5,
             resolved_at = CASE WHEN $1 IN ('open', 'in_progress', 'pending') THEN NULL ELSE COALESCE($6, resolved_at) END,
             closed_at = CASE WHEN $1 IN ('open', 'in_progress', 'pending') THEN NULL ELSE COALESCE($7, closed_at) END,
             is_spam = ($1 = 'spam'), spam_reason = CASE WHEN $1 = 'spam' THEN $8 ELSE spam_reason END,
             updated_at = NOW()
             WHERE id = $9",
        )
        .bind(new_status)
        .bind(new_paused_at)
        .bind(new_paused_secs)
        .bind(new_resp_due)
        .bind(new_reso_due)
        .bind(resolved_at_val)
        .bind(closed_at_val)
        .bind(if new_status == "spam" { Some(note) } else { None })
        .bind(ticket_id)
        .execute(&state.db)
        .await?;

        log_ticket_event(
            &state.db,
            ticket_id,
            &user.full_name,
            "status",
            Some(&format!("{} → {}{}", effective_status, new_status, if note.is_empty() { "".to_string() } else { format!(": {}", note) })),
        )
        .await;

        notifier::send_async(
            state.config.clone(),
            req_email,
            format!("[{}] Status tiket: {}", number, new_status),
            format!("Status tiket {} sekarang: {}.\n{}\n\nIT Helpdesk UPITRA", number, new_status, note),
        );
    }

    load_ticket_bundle(&state.db, ticket_id, true).await.map(Json)
}

#[derive(Deserialize)]
pub struct ReplyPayload {
    pub body: String,
    pub is_internal: Option<bool>,
}

pub async fn reply_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<ReplyPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (ticket_id, _) = authorize_ticket(&state.db, &number, &user).await?;
    let body = payload.body.trim();
    if body.chars().count() < 2 {
        return Err(AppError::BadRequest("Pesan minimal 2 karakter.".to_string()));
    }
    let is_internal = user.is_staff() && payload.is_internal.unwrap_or(false);
    let sender_type = if user.is_staff() { "staff" } else { "requester" };

    let msg_id: i64 = sqlx::query_scalar(
        "INSERT INTO ticket_messages (ticket_id, user_id, sender_name, sender_type, body, is_internal)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    )
    .bind(ticket_id)
    .bind(user.id)
    .bind(&user.full_name)
    .bind(sender_type)
    .bind(body)
    .bind(is_internal)
    .fetch_one(&state.db)
    .await?;

    if sender_type == "staff" && !is_internal {
        sqlx::query("UPDATE tickets SET first_response_at = COALESCE(first_response_at, NOW()), updated_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
    } else {
        sqlx::query("UPDATE tickets SET updated_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
    }

    if sender_type == "staff" && !is_internal {
        let (to, name): (String, String) = sqlx::query_as("SELECT requester_email, requester_name FROM tickets WHERE id = $1")
            .bind(ticket_id)
            .fetch_one(&state.db)
            .await?;
        notifier::send_async(
            state.config.clone(),
            to,
            format!("[{}] Balasan dari tim IT", number),
            format!(
                "Halo {},\n\nTim IT membalas tiket {}. Buka {}/track untuk membacanya.\n\nIT Helpdesk UPITRA",
                name,
                number,
                state.config.frontend_url.trim_end_matches('/')
            ),
        );
    }

    if sender_type == "requester" {
        let title: String = sqlx::query_scalar("SELECT title FROM tickets WHERE id = $1")
            .bind(ticket_id)
            .fetch_one(&state.db)
            .await?;
        for to in notifier::assignee_or_staff_emails(&state.db, ticket_id).await {
            notifier::send_async(
                state.config.clone(),
                to,
                format!("[Balasan Pelapor] {} - {}", number, title),
                format!("Pelapor ({}) membalas tiket {}.\n\nIT Helpdesk UPITRA", user.full_name, number),
            );
        }
    }

    log_ticket_event(
        &state.db,
        ticket_id,
        &user.full_name,
        if is_internal { "note" } else { "reply" },
        Some(if is_internal { "Catatan internal" } else { "Balasan" }),
    )
    .await;

    Ok(Json(json!({ "ok": true, "message_id": msg_id })))
}

#[derive(Deserialize)]
pub struct ApprovePayload {
    pub decision: String,
    pub note: Option<String>,
}

pub async fn approve_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<ApprovePayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    if payload.decision != "approved" && payload.decision != "rejected" {
        return Err(AppError::BadRequest("Keputusan harus approved atau rejected.".to_string()));
    }
    let (ticket_id, ticket_type, approval): (i64, String, String) =
        sqlx::query_as("SELECT id, ticket_type, approval_status FROM tickets WHERE ticket_number = $1")
            .bind(&number)
            .fetch_optional(&state.db)
            .await?
            .ok_or_else(|| AppError::NotFound("Tiket tidak ditemukan.".to_string()))?;
    if ticket_type != "service_request" || approval != "pending" {
        return Err(AppError::BadRequest("Hanya permintaan layanan yang menunggu persetujuan yang dapat diputuskan.".to_string()));
    }

    let note = payload.note.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if payload.decision == "rejected" {
        sqlx::query(
            "UPDATE tickets SET approval_status = 'rejected', approved_by = $1, approved_at = NOW(),
             approval_note = $2, status = 'closed', closed_at = NOW() WHERE id = $3",
        )
        .bind(&user.full_name)
        .bind(note)
        .bind(ticket_id)
        .execute(&state.db)
        .await?;
    } else {
        sqlx::query(
            "UPDATE tickets SET approval_status = 'approved', approved_by = $1, approved_at = NOW(), approval_note = $2 WHERE id = $3",
        )
        .bind(&user.full_name)
        .bind(note)
        .bind(ticket_id)
        .execute(&state.db)
        .await?;
    }

    log_ticket_event(&state.db, ticket_id, &user.full_name, "approval", Some(&format!("Permintaan layanan {}", payload.decision))).await;
    Ok(Json(json!({ "ok": true })))
}

pub async fn upload_attachment(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    mut multipart: Multipart,
) -> Result<Json<serde_json::Value>, AppError> {
    let (ticket_id, _) = authorize_ticket(&state.db, &number, &user).await?;
    let mut count = 0usize;

    while let Some(field) = multipart.next_field().await.map_err(|e| AppError::BadRequest(e.to_string()))? {
        let fname = field.file_name().unwrap_or("file").to_string();
        let bytes = field.bytes().await.map_err(|e| AppError::BadRequest(e.to_string()))?;
        if bytes.is_empty() {
            continue;
        }
        attachment::save_uploaded_file(&state.db, &state.config.upload_dir, ticket_id, None, &fname, &bytes, false).await?;
        count += 1;
        if count >= attachment::MAX_FILES {
            break;
        }
    }

    Ok(Json(json!({ "ok": true, "uploaded": count })))
}

#[derive(Deserialize)]
pub struct CloseOrReopenPayload {
    pub note: Option<String>,
}

pub async fn close_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<CloseOrReopenPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (ticket_id, req_uid) = authorize_ticket(&state.db, &number, &user).await?;
    if req_uid != Some(user.id) && !user.is_staff() {
        return Err(AppError::Forbidden("Akses ditolak.".to_string()));
    }
    let status: String = sqlx::query_scalar("SELECT status FROM tickets WHERE id = $1")
        .bind(ticket_id)
        .fetch_one(&state.db)
        .await?;
    if status == "closed" || status == "spam" {
        return Err(AppError::BadRequest("Tiket sudah ditutup.".to_string()));
    }

    sqlx::query(
        "UPDATE tickets SET status = 'closed', closed_at = NOW(), resolved_at = COALESCE(resolved_at, NOW()), sla_paused_at = NULL, updated_at = NOW() WHERE id = $1",
    )
    .bind(ticket_id)
    .execute(&state.db)
    .await?;

    let detail = payload.note.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or("Pelapor menutup tiket");
    log_ticket_event(&state.db, ticket_id, &user.full_name, "status", Some(&format!("{} → closed: {}", status, detail))).await;

    load_ticket_bundle(&state.db, ticket_id, user.is_staff()).await.map(Json)
}

pub async fn reopen_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<CloseOrReopenPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let (ticket_id, req_uid) = authorize_ticket(&state.db, &number, &user).await?;
    if req_uid != Some(user.id) && !user.is_staff() {
        return Err(AppError::Forbidden("Akses ditolak.".to_string()));
    }
    let (status, title): (String, String) = sqlx::query_as("SELECT status, title FROM tickets WHERE id = $1")
        .bind(ticket_id)
        .fetch_one(&state.db)
        .await?;
    if status != "resolved" {
        return Err(AppError::BadRequest("Hanya tiket berstatus Sudah diperbaiki yang dapat dibuka kembali.".to_string()));
    }

    sqlx::query("UPDATE tickets SET status = 'in_progress', resolved_at = NULL, closed_at = NULL, updated_at = NOW() WHERE id = $1")
        .bind(ticket_id)
        .execute(&state.db)
        .await?;

    let detail = match payload.note.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(r) => format!("Pelapor membuka kembali tiket: {}", r),
        None => "Pelapor membuka kembali tiket".to_string(),
    };
    log_ticket_event(&state.db, ticket_id, &user.full_name, "reopen", Some(&detail)).await;

    for staff_email in notifier::staff_emails(&state.db).await {
        notifier::send_async(
            state.config.clone(),
            staff_email,
            format!("[Dibuka Kembali] {} - {}", number, title),
            format!("Pelapor ({}) membuka kembali tiket {}.\n\nIT Helpdesk UPITRA", user.full_name, number),
        );
    }

    load_ticket_bundle(&state.db, ticket_id, user.is_staff()).await.map(Json)
}

#[derive(Deserialize)]
pub struct FeedbackPayload {
    pub rating: i16,
    pub comment: Option<String>,
}

pub async fn feedback_ticket(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<FeedbackPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    if !(1..=5).contains(&payload.rating) {
        return Err(AppError::BadRequest("Penilaian harus 1 sampai 5.".to_string()));
    }
    let (ticket_id, req_uid) = authorize_ticket(&state.db, &number, &user).await?;
    if req_uid != Some(user.id) {
        return Err(AppError::Forbidden("Hanya pelapor yang dapat memberi penilaian.".to_string()));
    }
    let status: String = sqlx::query_scalar("SELECT status FROM tickets WHERE id = $1")
        .bind(ticket_id)
        .fetch_one(&state.db)
        .await?;
    if status != "resolved" && status != "closed" {
        return Err(AppError::BadRequest("Penilaian hanya bisa diberikan setelah tiket selesai.".to_string()));
    }

    let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM feedback WHERE ticket_id = $1")
        .bind(ticket_id)
        .fetch_one(&state.db)
        .await?;
    if exists > 0 {
        return Err(AppError::BadRequest("Penilaian sudah pernah dikirim.".to_string()));
    }

    sqlx::query("INSERT INTO feedback (ticket_id, rating, comment) VALUES ($1, $2, $3)")
        .bind(ticket_id)
        .bind(payload.rating)
        .bind(payload.comment.as_deref().map(str::trim).filter(|s| !s.is_empty()))
        .execute(&state.db)
        .await?;

    if status == "resolved" {
        sqlx::query("UPDATE tickets SET status = 'closed', closed_at = NOW(), updated_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "status", Some("Sudah diperbaiki → Tiket selesai: Pelapor memberi penilaian")).await;
    }

    load_ticket_bundle(&state.db, ticket_id, user.is_staff()).await.map(Json)
}

#[derive(Deserialize)]
pub struct LinkProblemPayload {
    pub problem_id: Option<i64>,
}

pub async fn link_problem(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<LinkProblemPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let ticket_id: i64 = sqlx::query_scalar("SELECT id FROM tickets WHERE ticket_number = $1")
        .bind(&number)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Tiket tidak ditemukan.".to_string()))?;

    if let Some(pid) = payload.problem_id {
        let p_num: Option<String> = sqlx::query_scalar("SELECT problem_number FROM problems WHERE id = $1")
            .bind(pid)
            .fetch_optional(&state.db)
            .await?;
        let Some(num) = p_num else {
            return Err(AppError::BadRequest("Catatan Problem tidak ditemukan.".to_string()));
        };
        sqlx::query("UPDATE tickets SET problem_id = $1 WHERE id = $2")
            .bind(pid)
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "problem", Some(&format!("Ditautkan ke Problem {}", num))).await;
    } else {
        sqlx::query("UPDATE tickets SET problem_id = NULL WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "problem", Some("Tautan Problem dilepas")).await;
    }

    load_ticket_bundle(&state.db, ticket_id, true).await.map(Json)
}

#[derive(Deserialize)]
pub struct SpamReviewPayload {
    pub action: String,
    pub reason: Option<String>,
    pub block: Option<bool>,
}

pub async fn spam_review(
    State(state): State<AppState>,
    user: AuthUser,
    Path(number): Path<String>,
    Json(payload): Json<SpamReviewPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_staff(&user)?;
    let row: Option<(i64, String, String, Option<String>)> = sqlx::query_as(
        "SELECT id, status, requester_email, submit_ip FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;
    let Some((ticket_id, status, req_email, submit_ip)) = row else {
        return Err(AppError::NotFound("Tiket tidak ditemukan.".to_string()));
    };

    if payload.action == "clear" {
        sqlx::query("UPDATE tickets SET spam_reviewed = TRUE WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "spam_review", Some("Ditinjau: laporan sah")).await;
    } else if payload.action == "spam" {
        if status == "resolved" || status == "closed" {
            return Err(AppError::BadRequest("Tiket yang sudah selesai/ditutup tidak dapat ditandai spam.".to_string()));
        }
        let reason = payload.reason.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or("Laporan palsu/spam");
        sqlx::query("UPDATE tickets SET status = 'spam', is_spam = TRUE, spam_reason = $1, updated_at = NOW() WHERE id = $2")
            .bind(reason)
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &user.full_name, "status", Some(&format!("{} → spam: {}", status, reason))).await;

        if payload.block.unwrap_or(false) && user.is_admin() {
            let _ = sqlx::query("INSERT INTO blocklist (type, value, reason, created_by) VALUES ('email', $1, $2, $3) ON CONFLICT DO NOTHING")
                .bind(req_email.to_lowercase())
                .bind(reason)
                .bind(&user.full_name)
                .execute(&state.db)
                .await;
            if let Some(ip) = submit_ip {
                let _ = sqlx::query("INSERT INTO blocklist (type, value, reason, created_by) VALUES ('ip', $1, $2, $3) ON CONFLICT DO NOTHING")
                    .bind(ip)
                    .bind(reason)
                    .bind(&user.full_name)
                    .execute(&state.db)
                    .await;
            }
        }
    } else {
        return Err(AppError::BadRequest("Aksi tidak dikenal.".to_string()));
    }

    load_ticket_bundle(&state.db, ticket_id, true).await.map(Json)
}
