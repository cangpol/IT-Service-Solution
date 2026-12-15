use crate::error::AppError;
use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveTime, Timelike, Utc};
use rand::Rng;
use sha2::{Digest, Sha256};
use sqlx::PgPool;

pub const BUSINESS_START_HOUR: u32 = 8;
pub const BUSINESS_END_HOUR: u32 = 16;

pub const PRIORITIES: &[&str] = &["low", "medium", "high", "critical"];
pub const TYPES: &[&str] = &["incident", "service_request"];
pub const URGENCIES: &[&str] = &["low", "medium", "high"];
pub const STATUSES: &[&str] = &["open", "in_progress", "pending", "resolved", "closed", "spam"];

pub fn allowed_transitions(from: &str) -> &'static [&'static str] {
    match from {
        "open" => &["in_progress", "pending", "resolved", "spam"],
        "in_progress" => &["pending", "resolved", "spam"],
        "pending" => &["in_progress", "resolved", "spam"],
        "resolved" => &["closed", "in_progress"],
        "spam" => &["open"],
        _ => &[],
    }
}

pub fn new_tracking_token() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    (0..16)
        .map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char)
        .collect()
}

pub fn hash_tracking_token(token: &str) -> String {
    let normalized = token.trim().to_uppercase();
    Sha256::digest(normalized.as_bytes())
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect()
}

pub fn verify_tracking_token(stored_hash: &str, token: &str) -> bool {
    let candidate = hash_tracking_token(token);
    if stored_hash.len() != candidate.len() {
        return false;
    }
    stored_hash
        .bytes()
        .zip(candidate.bytes())
        .fold(0u8, |acc, (a, b)| acc | (a ^ b))
        == 0
}

/// Menghitung tenggat SLA berdasarkan jam kerja kampus (Senin-Jumat, 08:00-16:00)
/// dengan mengecualikan akhir pekan dan daftar hari libur nasional.
pub fn add_business_minutes(
    start: DateTime<Utc>,
    minutes: i64,
    holidays: &[NaiveDate],
) -> DateTime<Utc> {
    // Konversi ke WIB (+07:00) untuk evaluasi jam kerja lokal kampus
    let wib_offset = chrono::FixedOffset::east_opt(7 * 3600).unwrap();
    let mut current = start.with_timezone(&wib_offset);
    let mut remaining = minutes.max(0);

    while remaining > 0 {
        let date = current.date_naive();
        let weekday = date.weekday().number_from_monday(); // 1..7

        if weekday >= 6 || holidays.contains(&date) {
            let next_day = date + Duration::days(1);
            current = next_day
                .and_time(NaiveTime::from_hms_opt(BUSINESS_START_HOUR, 0, 0).unwrap())
                .and_local_timezone(wib_offset)
                .unwrap();
            continue;
        }

        let win_start = date
            .and_time(NaiveTime::from_hms_opt(BUSINESS_START_HOUR, 0, 0).unwrap())
            .and_local_timezone(wib_offset)
            .unwrap();
        let win_end = date
            .and_time(NaiveTime::from_hms_opt(BUSINESS_END_HOUR, 0, 0).unwrap())
            .and_local_timezone(wib_offset)
            .unwrap();

        if current < win_start {
            current = win_start;
        }
        if current >= win_end {
            let next_day = date + Duration::days(1);
            current = next_day
                .and_time(NaiveTime::from_hms_opt(BUSINESS_START_HOUR, 0, 0).unwrap())
                .and_local_timezone(wib_offset)
                .unwrap();
            continue;
        }

        let available = (win_end - current).num_minutes();
        if available <= 0 {
            let next_day = date + Duration::days(1);
            current = next_day
                .and_time(NaiveTime::from_hms_opt(BUSINESS_START_HOUR, 0, 0).unwrap())
                .and_local_timezone(wib_offset)
                .unwrap();
            continue;
        }

        if remaining <= available {
            return (current + Duration::minutes(remaining)).with_timezone(&Utc);
        }

        remaining -= available;
        let next_day = date + Duration::days(1);
        current = next_day
            .and_time(NaiveTime::from_hms_opt(BUSINESS_START_HOUR, 0, 0).unwrap())
            .and_local_timezone(wib_offset)
            .unwrap();
    }

    current.with_timezone(&Utc)
}

pub fn sla_state(
    resolution_due_at: Option<DateTime<Utc>>,
    resolved_at: Option<DateTime<Utc>>,
    sla_paused_at: Option<DateTime<Utc>>,
    now: DateTime<Utc>,
) -> &'static str {
    let Some(due) = resolution_due_at else {
        return "none";
    };
    if let Some(res) = resolved_at {
        return if res > due { "breached" } else { "met" };
    }
    if sla_paused_at.is_some() {
        return "paused";
    }
    if now > due {
        return "breached";
    }
    if (due - now).num_seconds() < 3600 {
        "at_risk"
    } else {
        "ok"
    }
}

pub async fn next_ticket_number(db: &PgPool) -> Result<String, AppError> {
    let year = Utc::now().year();
    let seq: i32 = sqlx::query_scalar(
        "INSERT INTO ticket_counters (year, last_number) VALUES ($1, 1)
         ON CONFLICT (year) DO UPDATE SET last_number = ticket_counters.last_number + 1
         RETURNING last_number",
    )
    .bind(year)
    .fetch_one(db)
    .await?;

    Ok(format!("UPITRA-{}-{:05}", year, seq))
}

pub async fn compute_sla_dates(
    db: &PgPool,
    priority: &str,
    from: DateTime<Utc>,
    paused_seconds: i32,
) -> Result<(Option<DateTime<Utc>>, Option<DateTime<Utc>>), AppError> {
    let row: Option<(i32, i32)> = sqlx::query_as(
        "SELECT response_minutes, resolution_minutes FROM sla_policies WHERE priority = $1",
    )
    .bind(priority)
    .fetch_optional(db)
    .await?;

    let Some((resp_min, reso_min)) = row else {
        return Ok((None, None));
    };

    let holidays: Vec<NaiveDate> = sqlx::query_scalar("SELECT holiday_date FROM holidays")
        .fetch_all(db)
        .await
        .unwrap_or_default();

    let mut resp = add_business_minutes(from, resp_min as i64, &holidays);
    let mut reso = add_business_minutes(from, reso_min as i64, &holidays);
    if paused_seconds > 0 {
        resp = resp + Duration::seconds(paused_seconds as i64);
        reso = reso + Duration::seconds(paused_seconds as i64);
    }

    Ok((Some(resp), Some(reso)))
}

pub async fn log_ticket_event(
    db: &PgPool,
    ticket_id: i64,
    actor: &str,
    event: &str,
    detail: Option<&str>,
) {
    let actor_trunc: String = actor.chars().take(120).collect();
    let detail_trunc: Option<String> = detail.map(|d| d.chars().take(500).collect());
    let _ = sqlx::query(
        "INSERT INTO ticket_events (ticket_id, actor_name, event, detail) VALUES ($1, $2, $3, $4)",
    )
    .bind(ticket_id)
    .bind(actor_trunc)
    .bind(event)
    .bind(detail_trunc)
    .execute(db)
    .await;
}

#[allow(dead_code)]
fn _keep_timelike_import() -> u32 {
    NaiveTime::from_hms_opt(8, 0, 0).unwrap().hour()
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    #[test]
    fn test_business_minutes_skips_weekend_and_holiday() {
        let wib = chrono::FixedOffset::east_opt(7 * 3600).unwrap();
        // Senin 2026-12-07 15:30 WIB -> 08:30 UTC
        let start = wib.with_ymd_and_hms(2026, 12, 7, 15, 30, 0).unwrap().with_timezone(&Utc);
        let holidays = vec![NaiveDate::from_ymd_opt(2026, 12, 8).unwrap()]; // Selasa libur
        let due = add_business_minutes(start, 60, &holidays).with_timezone(&wib);
        assert_eq!(due.format("%Y-%m-%d %H:%M").to_string(), "2026-12-09 08:30");
    }

    #[test]
    fn test_tracking_token_roundtrip() {
        let tok = new_tracking_token();
        assert_eq!(tok.len(), 16);
        let hash = hash_tracking_token(&tok);
        assert!(verify_tracking_token(&hash, &format!(" {} ", tok.to_lowercase())));
        assert!(!verify_tracking_token(&hash, "WRONGTOKEN123456"));
    }

    #[test]
    fn test_sla_state_cases() {
        let now = Utc::now();
        assert_eq!(sla_state(None, None, None, now), "none");
        assert_eq!(sla_state(Some(now + Duration::hours(2)), None, Some(now), now), "paused");
        assert_eq!(sla_state(Some(now + Duration::hours(2)), Some(now), None, now), "met");
        assert_eq!(sla_state(Some(now - Duration::hours(1)), None, None, now), "breached");
    }
}
