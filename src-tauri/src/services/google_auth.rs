use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{DateTime, Duration, Utc};
use keyring::Entry;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use url::Url;
use uuid::Uuid;

const KEYRING_SERVICE: &str = "com.todo.taskmanager";
const KEYRING_TOKENS_USER: &str = "google_oauth_tokens";
const KEYRING_CLIENT_USER: &str = "google_oauth_client";

const GOOGLE_AUTH_ENDPOINT: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT: &str = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT: &str = "https://www.googleapis.com/oauth2/v3/userinfo";
const GOOGLE_REVOKE_ENDPOINT: &str = "https://oauth2.googleapis.com/revoke";
const OAUTH_SCOPES: &str = "https://www.googleapis.com/auth/drive.file openid email profile";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthStatusDto {
    pub is_signed_in: bool,
    pub email: Option<String>,
    pub name: Option<String>,
    pub has_client_id: bool,
    pub client_id_preview: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredTokens {
    access_token: String,
    refresh_token: Option<String>,
    expires_at: String,
    email: Option<String>,
    name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredClientConfig {
    client_id: String,
    client_secret: Option<String>,
}

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct OAuthErrorResponse {
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct UserInfoResponse {
    email: Option<String>,
    name: Option<String>,
}

fn keyring_entry(user: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, user).map_err(|e| format!("Failed to access OS keyring: {e}"))
}

fn load_tokens() -> Result<Option<StoredTokens>, String> {
    let entry = keyring_entry(KEYRING_TOKENS_USER)?;
    match entry.get_password() {
        Ok(raw) => serde_json::from_str::<StoredTokens>(&raw)
            .map(Some)
            .map_err(|e| format!("Corrupted stored auth tokens: {e}")),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to read stored auth tokens: {e}")),
    }
}

fn save_tokens(tokens: &StoredTokens) -> Result<(), String> {
    let entry = keyring_entry(KEYRING_TOKENS_USER)?;
    let raw = serde_json::to_string(tokens)
        .map_err(|e| format!("Failed to serialize auth tokens: {e}"))?;
    entry
        .set_password(&raw)
        .map_err(|e| format!("Failed to save auth tokens securely: {e}"))
}

fn clear_tokens() -> Result<(), String> {
    let entry = keyring_entry(KEYRING_TOKENS_USER)?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Failed to clear stored auth tokens: {e}")),
    }
}

fn load_client_config() -> Result<Option<StoredClientConfig>, String> {
    if let Ok(env_id) = std::env::var("GOOGLE_OAUTH_CLIENT_ID") {
        let trimmed = env_id.trim().to_string();
        if !trimmed.is_empty() {
            let env_secret = std::env::var("GOOGLE_OAUTH_CLIENT_SECRET")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            return Ok(Some(StoredClientConfig {
                client_id: trimmed,
                client_secret: env_secret,
            }));
        }
    }

    if let Some(compiled_id) = option_env!("GOOGLE_OAUTH_CLIENT_ID") {
        let trimmed = compiled_id.trim().to_string();
        if !trimmed.is_empty() {
            let compiled_secret = option_env!("GOOGLE_OAUTH_CLIENT_SECRET")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            return Ok(Some(StoredClientConfig {
                client_id: trimmed,
                client_secret: compiled_secret,
            }));
        }
    }

    let entry = keyring_entry(KEYRING_CLIENT_USER)?;
    match entry.get_password() {
        Ok(raw) => serde_json::from_str::<StoredClientConfig>(&raw)
            .map(Some)
            .map_err(|e| format!("Corrupted OAuth client config: {e}")),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to read OAuth client config: {e}")),
    }
}

pub fn save_client_config(client_id: &str, client_secret: Option<String>) -> Result<AuthStatusDto, String> {
    let trimmed_id = client_id.trim().to_string();
    if trimmed_id.is_empty() {
        return Err("Google OAuth Client ID cannot be empty".to_string());
    }
    let trimmed_secret = client_secret
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let cfg = StoredClientConfig {
        client_id: trimmed_id,
        client_secret: trimmed_secret,
    };
    let entry = keyring_entry(KEYRING_CLIENT_USER)?;
    let raw = serde_json::to_string(&cfg)
        .map_err(|e| format!("Failed to serialize OAuth client config: {e}"))?;
    entry
        .set_password(&raw)
        .map_err(|e| format!("Failed to save OAuth client config: {e}"))?;

    get_auth_status()
}

fn mask_client_id(client_id: &str) -> String {
    if client_id.len() <= 16 {
        return "Configured".to_string();
    }
    format!("{}...{}", &client_id[..8], &client_id[client_id.len() - 8..])
}

pub fn get_auth_status() -> Result<AuthStatusDto, String> {
    let client = load_client_config()?;
    let tokens = load_tokens()?;

    Ok(AuthStatusDto {
        is_signed_in: tokens.is_some(),
        email: tokens.as_ref().and_then(|t| t.email.clone()),
        name: tokens.as_ref().and_then(|t| t.name.clone()),
        has_client_id: client.is_some(),
        client_id_preview: client.as_ref().map(|c| mask_client_id(&c.client_id)),
    })
}

fn generate_code_verifier() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

fn generate_code_challenge(verifier: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(verifier.as_bytes());
    URL_SAFE_NO_PAD.encode(hasher.finalize())
}

pub async fn sign_in_with_google() -> Result<AuthStatusDto, String> {
    let client_cfg = load_client_config()?.ok_or_else(|| {
        "Google OAuth Client ID is not configured. Please add your Desktop Client ID first."
            .to_string()
    })?;

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Failed to bind local OAuth callback port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read callback port: {e}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");

    let verifier = generate_code_verifier();
    let challenge = generate_code_challenge(&verifier);
    let state = Uuid::new_v4().simple().to_string();

    let mut auth_url = Url::parse(GOOGLE_AUTH_ENDPOINT)
        .map_err(|e| format!("Invalid Google auth endpoint: {e}"))?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", &client_cfg.client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", OAUTH_SCOPES)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent");

    open::that(auth_url.as_str())
        .map_err(|e| format!("Failed to open browser for Google Sign-In: {e}"))?;

    let code = wait_for_oauth_callback(listener, &state).await?;

    let http = reqwest::Client::new();
    let mut form: Vec<(&str, &str)> = vec![
        ("client_id", &client_cfg.client_id),
        ("code", &code),
        ("code_verifier", &verifier),
        ("redirect_uri", &redirect_uri),
        ("grant_type", "authorization_code"),
    ];
    if let Some(ref secret) = client_cfg.client_secret {
        form.push(("client_secret", secret));
    }

    let resp = http
        .post(GOOGLE_TOKEN_ENDPOINT)
        .form(&form)
        .send()
        .await
        .map_err(|e| format!("Failed to exchange authorization code: {e}"))?;

    if !resp.status().is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        return Err(format!("Google token exchange failed: {err_body}"));
    }

    let token_res: TokenResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse token response: {e}"))?;

    let expires_in = token_res.expires_in.unwrap_or(3600).max(60);
    let expires_at = (Utc::now() + Duration::seconds(expires_in)).to_rfc3339();

    let user_info = fetch_user_info(&http, &token_res.access_token).await.ok();

    let stored = StoredTokens {
        access_token: token_res.access_token,
        refresh_token: token_res.refresh_token,
        expires_at,
        email: user_info.as_ref().and_then(|u| u.email.clone()),
        name: user_info.as_ref().and_then(|u| u.name.clone()),
    };
    save_tokens(&stored)?;

    get_auth_status()
}

async fn wait_for_oauth_callback(
    listener: TcpListener,
    expected_state: &str,
) -> Result<String, String> {
    let accept_fut = async {
        let (mut socket, _) = listener
            .accept()
            .await
            .map_err(|e| format!("OAuth callback accept failed: {e}"))?;

        let mut buf = [0_u8; 4096];
        let n = socket
            .read(&mut buf)
            .await
            .map_err(|e| format!("Failed to read OAuth callback request: {e}"))?;
        let req = String::from_utf8_lossy(&buf[..n]);
        let path = req
            .lines()
            .next()
            .and_then(|line| line.split_whitespace().nth(1))
            .ok_or_else(|| "Invalid HTTP callback request".to_string())?;

        let parsed = Url::parse(&format!("http://127.0.0.1{path}"))
            .map_err(|e| format!("Failed to parse callback URL: {e}"))?;

        let mut code: Option<String> = None;
        let mut state: Option<String> = None;
        let mut error: Option<String> = None;

        for (k, v) in parsed.query_pairs() {
            match k.as_ref() {
                "code" => code = Some(v.into_owned()),
                "state" => state = Some(v.into_owned()),
                "error" => error = Some(v.into_owned()),
                _ => {}
            }
        }

        let (status_line, html) = if let Some(ref err) = error {
            (
                "HTTP/1.1 400 Bad Request",
                format!(
                    "<html><body style='font-family:sans-serif;background:#0d1017;color:#e6eaf2;padding:40px;text-align:center'><h2>Sign-In Cancelled</h2><p>{err}</p></body></html>"
                ),
            )
        } else if state.as_deref() != Some(expected_state) {
            (
                "HTTP/1.1 400 Bad Request",
                "<html><body style='font-family:sans-serif;background:#0d1017;color:#e6eaf2;padding:40px;text-align:center'><h2>Invalid OAuth State</h2></body></html>".to_string(),
            )
        } else {
            (
                "HTTP/1.1 200 OK",
                "<html><body style='font-family:sans-serif;background:#0d1017;color:#e6eaf2;padding:40px;text-align:center'><h2>Signed in to Task Manager</h2><p>You can close this tab and return to the app.</p></body></html>".to_string(),
            )
        };

        let response = format!(
            "{status_line}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
            html.len()
        );
        let _ = socket.write_all(response.as_bytes()).await;
        let _ = socket.shutdown().await;

        if let Some(err) = error {
            return Err(format!("Google Sign-In failed: {err}"));
        }
        if state.as_deref() != Some(expected_state) {
            return Err("OAuth state mismatch".to_string());
        }
        code.ok_or_else(|| "Missing authorization code in callback".to_string())
    };

    tokio::time::timeout(std::time::Duration::from_secs(120), accept_fut)
        .await
        .map_err(|_| "Google Sign-In timed out after 2 minutes".to_string())?
}

async fn fetch_user_info(
    http: &reqwest::Client,
    access_token: &str,
) -> Result<UserInfoResponse, String> {
    let resp = http
        .get(GOOGLE_USERINFO_ENDPOINT)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch Google user info: {e}"))?;
    if !resp.status().is_success() {
        return Err("Failed to fetch Google user info".to_string());
    }
    resp.json::<UserInfoResponse>()
        .await
        .map_err(|e| format!("Failed to parse user info: {e}"))
}

pub async fn get_valid_access_token() -> Result<String, String> {
    let stored = load_tokens()?
        .ok_or_else(|| "Not signed in to Google. Please sign in first.".to_string())?;

    let is_fresh = DateTime::parse_from_rfc3339(&stored.expires_at)
        .map(|dt| dt.with_timezone(&Utc) > Utc::now() + Duration::seconds(60))
        .unwrap_or(false);

    if is_fresh {
        return Ok(stored.access_token);
    }

    let refresh_token = stored.refresh_token.clone().ok_or_else(|| {
        let _ = clear_tokens();
        "Google session expired. Please sign in again.".to_string()
    })?;

    let client_cfg = load_client_config()?.ok_or_else(|| {
        "Google OAuth Client ID is missing.".to_string()
    })?;

    let http = reqwest::Client::new();
    let mut form: Vec<(&str, &str)> = vec![
        ("client_id", &client_cfg.client_id),
        ("refresh_token", &refresh_token),
        ("grant_type", "refresh_token"),
    ];
    if let Some(ref secret) = client_cfg.client_secret {
        form.push(("client_secret", secret));
    }

    let resp = http
        .post(GOOGLE_TOKEN_ENDPOINT)
        .form(&form)
        .send()
        .await
        .map_err(|e| format!("Failed to refresh Google token (network): {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        if status.as_u16() == 400 || status.as_u16() == 401 {
            if let Ok(parsed) = serde_json::from_str::<OAuthErrorResponse>(&body) {
                if parsed.error.as_deref() == Some("invalid_grant") {
                    let _ = clear_tokens();
                    return Err("Google access was revoked or expired. Please sign in again.".to_string());
                }
            }
        }
        return Err(format!("Failed to refresh Google token: {body}"));
    }

    let token_res: TokenResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse refreshed token: {e}"))?;

    let expires_in = token_res.expires_in.unwrap_or(3600).max(60);
    let updated = StoredTokens {
        access_token: token_res.access_token.clone(),
        refresh_token: token_res.refresh_token.or(Some(refresh_token)),
        expires_at: (Utc::now() + Duration::seconds(expires_in)).to_rfc3339(),
        email: stored.email,
        name: stored.name,
    };
    save_tokens(&updated)?;

    Ok(updated.access_token)
}

pub async fn sign_out() -> Result<AuthStatusDto, String> {
    if let Ok(Some(tokens)) = load_tokens() {
        let http = reqwest::Client::new();
        let revoke_token = tokens.refresh_token.unwrap_or(tokens.access_token);
        let _ = http
            .post(GOOGLE_REVOKE_ENDPOINT)
            .form(&[("token", revoke_token.as_str())])
            .send()
            .await;
    }
    clear_tokens()?;
    get_auth_status()
}
