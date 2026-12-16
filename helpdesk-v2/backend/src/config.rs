use std::env;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub database_url: String,
    pub bind_addr: String,
    pub cors_origin: Option<String>,
    pub upload_dir: String,
    pub campus_email_domains: Vec<String>,
    pub smtp_host: Option<String>,
    pub smtp_port: u16,
    pub smtp_user: Option<String>,
    pub smtp_pass: Option<String>,
    pub smtp_from: String,
    pub frontend_url: String,
    pub m365_tenant_id: String,
    pub m365_client_id: Option<String>,
    pub m365_client_secret: Option<String>,
    pub m365_redirect_uri: String,
    pub minio_endpoint: Option<String>,
    pub minio_access_key: Option<String>,
    pub minio_secret_key: Option<String>,
    pub minio_bucket: String,
}

impl AppConfig {
    pub fn from_env() -> Self {
        let domains_raw = env::var("CAMPUS_EMAIL_DOMAINS")
            .unwrap_or_else(|_| "upitra.ac.id,student.upitra.ac.id".to_string());
        let campus_email_domains = if domains_raw.trim() == "*" || domains_raw.trim().is_empty() {
            vec![]
        } else {
            domains_raw
                .split(',')
                .map(|s| s.trim().to_lowercase())
                .filter(|s| !s.is_empty())
                .collect()
        };

        // Tenant umum menerima organisasi Microsoft mana pun, dan email di profilnya bisa dipalsukan.
        let m365_tenant_id = env::var("M365_TENANT_ID").unwrap_or_default().trim().to_string();
        let tenant_ok = is_specific_tenant(&m365_tenant_id);
        let m365_client_id = env::var("M365_CLIENT_ID").ok().filter(|s| !s.is_empty() && tenant_ok);

        Self {
            database_url: env::var("DATABASE_URL").unwrap_or_else(|_| {
                "postgres://helpdesk_user:helpdesk_pass@127.0.0.1:5432/helpdesk_upitra".to_string()
            }),
            bind_addr: env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string()),
            cors_origin: env::var("CORS_ORIGIN").ok().filter(|s| !s.is_empty()),
            upload_dir: env::var("UPLOAD_DIR").unwrap_or_else(|_| "./uploads".to_string()),
            campus_email_domains,
            smtp_host: env::var("SMTP_HOST").ok().filter(|s| !s.is_empty() && s != "smtp.example.com"),
            smtp_port: env::var("SMTP_PORT").ok().and_then(|v| v.parse().ok()).unwrap_or(587),
            smtp_user: env::var("SMTP_USER").ok().filter(|s| !s.is_empty()),
            smtp_pass: env::var("SMTP_PASS").ok().filter(|s| !s.is_empty()),
            smtp_from: env::var("SMTP_FROM").unwrap_or_else(|_| "IT Helpdesk UPITRA <helpdesk@upitra.ac.id>".to_string()),
            frontend_url: env::var("FRONTEND_URL").unwrap_or_else(|_| "http://localhost:5173".to_string()),
            m365_tenant_id,
            m365_client_id,
            m365_client_secret: env::var("M365_CLIENT_SECRET").ok().filter(|s| !s.is_empty()),
            m365_redirect_uri: env::var("M365_REDIRECT_URI")
                .unwrap_or_else(|_| "http://localhost:5173/api/auth/sso/office365/callback".to_string()),
            minio_endpoint: env::var("MINIO_ENDPOINT").ok().filter(|s| !s.is_empty()),
            minio_access_key: env::var("MINIO_ACCESS_KEY").ok().filter(|s| !s.is_empty()),
            minio_secret_key: env::var("MINIO_SECRET_KEY").ok().filter(|s| !s.is_empty()),
            minio_bucket: env::var("MINIO_BUCKET").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| "helpdesk-media".to_string()),
        }
    }
}

fn is_specific_tenant(tenant: &str) -> bool {
    !matches!(tenant.to_lowercase().as_str(), "" | "common" | "organizations" | "consumers")
}

impl AppConfig {
    /// Cookie ditandai `Secure` bila situs dilayani lewat HTTPS.
    pub fn session_cookie(&self, token: &str, max_age: i64) -> String {
        let secure = if self.frontend_url.starts_with("https://") { "; Secure" } else { "" };
        format!("helpdesk_session={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age}{secure}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_common_tenant_is_rejected() {
        for t in ["", "common", "Organizations", "consumers"] {
            assert!(!is_specific_tenant(t));
        }
        assert!(is_specific_tenant("d9a2c984-0000-0000-0000-000000000000"));
    }
}
