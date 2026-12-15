use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

#[derive(Debug)]
pub enum AppError {
    BadRequest(String),
    Unauthorized(String),
    Forbidden(String),
    NotFound(String),
    TooManyRequests(String),
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, msg) = match self {
            Self::BadRequest(m) => (StatusCode::BAD_REQUEST, m),
            Self::Unauthorized(m) => (StatusCode::UNAUTHORIZED, m),
            Self::Forbidden(m) => (StatusCode::FORBIDDEN, m),
            Self::NotFound(m) => (StatusCode::NOT_FOUND, m),
            Self::TooManyRequests(m) => (StatusCode::TOO_MANY_REQUESTS, m),
            Self::Internal(m) => {
                tracing::error!("Internal error: {}", m);
                (StatusCode::INTERNAL_SERVER_ERROR, "Terjadi kesalahan pada server.".to_string())
            }
        };
        (status, Json(json!({ "error": msg }))).into_response()
    }
}

impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        match err {
            sqlx::Error::RowNotFound => Self::NotFound("Data tidak ditemukan.".to_string()),
            sqlx::Error::Database(db) => match db.code().as_deref() {
                Some("22001") => Self::BadRequest("Salah satu isian terlalu panjang.".to_string()),
                Some("23503" | "23514") => Self::BadRequest("Salah satu pilihan tidak valid.".to_string()),
                Some("23505") => Self::BadRequest("Data tersebut sudah ada.".to_string()),
                _ => Self::Internal(db.to_string()),
            },
            other => Self::Internal(other.to_string()),
        }
    }
}
