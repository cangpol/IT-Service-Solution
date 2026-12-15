//! Pembatasan laju per IP + rute publik.
// shortcut: hitungan disimpan di memori satu proses; pindahkan ke database/Redis bila backend dijalankan lebih dari satu instans.

use crate::{error::AppError, services::auth::client_ip};
use axum::{
    extract::{ConnectInfo, MatchedPath, Request, State},
    http::Method,
    middleware::Next,
    response::Response,
};
use std::{
    collections::HashMap,
    net::SocketAddr,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

const WINDOW: Duration = Duration::from_secs(300);

#[derive(Clone, Default)]
pub struct Throttle(Arc<Mutex<HashMap<String, (Instant, u32)>>>);

impl Throttle {
    /// `true` bila permintaan masih dalam batas `capacity` per 5 menit.
    pub fn allow(&self, key: String, capacity: u32, now: Instant) -> bool {
        let mut map = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if map.len() > 10_000 {
            map.retain(|_, (start, _)| now.duration_since(*start) < WINDOW);
        }
        let entry = map.entry(key).or_insert((now, 0));
        if now.duration_since(entry.0) >= WINDOW {
            *entry = (now, 0);
        }
        entry.1 += 1;
        entry.1 <= capacity
    }
}

fn capacity(path: &str) -> Option<u32> {
    Some(match path {
        "/api/track/resend" | "/api/laptop/resend" => 3,
        "/api/submit" | "/api/laptop" | "/api/laptop/track/cancel" | "/api/track/feedback" | "/api/track/close" | "/api/track/reopen" => 5,
        "/api/track" | "/api/laptop/track" | "/api/track/reply" | "/api/track/attachments" | "/api/auth/login" | "/api/kb/:id/vote"
        | "/api/account/mfa/enable" | "/api/account/mfa/disable" => 10,
        _ => return None,
    })
}

pub async fn limit(
    State(throttle): State<Throttle>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    path: MatchedPath,
    request: Request,
    next: Next,
) -> Result<Response, AppError> {
    if request.method() == Method::POST {
        if let Some(cap) = capacity(path.as_str()) {
            let key = format!("{}|{}", client_ip(request.headers(), addr.ip()), path.as_str());
            if !throttle.allow(key, cap, Instant::now()) {
                return Err(AppError::TooManyRequests("Terlalu banyak permintaan. Coba lagi beberapa menit lagi.".to_string()));
            }
        }
    }
    Ok(next.run(request).await)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_limit_resets_after_window() {
        let t = Throttle::default();
        let now = Instant::now();
        assert!((0..3).all(|_| t.allow("a".into(), 3, now)));
        assert!(!t.allow("a".into(), 3, now));
        assert!(t.allow("b".into(), 3, now));
        assert!(t.allow("a".into(), 3, now + WINDOW));
    }
}
