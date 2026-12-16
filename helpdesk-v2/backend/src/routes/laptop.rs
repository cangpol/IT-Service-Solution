//! Permintaan laptop Dosen/Tendik (wajib akun; kode lacak hanya untuk permintaan lama), keputusan Admin, master spesifikasi, penandatangan
//! (Superadmin), surat rekomendasi PDF, dan verifikasi keaslian publik.

use crate::{
    error::AppError,
    services::{
        auth::{require_admin, require_superadmin, AuthUser},
        laptop as svc,
        letter_pdf::{self, LetterData},
        notifier,
        ticket::{hash_tracking_token, new_tracking_token, verify_tracking_token},
    },
    state::AppState,
};
use axum::{
    extract::{Multipart, Path, Query, State},
    http::header,
    response::IntoResponse,
    Json,
};
use chrono::{DateTime, NaiveDate, Utc};
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{FromRow, PgPool};

const SELECT_COLS: &str = "id, request_number, user_id, requester_name, requester_email, requester_identifier, department,
    staff_type, usage_type, reason, current_device, needed_by, status, spec_tier, spec_cpu, spec_ram, spec_storage,
    spec_display, spec_gpu, spec_os, spec_other, spec_budget, admin_note, reviewed_by_name, verified_at, decided_at,
    letter_number, verify_code, signer_name, signer_nip, signer_title, signer_signature, created_at, updated_at";

#[derive(Serialize, FromRow, Clone)]
pub struct LaptopRequest {
    pub id: i64,
    pub request_number: String,
    pub user_id: Option<i64>,
    pub requester_name: String,
    pub requester_email: String,
    pub requester_identifier: Option<String>,
    pub department: String,
    pub staff_type: String,
    pub usage_type: String,
    pub reason: String,
    pub current_device: Option<String>,
    pub needed_by: Option<NaiveDate>,
    pub status: String,
    pub spec_tier: Option<String>,
    pub spec_cpu: Option<String>,
    pub spec_ram: Option<String>,
    pub spec_storage: Option<String>,
    pub spec_display: Option<String>,
    pub spec_gpu: Option<String>,
    pub spec_os: Option<String>,
    pub spec_other: Option<String>,
    pub spec_budget: Option<i64>,
    pub admin_note: Option<String>,
    pub reviewed_by_name: Option<String>,
    pub verified_at: Option<DateTime<Utc>>,
    pub decided_at: Option<DateTime<Utc>>,
    pub letter_number: Option<String>,
    pub verify_code: Option<String>,
    pub signer_name: Option<String>,
    pub signer_nip: Option<String>,
    pub signer_title: Option<String>,
    #[serde(skip)]
    pub signer_signature: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

async fn find(db: &PgPool, id: i64) -> Result<LaptopRequest, AppError> {
    sqlx::query_as::<_, LaptopRequest>(&format!("SELECT {SELECT_COLS} FROM laptop_requests WHERE id = $1"))
        .bind(id)
        .fetch_optional(db)
        .await?
        .ok_or_else(|| AppError::NotFound("Permintaan tidak ditemukan.".to_string()))
}

async fn audit(db: &PgPool, user: &AuthUser, action: &str, target: &str) {
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, actor_name, action, target) VALUES ($1, $2, $3, $4)")
        .bind(user.id)
        .bind(&user.full_name)
        .bind(action)
        .bind(target)
        .execute(db)
        .await;
}

fn clean(v: &Option<String>, max: usize) -> Result<Option<String>, AppError> {
    let t = v.as_deref().map(str::trim).filter(|s| !s.is_empty());
    match t {
        Some(s) if s.chars().count() > max => Err(AppError::BadRequest(format!("Isian terlalu panjang (maks. {max} karakter)."))),
        Some(s) => Ok(Some(s.to_string())),
        None => Ok(None),
    }
}

// ---------------------------------------------------------------------------
// Referensi (dipakai form React)
// ---------------------------------------------------------------------------

pub async fn meta() -> Json<serde_json::Value> {
    let pairs = |l: &[(&str, &str)]| l.iter().map(|(k, v)| json!({ "key": k, "label": v })).collect::<Vec<_>>();
    Json(json!({
        "statuses": pairs(&svc::STATUSES),
        "staff_types": pairs(&svc::STAFF_TYPES),
        "usage_types": pairs(&svc::USAGE_TYPES),
    }))
}

// ---------------------------------------------------------------------------
// Pemohon (akun Dosen/Tendik)
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct CreatePayload {
    pub department: String,
    pub identifier: Option<String>,
    pub usage_type: String,
    pub reason: String,
    pub current_device: Option<String>,
    pub needed_by: Option<String>,
    pub privacy_consent: bool,
}

pub async fn create(State(state): State<AppState>, user: AuthUser, Json(p): Json<CreatePayload>) -> Result<Json<serde_json::Value>, AppError> {
    if !matches!(user.role.as_str(), "dosen" | "tendik") {
        return Err(AppError::Forbidden("Permintaan laptop hanya untuk akun Dosen dan Tendik.".to_string()));
    }
    if !p.privacy_consent {
        return Err(AppError::BadRequest("Anda harus menyetujui pemrosesan data pribadi sesuai UU PDP.".to_string()));
    }
    // Identitas dan status kepegawaian diambil dari akun, bukan dari isian form.
    let name = user.full_name.clone();
    let email = user.email.to_lowercase();
    if !svc::is_key(&svc::USAGE_TYPES, &p.usage_type) {
        return Err(AppError::BadRequest("Pilih kebutuhan utama.".to_string()));
    }
    let department = clean(&Some(p.department.clone()), 120)?
        .filter(|d| d.chars().count() >= 2)
        .ok_or_else(|| AppError::BadRequest("Unit kerja / Prodi wajib diisi.".to_string()))?;
    let reason = p.reason.trim().to_string();
    let reason_len = reason.chars().count();
    if reason_len < 30 {
        return Err(AppError::BadRequest("Alasan minimal 30 karakter agar Admin dapat menilai kebutuhan Anda.".to_string()));
    }
    if reason_len > 3000 {
        return Err(AppError::BadRequest("Alasan maksimal 3000 karakter.".to_string()));
    }
    let needed_by = match p.needed_by.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(s) => {
            let d = NaiveDate::parse_from_str(s, "%Y-%m-%d").map_err(|_| AppError::BadRequest("Tanggal dibutuhkan tidak valid.".to_string()))?;
            if d < svc::wib(Utc::now()).date_naive() {
                return Err(AppError::BadRequest("Tanggal dibutuhkan tidak boleh di masa lalu.".to_string()));
            }
            Some(d)
        }
        None => None,
    };
    let identifier = clean(&p.identifier, 40)?;
    let current_device = clean(&p.current_device, 255)?;

    // Nomor permintaan berurutan per tahun: LPT-2026-0001 (dikunci agar tidak bentrok).
    let (year, _) = svc::now_year_month();
    let prefix = format!("LPT-{year}-");
    let mut tx = state.db.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock(hashtext('laptop_request_number'))").execute(&mut *tx).await?;
    let last: Option<String> = sqlx::query_scalar(
        "SELECT request_number FROM laptop_requests WHERE request_number LIKE $1 ORDER BY request_number DESC LIMIT 1",
    )
    .bind(format!("{prefix}%"))
    .fetch_optional(&mut *tx)
    .await?;
    let n = last.and_then(|s| s[prefix.len()..].parse::<u32>().ok()).unwrap_or(0) + 1;
    let number = format!("{prefix}{n:04}");

    let id: i64 = sqlx::query_scalar(
        "INSERT INTO laptop_requests (request_number, requester_name, requester_email, requester_identifier, department,
            staff_type, usage_type, reason, current_device, needed_by, status, user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'submitted', $11) RETURNING id",
    )
    .bind(&number)
    .bind(&name)
    .bind(&email)
    .bind(identifier)
    .bind(&department)
    .bind(&user.role)
    .bind(&p.usage_type)
    .bind(&reason)
    .bind(current_device)
    .bind(needed_by)
    .bind(user.id)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    let base = state.config.frontend_url.trim_end_matches('/');
    notifier::send_async(
        state.config.clone(),
        email,
        format!("[{number}] Permintaan laptop diterima"),
        format!("Halo {name},\n\nPermintaan Anda diterima.\nNomor: {number}\nPantau di {base}/laptop (masuk dengan akun Anda).\n\nIT Helpdesk UPITRA"),
    );
    for to in notifier::admin_emails(&state.db).await {
        notifier::send_async(
            state.config.clone(),
            to,
            format!("[Permintaan Laptop] {number} - {name}"),
            format!("Permintaan laptop baru dari {name} ({department}).\nPeriksa di: {base}/admin/laptop/{id}\n\nIT Helpdesk UPITRA"),
        );
    }

    Ok(Json(json!({ "id": id, "request_number": number })))
}

pub async fn mine(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<LaptopRequest>>, AppError> {
    let rows = sqlx::query_as::<_, LaptopRequest>(&format!("SELECT {SELECT_COLS} FROM laptop_requests WHERE user_id = $1 ORDER BY id DESC"))
        .bind(user.id)
        .fetch_all(&state.db)
        .await?;
    Ok(Json(rows.into_iter().map(for_requester).collect()))
}

pub async fn cancel_mine(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>) -> Result<Json<serde_json::Value>, AppError> {
    let res = sqlx::query("UPDATE laptop_requests SET status = 'cancelled', updated_at = NOW() WHERE id = $1 AND user_id = $2 AND status IN ('submitted', 'verified')")
        .bind(id)
        .bind(user.id)
        .execute(&state.db)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::BadRequest("Permintaan tidak ditemukan atau sudah diputuskan.".to_string()));
    }
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct TrackPayload {
    pub request_number: String,
    pub token: String,
}

/// Cari permintaan lewat nomor + kode lacak. Pesan gagal sama agar nomor tidak bisa ditebak-tebak.
async fn find_by_token(db: &PgPool, number: &str, token: &str) -> Result<LaptopRequest, AppError> {
    let denied = || AppError::Unauthorized("Nomor permintaan atau kode lacak tidak cocok.".to_string());
    let row: Option<(i64, Option<String>)> = sqlx::query_as("SELECT id, tracking_token_hash FROM laptop_requests WHERE request_number = $1")
        .bind(number.trim().to_uppercase())
        .fetch_optional(db)
        .await?;
    match row {
        Some((id, Some(hash))) if verify_tracking_token(&hash, token) => find(db, id).await,
        _ => Err(denied()),
    }
}

/// Catatan Admin baru boleh dilihat pemohon setelah ada keputusan.
fn for_requester(mut r: LaptopRequest) -> LaptopRequest {
    if !matches!(r.status.as_str(), "approved" | "rejected") {
        r.admin_note = None;
    }
    r
}

fn public_view(r: LaptopRequest) -> Json<serde_json::Value> {
    Json(json!({ "request": for_requester(r) }))
}

pub async fn track(State(state): State<AppState>, Json(p): Json<TrackPayload>) -> Result<Json<serde_json::Value>, AppError> {
    Ok(public_view(find_by_token(&state.db, &p.request_number, &p.token).await?))
}

pub async fn cancel(State(state): State<AppState>, Json(p): Json<TrackPayload>) -> Result<Json<serde_json::Value>, AppError> {
    let r = find_by_token(&state.db, &p.request_number, &p.token).await?;
    let res = sqlx::query("UPDATE laptop_requests SET status = 'cancelled', updated_at = NOW() WHERE id = $1 AND status IN ('submitted', 'verified')")
        .bind(r.id)
        .execute(&state.db)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::BadRequest("Permintaan yang sudah diputuskan tidak dapat dibatalkan.".to_string()));
    }
    Ok(public_view(find(&state.db, r.id).await?))
}

#[derive(Deserialize)]
pub struct ResendPayload {
    pub request_number: String,
    pub email: String,
}

pub async fn resend(State(state): State<AppState>, Json(p): Json<ResendPayload>) -> Result<Json<serde_json::Value>, AppError> {
    let token = new_tracking_token();
    let number = p.request_number.trim().to_uppercase();
    let row: Option<String> = sqlx::query_scalar(
        "UPDATE laptop_requests SET tracking_token_hash = $1 WHERE request_number = $2 AND LOWER(requester_email) = $3 AND user_id IS NULL RETURNING requester_email",
    )
    .bind(hash_tracking_token(&token))
    .bind(&number)
    .bind(p.email.trim().to_lowercase())
    .fetch_optional(&state.db)
    .await?;
    if let Some(email) = row {
        notifier::send_async(
            state.config.clone(),
            email,
            format!("[{number}] Kode lacak baru"),
            format!("Kode lacak baru permintaan {number}: {token}\n\nIT Helpdesk UPITRA"),
        );
    }
    Ok(Json(json!({ "message": "Jika nomor dan email cocok, kode lacak baru telah dikirim." })))
}

// ---------------------------------------------------------------------------
// Admin: lihat satu permintaan
// ---------------------------------------------------------------------------

pub async fn show(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let r = find(&state.db, id).await?;
    let settings = svc::letter_settings(&state.db).await?;
    Ok(Json(json!({ "request": r, "signer_ready": svc::signer_ready(&settings, &state.config.upload_dir) })))
}

// ---------------------------------------------------------------------------
// Surat rekomendasi PDF
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct LetterQuery {
    pub download: Option<String>,
}

pub async fn letter(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
    Query(q): Query<LetterQuery>,
) -> Result<impl IntoResponse, AppError> {
    let r = find(&state.db, id).await?;
    if !user.is_admin() && r.user_id != Some(user.id) {
        return Err(AppError::NotFound("Permintaan tidak ditemukan.".to_string()));
    }
    let pdf = build_letter(&state, &r).await?;
    Ok(pdf_response(&r, pdf, q.download.as_deref() == Some("1")))
}

#[derive(Deserialize)]
pub struct TrackLetterQuery {
    pub request_number: String,
    pub token: String,
    pub download: Option<String>,
}

pub async fn track_letter(State(state): State<AppState>, Query(q): Query<TrackLetterQuery>) -> Result<impl IntoResponse, AppError> {
    let r = find_by_token(&state.db, &q.request_number, &q.token).await?;
    let pdf = build_letter(&state, &r).await?;
    Ok(pdf_response(&r, pdf, q.download.as_deref() == Some("1")))
}

async fn build_letter(state: &AppState, r: &LaptopRequest) -> Result<Vec<u8>, AppError> {
    let (Some(letter_number), Some(verify_code), Some(decided_at)) = (r.letter_number.clone(), r.verify_code.clone(), r.decided_at) else {
        return Err(AppError::BadRequest("Surat rekomendasi hanya tersedia untuk permintaan yang sudah disetujui.".to_string()));
    };
    if r.status != "approved" {
        return Err(AppError::BadRequest("Surat rekomendasi hanya tersedia untuk permintaan yang sudah disetujui.".to_string()));
    }

    let s = svc::letter_settings(&state.db).await?;
    let get = |k: &str| s.get(k).cloned().unwrap_or_default();
    let signature_image = match r.signer_signature.as_deref() {
        Some(f) if svc::is_safe_file_name(f) => tokio::fs::read(svc::signature_dir(&state.config.upload_dir).join(f)).await.ok(),
        _ => None,
    };
    let opt = |v: &Option<String>| v.clone().unwrap_or_default();
    let mut spec_rows: Vec<(String, String)> = [
        ("Prosesor", &r.spec_cpu),
        ("Memori (RAM)", &r.spec_ram),
        ("Penyimpanan", &r.spec_storage),
        ("Layar", &r.spec_display),
        ("Grafis", &r.spec_gpu),
        ("Sistem operasi", &r.spec_os),
        ("Kelengkapan lain", &r.spec_other),
    ]
    .into_iter()
    .filter(|(_, v)| v.as_deref().is_some_and(|x| !x.trim().is_empty()))
    .map(|(k, v)| (k.to_string(), opt(v)))
    .collect();
    if let Some(b) = r.spec_budget {
        spec_rows.push(("Perkiraan anggaran".into(), format!("Rp {}", rupiah(b))));
    }

    let data = LetterData {
        org_name: get("org_name"),
        unit_name: get("unit_name"),
        org_address: get("org_address"),
        city: get("city"),
        recipient: get("recipient"),
        letter_number: letter_number.clone(),
        letter_date: svc::tanggal_id(&svc::wib(decided_at)),
        request_number: r.request_number.clone(),
        request_date: svc::tanggal_id(&svc::wib(r.created_at)),
        requester_name: r.requester_name.clone(),
        requester_identifier: opt(&r.requester_identifier),
        staff_type: svc::label(&svc::STAFF_TYPES, &r.staff_type),
        department: r.department.clone(),
        usage_type: svc::label(&svc::USAGE_TYPES, &r.usage_type),
        reason: r.reason.clone(),
        spec_tier: r.spec_tier.clone(),
        spec_rows,
        admin_note: r.admin_note.clone(),
        signer_title: r.signer_title.clone().filter(|t| !t.is_empty()).unwrap_or_else(|| "Kepala Biro Teknologi Informasi".into()),
        signer_name: opt(&r.signer_name),
        signer_nip: opt(&r.signer_nip),
        signature_image,
        verify_url: format!("{}/verifikasi/{}", state.config.frontend_url.trim_end_matches('/'), verify_code),
        verify_code,
    };
    let pdf = tokio::task::spawn_blocking(move || letter_pdf::render(&data))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
        .map_err(AppError::Internal)?;

    Ok(pdf)
}

fn letter_file_name(r: &LaptopRequest) -> String {
    format!("Surat-Rekomendasi-{}.pdf", r.request_number)
}

fn pdf_response(r: &LaptopRequest, pdf: Vec<u8>, download: bool) -> impl IntoResponse {
    let disp = if download { "attachment" } else { "inline" };
    (
        [
            (header::CONTENT_TYPE, "application/pdf".to_string()),
            (header::CONTENT_DISPOSITION, format!("{disp}; filename=\"{}\"", letter_file_name(r))),
            (header::CACHE_CONTROL, "private, no-store".to_string()),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_string()),
        ],
        pdf,
    )
}

fn rupiah(n: i64) -> String {
    let s = n.to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push('.');
        }
        out.push(c);
    }
    out
}

// ---------------------------------------------------------------------------
// Admin / Superadmin: verifikasi & keputusan
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct AdminListQuery {
    pub status: Option<String>,
    pub q: Option<String>,
}

pub async fn admin_list(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<AdminListQuery>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let status = q.status.unwrap_or_default();
    let search = q.q.unwrap_or_default().trim().to_string();
    let rows = sqlx::query_as::<_, LaptopRequest>(&format!(
        "SELECT {SELECT_COLS} FROM laptop_requests
         WHERE ($1 = '' OR ($1 = 'open' AND status IN ('submitted', 'verified')) OR status = $1)
           AND ($2 = '' OR request_number ILIKE '%' || $2 || '%' OR requester_name ILIKE '%' || $2 || '%'
                OR department ILIKE '%' || $2 || '%' OR COALESCE(letter_number, '') ILIKE '%' || $2 || '%')
         ORDER BY id DESC LIMIT 200"
    ))
    .bind(&status)
    .bind(&search)
    .fetch_all(&state.db)
    .await?;
    let counts: Vec<(String, i64)> = sqlx::query_as("SELECT status, COUNT(*) FROM laptop_requests GROUP BY status")
        .fetch_all(&state.db)
        .await?;
    let counts: serde_json::Map<String, serde_json::Value> = counts.into_iter().map(|(k, v)| (k, json!(v))).collect();
    Ok(Json(json!({ "rows": rows, "counts": counts })))
}

#[derive(Deserialize)]
pub struct ReviewPayload {
    pub action: String, // save | approve | reject
    pub spec_tier: Option<String>,
    pub spec_cpu: Option<String>,
    pub spec_ram: Option<String>,
    pub spec_storage: Option<String>,
    pub spec_display: Option<String>,
    pub spec_gpu: Option<String>,
    pub spec_os: Option<String>,
    pub spec_other: Option<String>,
    pub spec_budget: Option<String>,
    pub admin_note: Option<String>,
}

pub async fn review(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(p): Json<ReviewPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let r = find(&state.db, id).await?;
    if !svc::is_open(&r.status) {
        return Err(AppError::BadRequest("Permintaan ini sudah diputuskan atau dibatalkan.".to_string()));
    }
    if !matches!(p.action.as_str(), "save" | "approve" | "reject") {
        return Err(AppError::BadRequest("Aksi tidak dikenal.".to_string()));
    }

    let tier = clean(&p.spec_tier, 100)?;
    let cpu = clean(&p.spec_cpu, 160)?;
    let ram = clean(&p.spec_ram, 80)?;
    let storage = clean(&p.spec_storage, 80)?;
    let display = clean(&p.spec_display, 120)?;
    let gpu = clean(&p.spec_gpu, 120)?;
    let os = clean(&p.spec_os, 120)?;
    let other = clean(&p.spec_other, 1000)?;
    let note = clean(&p.admin_note, 1000)?;
    let budget_digits: String = p.spec_budget.unwrap_or_default().chars().filter(char::is_ascii_digit).collect();
    let budget: Option<i64> = if budget_digits.is_empty() {
        None
    } else {
        Some(budget_digits.parse().map_err(|_| AppError::BadRequest("Perkiraan anggaran tidak valid.".to_string()))?)
    };

    let mut tx = state.db.begin().await?;
    // Simpan spesifikasi & catatan dulu (berlaku untuk semua aksi), hanya bila status masih terbuka.
    let upd = sqlx::query(
        "UPDATE laptop_requests SET spec_tier = $1, spec_cpu = $2, spec_ram = $3, spec_storage = $4, spec_display = $5,
            spec_gpu = $6, spec_os = $7, spec_other = $8, spec_budget = $9, admin_note = $10,
            reviewed_by = $11, reviewed_by_name = $12, updated_at = NOW()
         WHERE id = $13 AND status IN ('submitted', 'verified')",
    )
    .bind(&tier)
    .bind(&cpu)
    .bind(&ram)
    .bind(&storage)
    .bind(&display)
    .bind(&gpu)
    .bind(&os)
    .bind(&other)
    .bind(budget)
    .bind(&note)
    .bind(user.id)
    .bind(&user.full_name)
    .bind(id)
    .execute(&mut *tx)
    .await?;
    if upd.rows_affected() == 0 {
        return Err(AppError::BadRequest("Permintaan sudah diputuskan oleh pengguna lain.".to_string()));
    }

    let message;
    match p.action.as_str() {
        "reject" => {
            if note.is_none() {
                return Err(AppError::BadRequest("Tuliskan alasan penolakan pada kolom catatan.".to_string()));
            }
            sqlx::query("UPDATE laptop_requests SET status = 'rejected', decided_at = NOW() WHERE id = $1")
                .bind(id)
                .execute(&mut *tx)
                .await?;
            message = "Permintaan ditolak dan pemohon diberi tahu.".to_string();
        }
        action => {
            if !svc::has_complete_spec([&cpu, &ram, &storage, &display, &os]) {
                return Err(AppError::BadRequest(
                    "Lengkapi spesifikasi wajib: prosesor, RAM, penyimpanan, layar, dan sistem operasi.".to_string(),
                ));
            }
            if action == "save" {
                sqlx::query("UPDATE laptop_requests SET status = 'verified', verified_at = NOW() WHERE id = $1")
                    .bind(id)
                    .execute(&mut *tx)
                    .await?;
                message = "Spesifikasi disimpan. Permintaan siap diputuskan.".to_string();
            } else {
                let settings = svc::letter_settings(&state.db).await?;
                if !svc::signer_ready(&settings, &state.config.upload_dir) {
                    return Err(AppError::BadRequest(
                        "Identitas dan gambar tanda tangan Kepala Biro IT belum diatur oleh Superadmin.".to_string(),
                    ));
                }
                let get = |k: &str| settings.get(k).cloned().unwrap_or_default();
                let (year, month) = svc::now_year_month();
                // Nomor surat berurutan per tahun; kunci agar persetujuan bersamaan tidak bentrok.
                sqlx::query("SELECT pg_advisory_xact_lock(hashtext('laptop_letter_number'))").execute(&mut *tx).await?;
                let seq: i32 = sqlx::query_scalar("SELECT COALESCE(MAX(letter_seq), 0) + 1 FROM laptop_requests WHERE letter_year = $1")
                    .bind(year)
                    .fetch_one(&mut *tx)
                    .await?;
                let code = get("code");
                let number = svc::letter_number(seq, month, year, if code.trim().is_empty() { "REK-LPT/BTI" } else { code.trim() });
                sqlx::query(
                    "UPDATE laptop_requests SET status = 'approved', decided_at = NOW(), verified_at = COALESCE(verified_at, NOW()),
                        letter_year = $1, letter_seq = $2, letter_number = $3, verify_code = $4,
                        signer_name = $5, signer_nip = $6, signer_title = $7, signer_signature = $8
                     WHERE id = $9",
                )
                .bind(year)
                .bind(seq)
                .bind(&number)
                .bind(svc::new_verify_code())
                .bind(get("signer_name"))
                .bind(get("signer_nip"))
                .bind(get("signer_title"))
                .bind(get("signer_signature"))
                .bind(id)
                .execute(&mut *tx)
                .await?;
                message = format!("Disetujui. Surat rekomendasi {number} siap diunduh pemohon.");
            }
        }
    }
    tx.commit().await?;

    let r = find(&state.db, id).await?;
    audit(&state.db, &user, &format!("laptop.{}", p.action), &format!("{} {}", r.request_number, r.letter_number.clone().unwrap_or_default())).await;
    if matches!(r.status.as_str(), "approved" | "rejected") {
        let ok = r.status == "approved";
        let mut body = format!(
            "Halo {},\n\nPermintaan laptop {} {}.\n",
            r.requester_name,
            r.request_number,
            if ok { "DISETUJUI" } else { "DITOLAK" }
        );
        if ok {
            let base = state.config.frontend_url.trim_end_matches('/');
            // Permintaan lama (sebelum wajib akun) diambil dengan kode lacak.
            let how = if r.user_id.is_some() {
                format!("{base}/laptop (masuk dengan akun Anda)")
            } else {
                format!("{base}/laptop/lacak (nomor {} dan kode lacak Anda)", r.request_number)
            };
            body.push_str(&format!(
                "Surat rekomendasi nomor {} dapat diunduh di {how} lalu diserahkan ke bagian pengadaan.\n",
                r.letter_number.clone().unwrap_or_default()
            ));
        }
        if let Some(n) = &r.admin_note {
            body.push_str(&format!("Catatan Biro TI: {n}\n"));
        }
        body.push_str("\nIT Helpdesk UPITRA");
        notifier::send_async(
            state.config.clone(),
            r.requester_email.clone(),
            format!("[{}] Permintaan laptop {}", r.request_number, if ok { "disetujui" } else { "ditolak" }),
            body,
        );
    }

    Ok(Json(json!({ "ok": true, "message": message, "request": r })))
}

// ---------------------------------------------------------------------------
// Admin: teruskan lewat email
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct ForwardPayload {
    pub to: String,
    pub message: Option<String>,
}

pub async fn forward(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(p): Json<ForwardPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let r = find(&state.db, id).await?;
    let to = p.to.trim().to_string();
    let note = clean(&p.message, 2000)?.unwrap_or_default();
    let pdf = if r.status == "approved" { Some((letter_file_name(&r), build_letter(&state, &r).await?)) } else { None };
    let spec: Vec<&str> = [&r.spec_cpu, &r.spec_ram, &r.spec_storage, &r.spec_display, &r.spec_gpu, &r.spec_os]
        .iter()
        .filter_map(|v| v.as_deref())
        .collect();
    let body = format!(
        "{note}\n\n--\nPermintaan laptop {}\nPemohon: {} ({}) - {}\nStatus: {}\nAlasan: {}\nSpesifikasi: {}\nCatatan Biro TI: {}\n\nDiteruskan oleh {} - IT Helpdesk UPITRA",
        r.request_number,
        r.requester_name,
        r.requester_email,
        r.department,
        svc::label(&svc::STATUSES, &r.status),
        r.reason,
        if spec.is_empty() { "belum ditetapkan".to_string() } else { spec.join(", ") },
        r.admin_note.as_deref().unwrap_or("-"),
        user.full_name,
    );
    notifier::send(&state.config, &to, &format!("[{}] Permintaan laptop {}", r.request_number, r.requester_name), body, pdf)
        .await
        .map_err(|e| AppError::BadRequest(format!("Email tidak terkirim: {e}")))?;
    audit(&state.db, &user, "laptop.forward", &format!("{} -> {}", r.request_number, to)).await;
    Ok(Json(json!({ "ok": true })))
}

// ---------------------------------------------------------------------------
// Admin: master data spesifikasi laptop
// ---------------------------------------------------------------------------

#[derive(Serialize, FromRow)]
pub struct SpecRow {
    pub id: i64,
    pub name: String,
    pub cpu: String,
    pub ram: String,
    pub storage: String,
    pub display: String,
    pub gpu: Option<String>,
    pub os: String,
    pub other: Option<String>,
    pub budget: Option<i64>,
    pub is_active: bool,
}

pub async fn list_specs(State(state): State<AppState>, user: AuthUser) -> Result<Json<Vec<SpecRow>>, AppError> {
    require_admin(&user)?;
    let rows = sqlx::query_as::<_, SpecRow>(
        "SELECT id, name, cpu, ram, storage, display, gpu, os, other, budget, is_active FROM laptop_specs ORDER BY is_active DESC, id",
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct SaveSpecPayload {
    pub id: Option<i64>,
    pub name: String,
    pub cpu: String,
    pub ram: String,
    pub storage: String,
    pub display: String,
    pub gpu: Option<String>,
    pub os: String,
    pub other: Option<String>,
    pub budget: Option<i64>,
    pub is_active: bool,
}

pub async fn save_spec(
    State(state): State<AppState>,
    user: AuthUser,
    Json(p): Json<SaveSpecPayload>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let required = |label: &str, v: &str, max: usize| {
        clean(&Some(v.to_string()), max)?.ok_or_else(|| AppError::BadRequest(format!("{label} wajib diisi.")))
    };
    let name = required("Nama paket", &p.name, 100)?;
    if p.budget.is_some_and(|b| b < 0) {
        return Err(AppError::BadRequest("Anggaran tidak boleh negatif.".to_string()));
    }
    let sql = match p.id {
        Some(_) => "UPDATE laptop_specs SET name = $1, cpu = $2, ram = $3, storage = $4, display = $5, gpu = $6, os = $7, other = $8, budget = $9, is_active = $10 WHERE id = $11",
        None => "INSERT INTO laptop_specs (name, cpu, ram, storage, display, gpu, os, other, budget, is_active) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
    };
    let mut query = sqlx::query(sql)
        .bind(&name)
        .bind(required("Prosesor", &p.cpu, 160)?)
        .bind(required("RAM", &p.ram, 80)?)
        .bind(required("Penyimpanan", &p.storage, 80)?)
        .bind(required("Layar", &p.display, 120)?)
        .bind(clean(&p.gpu, 120)?)
        .bind(required("Sistem operasi", &p.os, 120)?)
        .bind(clean(&p.other, 1000)?)
        .bind(p.budget)
        .bind(p.is_active);
    if let Some(id) = p.id {
        query = query.bind(id);
    }
    if query.execute(&state.db).await?.rows_affected() == 0 {
        return Err(AppError::NotFound("Spesifikasi tidak ditemukan.".to_string()));
    }
    audit(&state.db, &user, if p.id.is_some() { "spec.update" } else { "spec.create" }, &name).await;
    Ok(Json(json!({ "ok": true })))
}

pub async fn delete_spec(State(state): State<AppState>, user: AuthUser, Path(id): Path<i64>) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let name: String = sqlx::query_scalar("DELETE FROM laptop_specs WHERE id = $1 RETURNING name")
        .bind(id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Spesifikasi tidak ditemukan.".to_string()))?;
    audit(&state.db, &user, "spec.delete", &name).await;
    Ok(Json(json!({ "ok": true })))
}

// ---------------------------------------------------------------------------
// Superadmin: penandatangan surat (Kepala Biro IT) & kop
// ---------------------------------------------------------------------------

const SETTING_KEYS: [(&str, usize, bool); 9] = [
    // (kunci, panjang maks., wajib)
    ("org_name", 160, true),
    ("unit_name", 160, true),
    ("org_address", 255, false),
    ("city", 60, true),
    ("recipient", 160, true),
    ("code", 30, true),
    ("signer_name", 120, true),
    ("signer_nip", 40, false),
    ("signer_title", 160, true),
];

pub async fn get_settings(State(state): State<AppState>, user: AuthUser) -> Result<Json<serde_json::Value>, AppError> {
    require_superadmin(&user)?;
    let s = svc::letter_settings(&state.db).await?;
    let file = s.get("signer_signature").cloned().unwrap_or_default();
    let has_signature = svc::is_safe_file_name(&file) && svc::signature_dir(&state.config.upload_dir).join(&file).is_file();
    let values: serde_json::Map<String, serde_json::Value> =
        SETTING_KEYS.iter().map(|(k, _, _)| (k.to_string(), json!(s.get(*k).cloned().unwrap_or_default()))).collect();
    Ok(Json(json!({ "values": values, "has_signature": has_signature })))
}

pub async fn save_settings(
    State(state): State<AppState>,
    user: AuthUser,
    Json(p): Json<std::collections::HashMap<String, String>>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_superadmin(&user)?;
    let mut tx = state.db.begin().await?;
    for (key, max, required) in SETTING_KEYS {
        let v = p.get(key).map(|s| s.trim().to_string()).unwrap_or_default();
        if required && v.is_empty() {
            return Err(AppError::BadRequest(format!("Kolom {key} wajib diisi.")));
        }
        if v.chars().count() > max {
            return Err(AppError::BadRequest(format!("Kolom {key} maksimal {max} karakter.")));
        }
        if key == "code" && !v.chars().all(|c| c.is_ascii_alphanumeric() || "/.-".contains(c)) {
            return Err(AppError::BadRequest("Kode nomor surat hanya boleh huruf, angka, '/', '.', '-'.".to_string()));
        }
        sqlx::query(
            "INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
        )
        .bind(format!("letter.{key}"))
        .bind(&v)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    audit(&state.db, &user, "letter.settings", p.get("signer_name").map(String::as_str).unwrap_or("")).await;
    Ok(Json(json!({ "ok": true })))
}

/// Unggah gambar tanda tangan (PNG/JPG, maks. 1 MB). Disimpan ulang sebagai PNG dengan nama acak;
/// file lama tidak dihapus agar surat yang sudah terbit tetap memakai tanda tangan aslinya.
pub async fn upload_signature(
    State(state): State<AppState>,
    user: AuthUser,
    mut multipart: Multipart,
) -> Result<Json<serde_json::Value>, AppError> {
    require_superadmin(&user)?;
    let mut bytes = None;
    while let Some(field) = multipart.next_field().await.map_err(|e| AppError::BadRequest(e.to_string()))? {
        if field.name() == Some("signature") {
            bytes = Some(field.bytes().await.map_err(|e| AppError::BadRequest(e.to_string()))?);
            break;
        }
    }
    let bytes = bytes.filter(|b| !b.is_empty()).ok_or_else(|| AppError::BadRequest("Pilih file gambar tanda tangan.".to_string()))?;
    if bytes.len() > 1024 * 1024 {
        return Err(AppError::BadRequest("Gambar tanda tangan maksimal 1 MB.".to_string()));
    }
    if !matches!(infer::get(&bytes).map(|k| k.mime_type()), Some("image/png" | "image/jpeg")) {
        return Err(AppError::BadRequest("Format harus PNG atau JPG.".to_string()));
    }
    let img = image::load_from_memory(&bytes).map_err(|_| AppError::BadRequest("Gambar tidak dapat dibaca.".to_string()))?;
    if img.width() > 3000 || img.height() > 1500 {
        return Err(AppError::BadRequest("Dimensi gambar maksimal 3000 x 1500 piksel.".to_string()));
    }
    let mut png = Vec::new();
    img.write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let dir = svc::signature_dir(&state.config.upload_dir);
    tokio::fs::create_dir_all(&dir).await.map_err(|e| AppError::Internal(e.to_string()))?;
    let mut rnd = [0u8; 12];
    rand::thread_rng().fill(&mut rnd);
    let name = format!("ttd-{}.png", rnd.iter().map(|b| format!("{b:02x}")).collect::<String>());
    tokio::fs::write(dir.join(&name), &png).await.map_err(|e| AppError::Internal(e.to_string()))?;
    sqlx::query(
        "INSERT INTO app_settings (key, value, updated_at) VALUES ('letter.signer_signature', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
    )
    .bind(&name)
    .execute(&state.db)
    .await?;
    audit(&state.db, &user, "letter.signature", &name).await;
    Ok(Json(json!({ "ok": true })))
}

pub async fn get_signature(State(state): State<AppState>, user: AuthUser) -> Result<impl IntoResponse, AppError> {
    require_superadmin(&user)?;
    let s = svc::letter_settings(&state.db).await?;
    let file = s.get("signer_signature").cloned().unwrap_or_default();
    if !svc::is_safe_file_name(&file) {
        return Err(AppError::NotFound("Belum ada tanda tangan.".to_string()));
    }
    let bytes = tokio::fs::read(svc::signature_dir(&state.config.upload_dir).join(&file))
        .await
        .map_err(|_| AppError::NotFound("Belum ada tanda tangan.".to_string()))?;
    Ok((
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, "private, no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        bytes,
    ))
}

// ---------------------------------------------------------------------------
// Publik: verifikasi keaslian surat (data minimal, sesuai UU PDP)
// ---------------------------------------------------------------------------

pub async fn verify(State(state): State<AppState>, Path(code): Path<String>) -> Result<Json<serde_json::Value>, AppError> {
    let code: String = code.chars().filter(char::is_ascii_alphanumeric).collect::<String>().to_uppercase();
    if code.len() != 20 {
        return Ok(Json(json!({ "valid": false })));
    }
    let r = sqlx::query_as::<_, LaptopRequest>(&format!(
        "SELECT {SELECT_COLS} FROM laptop_requests WHERE verify_code = $1 AND status = 'approved'"
    ))
    .bind(&code)
    .fetch_optional(&state.db)
    .await?;
    let Some(r) = r else { return Ok(Json(json!({ "valid": false }))) };
    let s = svc::letter_settings(&state.db).await?;
    let spec: Vec<String> = [&r.spec_cpu, &r.spec_ram, &r.spec_storage, &r.spec_display, &r.spec_gpu, &r.spec_os]
        .iter()
        .filter_map(|v| (*v).clone())
        .filter(|v| !v.trim().is_empty())
        .collect();
    Ok(Json(json!({
        "valid": true,
        "letter_number": r.letter_number,
        "letter_date": r.decided_at.map(|d| svc::tanggal_id(&svc::wib(d))),
        "requester_name": r.requester_name,
        "department": r.department,
        "spec_summary": spec.join(", "),
        "signer_name": r.signer_name,
        "signer_title": r.signer_title,
        "issuer": format!("{}, {}", s.get("unit_name").cloned().unwrap_or_default(), s.get("org_name").cloned().unwrap_or_default()),
    })))
}
