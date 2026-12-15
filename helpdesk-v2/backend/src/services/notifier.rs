use crate::config::AppConfig;
use lettre::{
    message::{header::ContentType, Attachment, Mailbox, MultiPart, SinglePart},
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};
use sqlx::PgPool;

pub fn send_async(cfg: AppConfig, to: String, subject: String, body: String) {
    tokio::spawn(async move {
        if cfg.smtp_host.is_none() {
            tracing::info!("[EMAIL SIMULASI] To: {} | Subject: {}", to, subject);
        } else if let Err(e) = send(&cfg, &to, &subject, body, None).await {
            tracing::error!("Gagal mengirim email ke {}: {}", to, e);
        }
    });
}

/// Kirim satu email dan laporkan hasilnya; lampiran berupa (nama file, isi PDF).
pub async fn send(cfg: &AppConfig, to: &str, subject: &str, body: String, pdf: Option<(String, Vec<u8>)>) -> Result<(), String> {
    let host = cfg.smtp_host.as_deref().ok_or("SMTP belum dikonfigurasi di server.")?;
    let from: Mailbox = cfg.smtp_from.parse().map_err(|_| "SMTP_FROM tidak valid.")?;
    let to: Mailbox = to.parse().map_err(|_| "Alamat email tujuan tidak valid.")?;
    let message = Message::builder().from(from).to(to).subject(subject);
    let email = match pdf {
        None => message.body(body),
        Some((name, bytes)) => message.multipart(
            MultiPart::mixed()
                .singlepart(SinglePart::plain(body))
                .singlepart(Attachment::new(name).body(bytes, ContentType::parse("application/pdf").map_err(|e| e.to_string())?)),
        ),
    }
    .map_err(|e| e.to_string())?;

    let mut builder = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(host).map_err(|e| e.to_string())?.port(cfg.smtp_port);
    if let (Some(u), Some(p)) = (cfg.smtp_user.clone(), cfg.smtp_pass.clone()) {
        builder = builder.credentials(Credentials::new(u, p));
    }
    builder.build().send(email).await.map_err(|e| e.to_string())?;
    Ok(())
}

pub async fn staff_emails(db: &PgPool) -> Vec<String> {
    sqlx::query_scalar(
        "SELECT email FROM users WHERE role IN ('superadmin', 'admin', 'technician') AND is_active = TRUE",
    )
    .fetch_all(db)
    .await
    .unwrap_or_default()
}

pub async fn admin_emails(db: &PgPool) -> Vec<String> {
    sqlx::query_scalar("SELECT email FROM users WHERE role IN ('superadmin', 'admin') AND is_active = TRUE")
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
