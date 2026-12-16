use crate::{
    error::AppError,
    services::{
        auth::{require_admin, AuthUser},
        media,
    },
    state::AppState,
};
use axum::{
    extract::{Multipart, Path, State},
    http::header,
    response::IntoResponse,
    Json,
};
use serde_json::json;

pub async fn upload(State(state): State<AppState>, user: AuthUser, mut multipart: Multipart) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&user)?;
    let bad = |e: axum::extract::multipart::MultipartError| AppError::BadRequest(e.to_string());
    while let Some(field) = multipart.next_field().await.map_err(bad)? {
        if field.file_name().is_none() {
            continue;
        }
        let bytes = field.bytes().await.map_err(bad)?;
        if bytes.len() > media::MAX_BYTES {
            return Err(AppError::BadRequest("Ukuran gambar maksimal 5 MB.".to_string()));
        }
        let (clean, ext) = tokio::task::spawn_blocking(move || media::normalize(&bytes))
            .await
            .map_err(|e| AppError::Internal(e.to_string()))??;
        let name = media::put(&state.config, clean, ext).await?;
        return Ok(Json(json!({ "url": format!("/api/media/{name}") })));
    }
    Err(AppError::BadRequest("Tidak ada gambar yang dikirim.".to_string()))
}

pub async fn show(State(state): State<AppState>, Path(name): Path<String>) -> Result<impl IntoResponse, AppError> {
    let missing = || AppError::NotFound("Gambar tidak ditemukan.".to_string());
    let mime = media::content_type(&name).ok_or_else(missing)?;
    let bytes = media::get(&state.config, &name).await?.ok_or_else(missing)?;
    Ok((
        [
            (header::CONTENT_TYPE, mime),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            (header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
        ],
        bytes,
    ))
}
