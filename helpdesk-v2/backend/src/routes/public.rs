use crate::{
    error::AppError,
    services::{
        attachment,
        auth::{client_ip, AuthUser},
        notifier, spam,
        ticket::{
            compute_sla_dates, hash_tracking_token, log_ticket_event, new_tracking_token,
            next_ticket_number, verify_tracking_token, TYPES, URGENCIES,
        },
    },
    state::AppState,
};
use axum::{
    extract::{ConnectInfo, Multipart, Path, Query, State},
    http::HeaderMap,
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::FromRow;
use std::net::SocketAddr;

#[derive(Serialize, FromRow)]
pub struct AnnouncementRow {
    pub id: i64,
    pub title: String,
    pub message: String,
    pub severity: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize, FromRow)]
pub struct KbSummary {
    pub id: i64,
    pub title: String,
    pub category: String,
    pub excerpt: String,
    pub author: Option<String>,
    pub created_at: DateTime<Utc>,
    pub views: i32,
    pub helpful_yes: i32,
    pub helpful_no: i32,
}

#[derive(Serialize, FromRow)]
pub struct KbDetail {
    pub id: i64,
    pub title: String,
    pub category: String,
    pub excerpt: String,
    pub body: String,
    pub body_format: String,
    pub author: Option<String>,
    pub created_at: DateTime<Utc>,
    pub views: i32,
    pub helpful_yes: i32,
    pub helpful_no: i32,
    pub updated_at: DateTime<Utc>,
}

#[derive(Serialize, FromRow)]
pub struct CategoryRow {
    pub id: i64,
    pub name: String,
    pub description: Option<String>,
}

#[derive(Serialize, FromRow)]
pub struct AssetOption {
    pub id: i64,
    pub asset_tag: String,
    pub name: String,
    pub location: String,
}

pub async fn home(State(state): State<AppState>, user: Option<AuthUser>) -> Result<Json<serde_json::Value>, AppError> {
    let announcements = sqlx::query_as::<_, AnnouncementRow>(
        "SELECT id, title, message, severity, created_at FROM service_announcements WHERE is_active = TRUE ORDER BY id DESC LIMIT 5",
    )
    .fetch_all(&state.db)
    .await?;

    let articles = sqlx::query_as::<_, KbSummary>(
        "SELECT id, title, category, excerpt, author, created_at, views, helpful_yes, helpful_no FROM kb_articles WHERE is_published = TRUE ORDER BY views DESC LIMIT 4",
    )
    .fetch_all(&state.db)
    .await?;

    let categories = sqlx::query_as::<_, CategoryRow>(
        "SELECT id, name, description FROM categories WHERE is_active = TRUE ORDER BY name",
    )
    .fetch_all(&state.db)
    .await?;

    let assets = sqlx::query_as::<_, AssetOption>(
        "SELECT id, asset_tag, name, location FROM assets WHERE status != 'retired' AND $1 ORDER BY location, name",
    )
    .bind(user.as_ref().is_some_and(|u| u.is_staff()))
    .fetch_all(&state.db)
    .await?;

    Ok(Json(json!({
        "announcements": announcements,
        "articles": articles,
        "categories": categories,
        "assets": assets,
    })))
}

#[derive(Deserialize)]
pub struct KbQuery {
    pub q: Option<String>,
}

pub async fn kb_list(
    State(state): State<AppState>,
    Query(params): Query<KbQuery>,
) -> Result<Json<Vec<KbSummary>>, AppError> {
    let q = params.q.unwrap_or_default().trim().to_string();
    let rows = if q.is_empty() {
        sqlx::query_as::<_, KbSummary>(
            "SELECT id, title, category, excerpt, author, created_at, views, helpful_yes, helpful_no FROM kb_articles WHERE is_published = TRUE ORDER BY created_at DESC, id DESC LIMIT 100",
        )
        .fetch_all(&state.db)
        .await?
    } else {
        let pat = format!("%{}%", q);
        sqlx::query_as::<_, KbSummary>(
            "SELECT id, title, category, excerpt, author, created_at, views, helpful_yes, helpful_no
             FROM kb_articles
             WHERE is_published = TRUE AND (title ILIKE $1 OR excerpt ILIKE $1 OR body ILIKE $1)
             ORDER BY created_at DESC, id DESC LIMIT 100",
        )
        .bind(pat)
        .fetch_all(&state.db)
        .await?
    };

    Ok(Json(rows))
}

pub async fn kb_suggest(
    State(state): State<AppState>,
    Query(params): Query<KbQuery>,
) -> Result<Json<Vec<KbSummary>>, AppError> {
    let q = params.q.unwrap_or_default().trim().to_string();
    if q.chars().count() < 3 {
        return Ok(Json(vec![]));
    }
    let pat = format!("%{}%", q);
    let rows = sqlx::query_as::<_, KbSummary>(
        "SELECT id, title, category, excerpt, author, created_at, views, helpful_yes, helpful_no
         FROM kb_articles
         WHERE is_published = TRUE AND (title ILIKE $1 OR excerpt ILIKE $1)
         ORDER BY views DESC LIMIT 4",
    )
    .bind(pat)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(rows))
}

pub async fn kb_show(
    State(state): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<KbDetail>, AppError> {
    let article = sqlx::query_as::<_, KbDetail>(
        "UPDATE kb_articles SET views = views + 1
         WHERE id = $1 AND is_published = TRUE
         RETURNING id, title, category, excerpt, body, body_format, author, created_at, views, helpful_yes, helpful_no, updated_at",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Artikel tidak ditemukan.".to_string()))?;

    Ok(Json(article))
}

#[derive(Deserialize)]
pub struct KbVotePayload {
    pub helpful: String,
}

pub async fn kb_vote(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Json(payload): Json<KbVotePayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let col = match payload.helpful.as_str() {
        "yes" => "helpful_yes",
        "no" => "helpful_no",
        _ => return Err(AppError::BadRequest("Nilai vote tidak valid.".to_string())),
    };
    let sql = format!("UPDATE kb_articles SET {} = {} + 1 WHERE id = $1 AND is_published = TRUE", col, col);
    let res = sqlx::query(&sql).bind(id).execute(&state.db).await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Artikel tidak ditemukan.".to_string()));
    }
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct SubmitTicketPayload {
    pub title: String,
    pub description: String,
    pub category_id: i64,
    pub ticket_type: Option<String>,
    pub urgency: Option<String>,
    pub requester_name: Option<String>,
    pub requester_email: Option<String>,
    pub requester_phone: Option<String>,
    pub requester_identifier: Option<String>,
    pub location: Option<String>,
    pub reporter_type: Option<String>,
    pub asset_id: Option<i64>,
    pub privacy_consent: bool,
    pub website: Option<String>,
    pub filled_seconds: Option<i64>,
}

pub async fn submit_ticket(
    State(state): State<AppState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    user: Option<AuthUser>,
    Json(payload): Json<SubmitTicketPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    if !payload.privacy_consent {
        return Err(AppError::BadRequest(
            "Anda harus menyetujui pemrosesan data pribadi sesuai UU PDP.".to_string(),
        ));
    }
    if payload.website.as_deref().map(|s| !s.is_empty()).unwrap_or(false) {
        return Ok(Json(json!({ "ticket_number": "UPITRA-0000-00000", "token": "IGNORED" })));
    }

    let title = payload.title.trim();
    let desc = payload.description.trim();
    if title.chars().count() < 5 || desc.chars().count() < 10 {
        return Err(AppError::BadRequest(
            "Judul minimal 5 karakter dan uraian minimal 10 karakter.".to_string(),
        ));
    }

    let cat_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM categories WHERE id = $1 AND is_active = TRUE")
        .bind(payload.category_id)
        .fetch_one(&state.db)
        .await?;
    if cat_exists == 0 {
        return Err(AppError::BadRequest("Kategori tidak valid.".to_string()));
    }

    let (req_name, req_email, req_user_id, reporter_type) = match &user {
        Some(u) => (
            u.full_name.clone(),
            u.email.to_lowercase(),
            Some(u.id),
            if u.role == "dosen" { "dosen" } else { "umum" },
        ),
        None => {
            let n = payload.requester_name.as_deref().map(str::trim).unwrap_or("");
            let e = payload.requester_email.as_deref().map(str::trim).unwrap_or("").to_lowercase();
            if n.chars().count() < 3 || !e.contains('@') {
                return Err(AppError::BadRequest("Nama lengkap dan email wajib diisi.".to_string()));
            }
            (n.to_string(), e, None, if payload.reporter_type.as_deref() == Some("dosen") { "dosen" } else { "umum" })
        }
    };

    let ip = client_ip(&headers, addr.ip());

    // ID perangkat dibuat frontend; bisa dihapus pengguna, jadi hanya pelengkap blokir IP/email.
    let device_id: Option<String> = headers
        .get("x-device-id")
        .and_then(|v| v.to_str().ok())
        .filter(|v| (8..=64).contains(&v.len()) && v.chars().all(|c| c.is_ascii_hexdigit() || c == '-'))
        .map(str::to_lowercase);
    let device_name = spam::device_name(headers.get("user-agent").and_then(|v| v.to_str().ok()).unwrap_or(""));

    if let Some(reason) = spam::reject_if_invalid(
        &state.db,
        &req_email,
        &ip,
        device_id.as_deref(),
        title,
        payload.filled_seconds,
        user.is_some(),
    )
    .await?
    {
        return Err(AppError::BadRequest(reason));
    }

    let (spam_score, spam_flags) = spam::score_ticket(title, desc, &req_email, payload.requester_phone.as_deref());
    let flags_str = if spam_flags.is_empty() {
        None
    } else {
        Some(spam_flags.join("; ").chars().take(255).collect::<String>())
    };

    let ticket_type = payload
        .ticket_type
        .as_deref()
        .filter(|t| TYPES.contains(t))
        .unwrap_or("incident");
    let urgency = payload
        .urgency
        .as_deref()
        .filter(|u| URGENCIES.contains(u))
        .unwrap_or("medium");
    let priority = urgency;
    let approval_status = if ticket_type == "service_request" {
        "pending"
    } else {
        "not_required"
    };

    let now = Utc::now();
    let (resp_due, reso_due) = compute_sla_dates(&state.db, priority, now, 0).await?;
    let ticket_number = next_ticket_number(&state.db).await?;
    let token = new_tracking_token();
    let token_hash = hash_tracking_token(&token);

    let ticket_id: i64 = sqlx::query_scalar(
        "INSERT INTO tickets (
            ticket_number, tracking_token_hash, title, description, category_id,
            ticket_type, urgency, approval_status, priority, status,
            requester_user_id, requester_name, requester_email, requester_phone, requester_identifier,
            reporter_type, location, asset_id, response_due_at, resolution_due_at,
            spam_score, spam_flags, submit_ip, privacy_accepted_at, device_id, device_name
         ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, 'open',
            $10, $11, $12, $13, $14,
            $15, $16, $17, $18, $19,
            $20, $21, $22, $23, $24, $25
         ) RETURNING id",
    )
    .bind(&ticket_number)
    .bind(&token_hash)
    .bind(title)
    .bind(desc)
    .bind(payload.category_id)
    .bind(ticket_type)
    .bind(urgency)
    .bind(approval_status)
    .bind(priority)
    .bind(req_user_id)
    .bind(&req_name)
    .bind(&req_email)
    .bind(payload.requester_phone.as_deref().map(str::trim))
    .bind(payload.requester_identifier.as_deref().map(str::trim))
    .bind(reporter_type)
    .bind(payload.location.as_deref().map(str::trim))
    .bind(payload.asset_id)
    .bind(resp_due)
    .bind(reso_due)
    .bind(spam_score)
    .bind(flags_str)
    .bind(&ip)
    .bind(now)
    .bind(&device_id)
    .bind(&device_name)
    .fetch_one(&state.db)
    .await?;

    log_ticket_event(&state.db, ticket_id, &req_name, "created", Some("Laporan diterima, status: Sedang diproses")).await;

    if spam_score < spam::THRESHOLD {
        notifier::send_async(
            state.config.clone(),
            req_email.clone(),
            format!("[{}] Tiket Anda telah diterima", ticket_number),
            format!(
                "Halo {},\n\nTiket Anda \"{}\" telah diterima.\nNomor tiket: {}\nKode lacak: {}\n\nIT Helpdesk UPITRA",
                req_name, title, ticket_number, token
            ),
        );
        for staff_email in notifier::staff_emails(&state.db).await {
            notifier::send_async(
                state.config.clone(),
                staff_email,
                format!("[Tiket Baru] {} - {}", ticket_number, title),
                format!("Tiket baru dari {} ({}).\nJudul: {}\n\nIT Helpdesk UPITRA", req_name, req_email, title),
            );
        }
    }

    Ok(Json(json!({
        "ticket_number": ticket_number,
        "token": token,
    })))
}

#[derive(Deserialize)]
pub struct TrackLookupPayload {
    pub ticket_number: String,
    pub token: String,
}

pub async fn track_lookup(
    State(state): State<AppState>,
    Json(payload): Json<TrackLookupPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let number = payload.ticket_number.trim().to_uppercase();
    let row: Option<(i64, String)> = sqlx::query_as(
        "SELECT id, tracking_token_hash FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;

    let Some((ticket_id, stored_hash)) = row else {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    };
    if !verify_tracking_token(&stored_hash, &payload.token) {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    }

    crate::routes::tickets::load_ticket_bundle(&state.db, ticket_id, false).await.map(Json)
}

#[derive(Deserialize)]
pub struct ResendTokenPayload {
    pub ticket_number: String,
    pub requester_email: String,
}

pub async fn track_resend(
    State(state): State<AppState>,
    Json(payload): Json<ResendTokenPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let number = payload.ticket_number.trim().to_uppercase();
    let email = payload.requester_email.trim().to_lowercase();

    let row: Option<(i64, String, String, String)> = sqlx::query_as(
        "SELECT id, requester_name, requester_email, status FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;

    if let Some((ticket_id, req_name, req_email, status)) = row {
        if status != "spam" && req_email.to_lowercase() == email {
            let new_tok = new_tracking_token();
            let new_hash = hash_tracking_token(&new_tok);
            sqlx::query("UPDATE tickets SET tracking_token_hash = $1 WHERE id = $2")
                .bind(new_hash)
                .bind(ticket_id)
                .execute(&state.db)
                .await?;
            log_ticket_event(&state.db, ticket_id, &req_name, "token_reset", Some("Kode lacak baru dikirim ulang ke email pelapor")).await;
            notifier::send_async(
                state.config.clone(),
                req_email,
                format!("[{}] Kode lacak baru tiket Anda", number),
                format!("Halo {},\n\nKode lacak baru Anda: {}\n\nIT Helpdesk UPITRA", req_name, new_tok),
            );
        }
    }

    Ok(Json(json!({
        "message": "Jika nomor tiket dan email cocok, kode lacak baru telah dikirim ke email Anda."
    })))
}

#[derive(Deserialize)]
pub struct TrackReplyPayload {
    pub ticket_number: String,
    pub token: String,
    pub body: String,
}

pub async fn track_reply(
    State(state): State<AppState>,
    Json(payload): Json<TrackReplyPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let number = payload.ticket_number.trim().to_uppercase();
    let body = payload.body.trim();
    if body.chars().count() < 2 {
        return Err(AppError::BadRequest("Pesan minimal 2 karakter.".to_string()));
    }

    let row: Option<(i64, String, String, String, String)> = sqlx::query_as(
        "SELECT id, tracking_token_hash, status, requester_name, title FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;

    let Some((ticket_id, stored_hash, status, req_name, title)) = row else {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    };
    if !verify_tracking_token(&stored_hash, &payload.token) {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    }
    if status == "closed" {
        return Err(AppError::BadRequest("Tiket sudah ditutup. Buat tiket baru bila masih ada kendala.".to_string()));
    }

    sqlx::query(
        "INSERT INTO ticket_messages (ticket_id, sender_name, sender_type, body, is_internal)
         VALUES ($1, $2, 'requester', $3, FALSE)",
    )
    .bind(ticket_id)
    .bind(&req_name)
    .bind(body)
    .execute(&state.db)
    .await?;

    let mut reopened = false;
    if status == "resolved" {
        sqlx::query("UPDATE tickets SET status = 'in_progress', resolved_at = NULL, closed_at = NULL, updated_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
        log_ticket_event(&state.db, ticket_id, &req_name, "reopen", Some("Pelapor membuka kembali tiket")).await;
        reopened = true;
    } else {
        sqlx::query("UPDATE tickets SET updated_at = NOW() WHERE id = $1")
            .bind(ticket_id)
            .execute(&state.db)
            .await?;
    }
    log_ticket_event(&state.db, ticket_id, &req_name, "reply", Some("Balasan")).await;

    for staff_email in notifier::assignee_or_staff_emails(&state.db, ticket_id).await {
        notifier::send_async(
            state.config.clone(),
            staff_email,
            format!("{} {} - {}", if reopened { "[Dibuka Kembali]" } else { "[Balasan Pelapor]" }, number, title),
            format!("Pelapor ({}) membalas tiket {}.\n\nIT Helpdesk UPITRA", req_name, number),
        );
    }

    crate::routes::tickets::load_ticket_bundle(&state.db, ticket_id, false).await.map(Json)
}

#[derive(Deserialize)]
pub struct TrackActionPayload {
    pub ticket_number: String,
    pub token: String,
    pub note: Option<String>,
}

pub async fn track_close(
    State(state): State<AppState>,
    Json(payload): Json<TrackActionPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let number = payload.ticket_number.trim().to_uppercase();
    let row: Option<(i64, String, String, String)> = sqlx::query_as(
        "SELECT id, tracking_token_hash, status, requester_name FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;

    let Some((ticket_id, stored_hash, status, req_name)) = row else {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    };
    if !verify_tracking_token(&stored_hash, &payload.token) {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    }
    if status == "closed" || status == "spam" {
        return Err(AppError::BadRequest("Tiket sudah ditutup.".to_string()));
    }
    if status == "review" {
        return Err(AppError::BadRequest("Perbaikan sedang diperiksa Admin. Coba lagi setelah disetujui.".to_string()));
    }

    sqlx::query(
        "UPDATE tickets SET status = 'closed', closed_at = NOW(), resolved_at = COALESCE(resolved_at, NOW()), sla_paused_at = NULL, updated_at = NOW() WHERE id = $1",
    )
    .bind(ticket_id)
    .execute(&state.db)
    .await?;

    let detail = payload.note.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or("Pelapor mengonfirmasi kendala selesai");
    log_ticket_event(&state.db, ticket_id, &req_name, "status", Some(&format!("{} → closed: {}", status, detail))).await;

    crate::routes::tickets::load_ticket_bundle(&state.db, ticket_id, false).await.map(Json)
}

pub async fn track_reopen(
    State(state): State<AppState>,
    Json(payload): Json<TrackActionPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    let number = payload.ticket_number.trim().to_uppercase();
    let row: Option<(i64, String, String, String, String)> = sqlx::query_as(
        "SELECT id, tracking_token_hash, status, requester_name, title FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;

    let Some((ticket_id, stored_hash, status, req_name, title)) = row else {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    };
    if !verify_tracking_token(&stored_hash, &payload.token) {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    }
    if status != "resolved" {
        return Err(AppError::BadRequest("Hanya tiket berstatus Sudah diperbaiki yang dapat dibuka kembali.".to_string()));
    }

    sqlx::query("UPDATE tickets SET status = 'in_progress', resolved_at = NULL, closed_at = NULL, updated_at = NOW() WHERE id = $1")
        .bind(ticket_id)
        .execute(&state.db)
        .await?;

    let reason = payload.note.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let detail = match reason {
        Some(r) => format!("Pelapor membuka kembali tiket: {}", r),
        None => "Pelapor membuka kembali tiket".to_string(),
    };
    log_ticket_event(&state.db, ticket_id, &req_name, "reopen", Some(&detail)).await;

    for staff_email in notifier::staff_emails(&state.db).await {
        notifier::send_async(
            state.config.clone(),
            staff_email,
            format!("[Dibuka Kembali] {} - {}", number, title),
            format!("Pelapor ({}) membuka kembali tiket {}.\n\nIT Helpdesk UPITRA", req_name, number),
        );
    }

    crate::routes::tickets::load_ticket_bundle(&state.db, ticket_id, false).await.map(Json)
}

#[derive(Deserialize)]
pub struct TrackFeedbackPayload {
    pub ticket_number: String,
    pub token: String,
    pub rating: i16,
    pub comment: Option<String>,
}

pub async fn track_feedback(
    State(state): State<AppState>,
    Json(payload): Json<TrackFeedbackPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    if !(1..=5).contains(&payload.rating) {
        return Err(AppError::BadRequest("Penilaian harus 1 sampai 5.".to_string()));
    }
    let number = payload.ticket_number.trim().to_uppercase();
    let row: Option<(i64, String, String, String)> = sqlx::query_as(
        "SELECT id, tracking_token_hash, status, requester_name FROM tickets WHERE ticket_number = $1",
    )
    .bind(&number)
    .fetch_optional(&state.db)
    .await?;

    let Some((ticket_id, stored_hash, status, req_name)) = row else {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    };
    if !verify_tracking_token(&stored_hash, &payload.token) {
        return Err(AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string()));
    }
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
        log_ticket_event(&state.db, ticket_id, &req_name, "status", Some("Sudah diperbaiki → Tiket selesai: Pelapor memberi penilaian")).await;
    }

    crate::routes::tickets::load_ticket_bundle(&state.db, ticket_id, false).await.map(Json)
}

/// Unggah lampiran dengan nomor tiket + kode lacak (pelapor tanpa login).
pub async fn track_upload(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<serde_json::Value>, AppError> {
    let bad = |e: axum::extract::multipart::MultipartError| AppError::BadRequest(e.to_string());
    let denied = || AppError::Unauthorized("Nomor tiket atau kode lacak tidak cocok.".to_string());
    let (mut number, mut token) = (String::new(), String::new());
    let mut ticket_id = None;
    let mut count = 0usize;

    // `ticket_number` dan `token` harus dikirim sebelum file.
    while let Some(field) = multipart.next_field().await.map_err(bad)? {
        match field.name() {
            Some("ticket_number") => number = field.text().await.map_err(bad)?.trim().to_uppercase(),
            Some("token") => token = field.text().await.map_err(bad)?,
            _ => {
                let id = match ticket_id {
                    Some(id) => id,
                    None => {
                        let row: Option<(i64, String)> =
                            sqlx::query_as("SELECT id, tracking_token_hash FROM tickets WHERE ticket_number = $1")
                                .bind(&number)
                                .fetch_optional(&state.db)
                                .await?;
                        let (id, hash) = row.ok_or_else(denied)?;
                        if !verify_tracking_token(&hash, &token) {
                            return Err(denied());
                        }
                        ticket_id = Some(id);
                        id
                    }
                };
                let name = field.file_name().unwrap_or("file").to_string();
                let bytes = field.bytes().await.map_err(bad)?;
                if bytes.is_empty() {
                    continue;
                }
                attachment::save_uploaded_file(&state.db, &state.config.upload_dir, id, None, &name, &bytes, false).await?;
                count += 1;
            }
        }
    }

    Ok(Json(json!({ "ok": true, "uploaded": count })))
}

#[derive(Deserialize)]
pub struct FileQuery {
    pub ticket_number: Option<String>,
    pub token: Option<String>,
}

pub async fn download_file(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    Query(q): Query<FileQuery>,
    user: Option<AuthUser>,
) -> Result<impl axum::response::IntoResponse, AppError> {
    let row: Option<(i64, String, String, String, bool, Option<i64>, String, String)> = sqlx::query_as(
        "SELECT a.ticket_id, a.original_name, a.stored_name, a.mime, a.is_internal,
                t.requester_user_id, t.ticket_number, t.tracking_token_hash
         FROM attachments a
         JOIN tickets t ON t.id = a.ticket_id
         WHERE a.id = $1",
    )
    .bind(id)
    .fetch_optional(&state.db)
    .await?;

    let Some((_tid, orig_name, stored_name, mime, is_internal, req_uid, t_num, t_hash)) = row else {
        return Err(AppError::NotFound("Lampiran tidak ditemukan.".to_string()));
    };

    let is_staff = user.as_ref().map(|u| u.is_staff()).unwrap_or(false);
    let is_owner = user.as_ref().map(|u| Some(u.id) == req_uid).unwrap_or(false);
    let is_tracker = match (q.ticket_number.as_deref(), q.token.as_deref()) {
        (Some(n), Some(tok)) => n.trim().to_uppercase() == t_num && verify_tracking_token(&t_hash, tok),
        _ => false,
    };

    if !is_staff && !((is_owner || is_tracker) && !is_internal) {
        return Err(AppError::NotFound("Lampiran tidak ditemukan.".to_string()));
    }

    let safe_name = std::path::Path::new(&stored_name)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| AppError::NotFound("File tidak valid.".to_string()))?;
    let path = std::path::Path::new(&state.config.upload_dir).join(safe_name);
    let bytes = tokio::fs::read(&path)
        .await
        .map_err(|_| AppError::NotFound("File tidak ditemukan di server.".to_string()))?;

    let disp = format!("attachment; filename=\"{}\"", orig_name.replace('"', "_"));
    Ok((
        [
            (axum::http::header::CONTENT_TYPE, mime),
            (axum::http::header::CONTENT_DISPOSITION, disp),
            (axum::http::header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_string()),
            (axum::http::header::CONTENT_SECURITY_POLICY, "default-src 'none'; sandbox".to_string()),
            (axum::http::header::CACHE_CONTROL, "private, no-store".to_string()),
        ],
        bytes,
    ))
}
