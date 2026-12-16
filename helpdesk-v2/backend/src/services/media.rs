//! Gambar blog: validasi + encode ulang, disimpan di MinIO (bucket privat, hanya diakses backend).
use crate::{config::AppConfig, error::AppError};
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader};
use rand::Rng;
use reqwest::{StatusCode, Url};
use rusty_s3::{Bucket, Credentials, S3Action, UrlStyle};
use std::{io::Cursor, time::Duration};

pub const MAX_BYTES: usize = 5 * 1024 * 1024;
const MAX_WIDTH: u32 = 1600;
const SIGN_FOR: Duration = Duration::from_secs(60);

fn storage(cfg: &AppConfig) -> Result<(Bucket, Credentials), AppError> {
    let (Some(endpoint), Some(key), Some(secret)) = (&cfg.minio_endpoint, &cfg.minio_access_key, &cfg.minio_secret_key) else {
        return Err(AppError::BadRequest("Penyimpanan gambar (MinIO) belum dikonfigurasi di server.".to_string()));
    };
    let url = Url::parse(endpoint).map_err(|e| AppError::Internal(format!("MINIO_ENDPOINT tidak valid: {e}")))?;
    let bucket = Bucket::new(url, UrlStyle::Path, cfg.minio_bucket.clone(), "us-east-1").map_err(|e| AppError::Internal(e.to_string()))?;
    Ok((bucket, Credentials::new(key.clone(), secret.clone())))
}

fn client() -> Result<reqwest::Client, AppError> {
    reqwest::Client::builder().timeout(Duration::from_secs(20)).build().map_err(|e| AppError::Internal(e.to_string()))
}

/// Decode lalu encode ulang: memastikan berkas benar-benar gambar dan membuang EXIF (termasuk lokasi GPS).
pub fn normalize(bytes: &[u8]) -> Result<(Vec<u8>, &'static str), AppError> {
    let bad = || AppError::BadRequest("Berkas harus berupa gambar JPG, PNG, atau WebP.".to_string());
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format().map_err(|_| bad())?;
    let format = reader.format().filter(|f| matches!(f, ImageFormat::Jpeg | ImageFormat::Png | ImageFormat::WebP)).ok_or_else(bad)?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(8000);
    limits.max_image_height = Some(8000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|_| bad())?;
    let orientation = decoder.orientation().map_err(|_| bad())?;
    let mut img = DynamicImage::from_decoder(decoder).map_err(|_| bad())?;
    img.apply_orientation(orientation);
    if img.width() > MAX_WIDTH {
        img = img.thumbnail(MAX_WIDTH, u32::MAX);
    }
    let (out_format, ext) = if format == ImageFormat::Jpeg { (ImageFormat::Jpeg, "jpg") } else { (ImageFormat::Png, "png") };
    if ext == "jpg" {
        img = DynamicImage::ImageRgb8(img.to_rgb8());
    }
    let mut out = Vec::new();
    img.write_to(&mut Cursor::new(&mut out), out_format).map_err(|e| AppError::Internal(e.to_string()))?;
    Ok((out, ext))
}

/// Simpan gambar yang sudah dinormalkan; mengembalikan nama objek.
pub async fn put(cfg: &AppConfig, bytes: Vec<u8>, ext: &str) -> Result<String, AppError> {
    let (bucket, creds) = storage(cfg)?;
    let http = client()?;
    let name = format!("{:032x}.{ext}", rand::thread_rng().gen::<u128>());
    let down = |e: reqwest::Error| AppError::Internal(format!("MinIO tidak dapat dihubungi: {}", e.without_url()));
    for first_try in [true, false] {
        let url = bucket.put_object(Some(&creds), &name).sign(SIGN_FOR);
        let res = http.put(url).body(bytes.clone()).send().await.map_err(down)?;
        if res.status().is_success() {
            return Ok(name);
        }
        if first_try && res.status() == StatusCode::NOT_FOUND {
            // Bucket belum ada (instalasi baru).
            http.put(bucket.create_bucket(&creds).sign(SIGN_FOR)).send().await.map_err(down)?;
            continue;
        }
        return Err(AppError::Internal(format!("MinIO menolak unggahan: {}", res.status())));
    }
    Err(AppError::Internal("MinIO menolak unggahan.".to_string()))
}

/// Nama objek selalu 32 digit heksa + .png/.jpg; nama lain tidak pernah diteruskan ke MinIO.
pub fn content_type(name: &str) -> Option<&'static str> {
    let (stem, ext) = name.split_once('.')?;
    if stem.len() != 32 || !stem.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) {
        return None;
    }
    match ext {
        "png" => Some("image/png"),
        "jpg" => Some("image/jpeg"),
        _ => None,
    }
}

pub async fn get(cfg: &AppConfig, name: &str) -> Result<Option<Vec<u8>>, AppError> {
    let (bucket, creds) = storage(cfg)?;
    let url = bucket.get_object(Some(&creds), name).sign(SIGN_FOR);
    let down = |e: reqwest::Error| AppError::Internal(format!("MinIO tidak dapat dihubungi: {}", e.without_url()));
    let res = client()?.get(url).send().await.map_err(down)?;
    match res.status() {
        s if s.is_success() => Ok(Some(res.bytes().await.map_err(down)?.to_vec())),
        StatusCode::NOT_FOUND => Ok(None),
        s => Err(AppError::Internal(format!("MinIO menolak pembacaan: {s}"))),
    }
}

/// Bersihkan HTML dari editor: tanpa skrip/atribut event, gambar hanya dari penyimpanan sendiri.
pub fn sanitize_article(html: &str) -> String {
    ammonia::Builder::default()
        .attribute_filter(|element, attribute, value| {
            if element == "img" && attribute == "src" && !value.strip_prefix("/api/media/").is_some_and(|n| content_type(n).is_some()) {
                return None;
            }
            Some(value.into())
        })
        .clean(html)
        .to_string()
}

/// Ada teks yang terbaca atau minimal satu gambar.
pub fn has_content(clean_html: &str) -> bool {
    let text = ammonia::Builder::empty().clean(clean_html).to_string();
    !text.replace("&nbsp;", " ").trim().is_empty() || clean_html.contains("src=\"/api/media/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_scripts_and_foreign_images() {
        let ours = format!("/api/media/{}.png", "a".repeat(32));
        let clean = sanitize_article(&format!(
            "<p onclick=\"x()\">hai</p><script>x()</script><img src=\"{ours}\"><img src=\"https://lain.example/a.png\"><img src=\"/api/media/../auth/logout\">"
        ));
        assert!(clean.contains(&ours) && clean.contains("hai"));
        assert!(!clean.contains("script") && !clean.contains("onclick") && !clean.contains("lain.example") && !clean.contains("logout"));
        assert!(!has_content("<p> </p>"));
    }
}
