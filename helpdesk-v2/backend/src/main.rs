mod config;
mod error;
mod routes;
mod services;
mod state;
mod worker;

use axum::{
    extract::{DefaultBodyLimit, State},
    http::{header, HeaderValue, Method},
    routing::{delete, get, patch, post},
    Json, Router,
};
use config::AppConfig;
use serde::Serialize;
use sqlx::postgres::PgPoolOptions;
use state::AppState;
use std::net::SocketAddr;
use tower_http::cors::CorsLayer;
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

/// Total lampiran 30 MB + overhead multipart (nginx: 35 MB).
const UPLOAD_LIMIT: usize = 32 * 1024 * 1024;

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    service: &'static str,
    database: &'static str,
}

async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    let db_ok = sqlx::query_scalar::<_, i32>("SELECT 1")
        .fetch_one(&state.db)
        .await
        .is_ok();

    Json(HealthResponse {
        status: if db_ok { "ok" } else { "degraded" },
        service: "helpdesk-upitra-rust-api",
        database: if db_ok { "postgresql-connected" } else { "postgresql-disconnected" },
    })
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();

    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let cfg = AppConfig::from_env();

    let pool = PgPoolOptions::new()
        .max_connections(15)
        .connect_lazy(&cfg.database_url)
        .expect("DATABASE_URL tidak valid");

    if let Err(e) = sqlx::migrate!("./migrations").run(&pool).await {
        tracing::warn!("Migrasi SQLx dilewati saat startup (pastikan PostgreSQL aktif): {}", e);
    } else {
        seed_initial_admin(&pool).await;
    }

    // Background maintenance worker setiap 1 jam
    let worker_pool = pool.clone();
    let worker_cfg = cfg.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(3600));
        loop {
            interval.tick().await;
            worker::run_maintenance(&worker_pool, &worker_cfg).await;
        }
    });

    let cors = match &cfg.cors_origin {
        Some(origin) => CorsLayer::new()
            .allow_origin(origin.parse::<HeaderValue>().expect("CORS_ORIGIN tidak valid"))
            .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE])
            .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION])
            .allow_credentials(true),
        // Tanpa CORS_ORIGIN: hanya same-origin (lewat nginx / proxy Vite).
        None => CorsLayer::new(),
    };

    let state = AppState {
        db: pool,
        config: cfg.clone(),
    };

    let app = Router::new()
        .route("/api/health", get(health))
        // Publik & KB
        .route("/api/home", get(routes::public::home))
        .route("/api/kb", get(routes::public::kb_list))
        .route("/api/kb/suggest", get(routes::public::kb_suggest))
        .route("/api/kb/:id", get(routes::public::kb_show))
        .route("/api/kb/:id/vote", post(routes::public::kb_vote))
        .route("/api/submit", post(routes::public::submit_ticket))
        .route("/api/track", post(routes::public::track_lookup))
        .route("/api/track/resend", post(routes::public::track_resend))
        .route("/api/track/reply", post(routes::public::track_reply))
        .route("/api/track/close", post(routes::public::track_close))
        .route("/api/track/reopen", post(routes::public::track_reopen))
        .route("/api/track/feedback", post(routes::public::track_feedback))
        .route("/api/files/:id", get(routes::public::download_file))
        .route("/api/track/attachments", post(routes::public::track_upload).layer(DefaultBodyLimit::max(UPLOAD_LIMIT)))
        // Auth
        .route("/api/auth/login", post(routes::auth::login))
        .route("/api/auth/logout", post(routes::auth::logout))
        .route("/api/auth/me", get(routes::auth::me))
        .route("/api/auth/sso/status", get(routes::auth::sso_status))
        .route("/api/auth/sso/office365", get(routes::auth::office365_login))
        .route("/api/auth/sso/office365/callback", get(routes::auth::office365_callback))
        .route("/api/account/password", post(routes::admin::change_own_password))
        .route("/api/account/mfa", get(routes::mfa::status))
        .route("/api/account/mfa/setup", post(routes::mfa::setup))
        .route("/api/account/mfa/enable", post(routes::mfa::enable))
        .route("/api/account/mfa/disable", post(routes::mfa::disable))
        // Tiket (Login / Staf)
        .route("/api/tickets", get(routes::tickets::list_tickets))
        .route("/api/tickets/mine", get(routes::tickets::mine_tickets))
        .route("/api/tickets/:number", get(routes::tickets::show_ticket))
        .route("/api/tickets/:number", patch(routes::tickets::update_ticket))
        .route("/api/tickets/:number/reply", post(routes::tickets::reply_ticket))
        .route("/api/tickets/:number/approve", post(routes::tickets::approve_ticket))
        .route("/api/tickets/:number/problem", post(routes::tickets::link_problem))
        .route("/api/tickets/:number/spam", post(routes::tickets::spam_review))
        .route("/api/tickets/:number/attachments", post(routes::tickets::upload_attachment).layer(DefaultBodyLimit::max(UPLOAD_LIMIT)))
        // Problem, KPI, & Admin
        .route("/api/problems", get(routes::admin::list_problems))
        .route("/api/problems", post(routes::admin::create_problem))
        .route("/api/problems/:id", get(routes::admin::show_problem))
        .route("/api/problems/:id", patch(routes::admin::update_problem))
        .route("/api/changes", get(routes::changes::list_changes).post(routes::changes::create_change))
        .route("/api/changes/:id/action", post(routes::changes::act_on_change))
        .route("/api/reports/kpi", get(routes::reports::reports_kpi))
        .route("/api/reports/export", get(routes::reports::reports_export))
        .route("/api/admin/catalog", get(routes::admin::get_catalog))
        .route("/api/admin/categories", post(routes::admin::save_category))
        .route("/api/admin/categories/:id", delete(routes::admin::delete_category))
        .route("/api/admin/sla", post(routes::admin::save_sla))
        .route("/api/admin/announcements", post(routes::admin::save_announcement))
        .route("/api/admin/announcements/:id", delete(routes::admin::delete_announcement))
        .route("/api/admin/holidays", post(routes::admin::create_holiday))
        .route("/api/admin/holidays/:id", delete(routes::admin::delete_holiday))
        .route("/api/admin/assets", get(routes::admin::list_assets))
        .route("/api/admin/assets", post(routes::admin::save_asset))
        .route("/api/admin/assets/:id", delete(routes::admin::delete_asset))
        .route("/api/admin/users", get(routes::admin::list_users))
        .route("/api/admin/users", post(routes::admin::create_user))
        .route("/api/admin/users/:id", patch(routes::admin::update_user).delete(routes::admin::delete_user))
        .route("/api/admin/users/:id/profile", post(routes::admin::update_user_profile))
        .route("/api/admin/users/:id/reset", post(routes::admin::reset_user_password))
        .route("/api/admin/kb", get(routes::admin::list_kb).post(routes::admin::save_kb))
        .route("/api/admin/kb/:id", delete(routes::admin::delete_kb))
        .route("/api/admin/media", post(routes::media::upload).layer(DefaultBodyLimit::max(services::media::MAX_BYTES + 64 * 1024)))
        .route("/api/media/:name", get(routes::media::show))
        // Permintaan laptop: publik (kode lacak), keputusan Admin, master spesifikasi
        .route("/api/license", post(routes::license::create))
        .route("/api/license/mine", get(routes::license::mine))
        .route("/api/license/:id/cancel", post(routes::license::cancel))
        .route("/api/admin/license", get(routes::license::admin_list))
        .route("/api/admin/license/:id/review", post(routes::license::review))
        .route("/api/laptop/meta", get(routes::laptop::meta))
        .route("/api/laptop", post(routes::laptop::create))
        .route("/api/laptop/resend", post(routes::laptop::resend))
        .route("/api/laptop/track", post(routes::laptop::track))
        .route("/api/laptop/track/cancel", post(routes::laptop::cancel))
        .route("/api/laptop/track/letter", get(routes::laptop::track_letter))
        .route("/api/laptop/mine", get(routes::laptop::mine))
        .route("/api/laptop/:id/cancel", post(routes::laptop::cancel_mine))
        .route("/api/laptop/:id", get(routes::laptop::show))
        .route("/api/laptop/:id/letter", get(routes::laptop::letter))
        .route("/api/admin/laptop", get(routes::laptop::admin_list))
        .route("/api/admin/laptop/:id/review", post(routes::laptop::review))
        .route("/api/admin/laptop/:id/forward", post(routes::laptop::forward))
        .route("/api/admin/laptop-specs", get(routes::laptop::list_specs).post(routes::laptop::save_spec))
        .route("/api/admin/laptop-specs/:id", delete(routes::laptop::delete_spec))
        .route("/api/admin/letter-settings", get(routes::laptop::get_settings))
        .route("/api/admin/letter-settings", post(routes::laptop::save_settings))
        .route("/api/admin/letter-settings/signature", get(routes::laptop::get_signature))
        .route("/api/admin/letter-settings/signature", post(routes::laptop::upload_signature))
        .route("/api/verify/:code", get(routes::laptop::verify))
        .route("/api/admin/blocklist", get(routes::admin::list_blocklist))
        .route("/api/admin/blocklist", post(routes::admin::add_blocklist))
        .route("/api/admin/blocklist/:id", delete(routes::admin::delete_blocklist))
        .route("/api/admin/audit", get(routes::admin::list_audit))
        .route_layer(axum::middleware::from_fn_with_state(
            services::throttle::Throttle::default(),
            services::throttle::limit,
        ))
        .with_state(state)
        // Jawaban API tidak boleh tersimpan di cache/riwayat browser (data akun tampil lagi lewat tombol Kembali setelah keluar); media publik mengatur cache-nya sendiri.
        .layer(SetResponseHeaderLayer::if_not_present(header::CACHE_CONTROL, HeaderValue::from_static("no-store")))
        .layer(TraceLayer::new_for_http())
        .layer(cors);

    let addr: SocketAddr = cfg.bind_addr.parse().expect("BIND_ADDR tidak valid");
    tracing::info!("Backend Rust berjalan di http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
        .await
        .unwrap();
}

async fn seed_initial_admin(db: &sqlx::PgPool) {
    let admin_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE role IN ('admin', 'superadmin')")
        .fetch_one(db)
        .await
        .unwrap_or(1);
    if admin_count > 0 {
        return;
    }

    let email = std::env::var("ADMIN_EMAIL").unwrap_or_else(|_| "admin@upitra.ac.id".to_string());
    let (password, generated) = match std::env::var("ADMIN_PASSWORD") {
        Ok(p) if !p.trim().is_empty() => (p, false),
        _ => {
            let tok = services::ticket::new_tracking_token();
            (format!("{}#9a", tok), true)
        }
    };

    let Ok(pw_hash) = services::auth::hash_password(&password) else {
        return;
    };

    let res = sqlx::query(
        "INSERT INTO users (username, email, password_hash, full_name, role, is_active, force_password_reset)
         VALUES ('admin', $1, $2, 'Superadmin', 'superadmin', TRUE, $3)
         ON CONFLICT (email) DO NOTHING",
    )
    .bind(email.trim().to_lowercase())
    .bind(pw_hash)
    .bind(generated)
    .execute(db)
    .await;

    if res.is_ok() && generated {
        tracing::warn!(
            "Superadmin awal dibuat: {} | Password sementara (tampil sekali): {}",
            email,
            password
        );
    }
}
