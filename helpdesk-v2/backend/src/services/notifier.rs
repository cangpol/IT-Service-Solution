use crate::config::AppConfig;
use lettre::{
    message::Mailbox,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};
use sqlx::PgPool;

pub fn send_async(cfg: AppConfig, to: String, subject: String, body: String) {
    tokio::spawn(async move {
        let Some(host) = cfg.smtp_host.as_deref() else {
            tracing::info!("[EMAIL SIMULASI] To: {} | Subject: {}", to, subject);
            return;
        };

        let Ok(from_mb) = cfg.smtp_from.parse::<Mailbox>() else {
            tracing::warn!("SMTP_FROM tidak valid: {}", cfg.smtp_from);
            return;
        };
        let Ok(to_mb) = to.parse::<Mailbox>() else {
            tracing::warn!("Email tujuan tidak valid: {}", to);
            return;
        };

        let Ok(email) = Message::builder()
            .from(from_mb)
            .to(to_mb)
            .subject(subject)
            .body(body)
        else {
            return;
        };

        let mut builder = match AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(host) {
            Ok(b) => b.port(cfg.smtp_port),
            Err(e) => {
                tracing::error!("SMTP relay error: {}", e);
                return;
            }
        };

        if let (Some(u), Some(p)) = (cfg.smtp_user, cfg.smtp_pass) {
            builder = builder.credentials(Credentials::new(u, p));
        }

        let mailer = builder.build();
        if let Err(e) = mailer.send(email).await {
            tracing::error!("Gagal mengirim email ke {}: {}", to, e);
        }
    });
}

pub async fn staff_emails(db: &PgPool) -> Vec<String> {
    sqlx::query_scalar(
        "SELECT email FROM users WHERE role IN ('superadmin', 'admin', 'technician') AND is_active = TRUE",
    )
    .fetch_all(db)
    .await
    .unwrap_or_default()
}

/// Teknisi yang ditugaskan; bila belum ada, semua staf.
pub async fn assignee_or_staff_emails(db: &PgPool, ticket_id: i64) -> Vec<String> {
    let assignee: Option<String> = sqlx::query_scalar(
        "SELECT u.email FROM tickets t JOIN users u ON u.id = t.assigned_to WHERE t.id = $1 AND u.is_active = TRUE",
    )
    .bind(ticket_id)
    .fetch_optional(db)
    .await
    .unwrap_or_default();
    match assignee {
        Some(email) => vec![email],
        None => staff_emails(db).await,
    }
}
