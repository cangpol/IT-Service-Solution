use crate::{
    config::AppConfig,
    services::{
        notifier,
        ticket::{log_ticket_event, sla_state},
    },
};
use chrono::{DateTime, Duration, Utc};
use sqlx::PgPool;

pub async fn run_maintenance(db: &PgPool, cfg: &AppConfig) {
    let now = Utc::now();

    // 1. Auto-close tiket resolved > 5 hari
    let cutoff = now - Duration::days(5);
    let resolved: Vec<(i64, String, String, String, String)> = sqlx::query_as(
        "SELECT id, ticket_number, title, requester_name, requester_email
         FROM tickets
         WHERE status = 'resolved' AND resolved_at <= $1 AND updated_at <= $1
         LIMIT 100",
    )
    .bind(cutoff)
    .fetch_all(db)
    .await
    .unwrap_or_default();

    for (id, number, title, req_name, req_email) in resolved {
        if sqlx::query("UPDATE tickets SET status = 'closed', closed_at = $1 WHERE id = $2")
            .bind(now)
            .bind(id)
            .execute(db)
            .await
            .is_ok()
        {
            log_ticket_event(
                db,
                id,
                "Sistem",
                "status",
                Some("Sudah diperbaiki → Tiket selesai: Ditutup otomatis setelah 5 hari tanpa tanggapan"),
            )
            .await;
            notifier::send_async(
                cfg.clone(),
                req_email,
                format!("[{}] Tiket ditutup otomatis", number),
                format!(
                    "Halo {},\n\nTiket {} (\"{}\") telah ditutup otomatis setelah 5 hari.\n\nIT Helpdesk UPITRA",
                    req_name, number, title
                ),
            );
        }
    }

    // 2. Peringatan SLA & eskalasi prioritas otomatis
    let active: Vec<(i64, String, String, String, Option<DateTime<Utc>>, Option<DateTime<Utc>>, Option<DateTime<Utc>>)> =
        sqlx::query_as(
            "SELECT id, ticket_number, title, priority, resolution_due_at, sla_paused_at, sla_alerted_at
             FROM tickets
             WHERE status IN ('open', 'in_progress') AND resolution_due_at IS NOT NULL
             LIMIT 200",
        )
        .fetch_all(db)
        .await
        .unwrap_or_default();

    let staff = notifier::staff_emails(db).await;
    for (id, number, title, priority, due, paused, alerted) in active {
        let state_str = sla_state(due, None, paused, now);
        if state_str != "at_risk" && state_str != "breached" {
            continue;
        }
        if let Some(last) = alerted {
            if last > now - Duration::hours(4) {
                continue;
            }
        }
        for to in &staff {
            notifier::send_async(
                cfg.clone(),
                to.clone(),
                format!("[SLA {}] {} - {}", state_str.to_uppercase(), number, title),
                format!("Peringatan SLA untuk tiket {} (status: {}).", number, state_str),
            );
        }
        if state_str == "breached" {
            let next = match priority.as_str() {
                "low" => Some("medium"),
                "medium" => Some("high"),
                "high" => Some("critical"),
                _ => None,
            };
            if let Some(new_pri) = next {
                let _ = sqlx::query("UPDATE tickets SET priority = $1 WHERE id = $2")
                    .bind(new_pri)
                    .bind(id)
                    .execute(db)
                    .await;
                log_ticket_event(
                    db,
                    id,
                    "Sistem (Eskalasi SLA)",
                    "escalation",
                    Some(&format!("Eskalasi prioritas otomatis: {} → {}", priority, new_pri)),
                )
                .await;
            }
        }
        let _ = sqlx::query("UPDATE tickets SET sla_alerted_at = $1 WHERE id = $2")
            .bind(now)
            .bind(id)
            .execute(db)
            .await;
    }

    // 3. Anonimisasi data pribadi UU PDP (tiket closed > 2 tahun)
    let anon_cutoff = now - Duration::days(730);
    let old_closed: Vec<i64> = sqlx::query_scalar(
        "SELECT id FROM tickets WHERE status = 'closed' AND closed_at <= $1 AND requester_email != 'anonymized@upitra.ac.id' LIMIT 200",
    )
    .bind(anon_cutoff)
    .fetch_all(db)
    .await
    .unwrap_or_default();

    for id in old_closed {
        // Nama di percakapan & riwayat serta lampiran pelapor ikut dibersihkan, sebelum nama di tiket ditimpa.
        for sql in [
            "UPDATE ticket_events SET actor_name = 'Anonim' WHERE ticket_id = $1 AND actor_name = (SELECT requester_name FROM tickets WHERE id = $1)",
            "UPDATE ticket_messages SET sender_name = 'Anonim', user_id = NULL WHERE ticket_id = $1 AND sender_type = 'requester'",
        ] {
            if let Err(e) = sqlx::query(sql).bind(id).execute(db).await {
                tracing::error!("Anonimisasi tiket {} gagal: {}", id, e);
            }
        }
        let files: Vec<String> = sqlx::query_scalar("DELETE FROM attachments WHERE ticket_id = $1 AND is_internal = FALSE RETURNING stored_name")
            .bind(id)
            .fetch_all(db)
            .await
            .unwrap_or_default();
        for f in files {
            let _ = tokio::fs::remove_file(std::path::Path::new(&cfg.upload_dir).join(f)).await;
        }
        if sqlx::query(
            "UPDATE tickets SET requester_user_id = NULL, requester_name = 'Anonim', requester_email = 'anonymized@upitra.ac.id',
             requester_phone = NULL, requester_identifier = NULL, submit_ip = NULL, device_id = NULL, device_name = NULL WHERE id = $1",
        )
        .bind(id)
        .execute(db)
        .await
        .is_ok()
        {
            log_ticket_event(
                db,
                id,
                "Sistem (UU PDP)",
                "anonymized",
                Some("Data pribadi dianonimkan setelah masa retensi 2 tahun"),
            )
            .await;
        }
    }

    // 4. Anonimisasi permintaan laptop yang sudah diputus/dibatalkan > 2 tahun.
    // Data surat (nomor, unit, spesifikasi, penandatangan) tetap ada sebagai arsip.
    if let Err(e) = sqlx::query(
        "UPDATE laptop_requests SET user_id = NULL, requester_name = 'Anonim', requester_email = 'anonymized@upitra.ac.id',
         requester_identifier = NULL, current_device = NULL, reason = 'Dianonimkan', admin_note = NULL, tracking_token_hash = NULL
         WHERE status IN ('approved', 'rejected', 'cancelled') AND COALESCE(decided_at, updated_at) <= $1
           AND requester_email <> 'anonymized@upitra.ac.id'",
    )
    .bind(anon_cutoff)
    .execute(db)
    .await
    {
        tracing::error!("Anonimisasi permintaan laptop gagal: {}", e);
    }
}
