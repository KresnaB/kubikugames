mod db;
mod seen;
mod fuzzy;
mod games;
mod room;

use axum::{
    extract::{ws::{Message, WebSocket, WebSocketUpgrade}, Path, Query, State},
    http::{header, HeaderMap, StatusCode, Uri},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use room::{Cmd, Registry};
use serde_json::{json, Value};
use std::{collections::HashMap, sync::{atomic::{AtomicU64, Ordering}, Arc}, time::{Duration, Instant}};

#[derive(rust_embed::RustEmbed)]
#[folder = "web/dist/"]
struct Assets;

struct App {
    db: Arc<db::Db>,
    reg: Registry,
    conns: AtomicU64,
    limits: std::sync::Mutex<HashMap<String, (f64, Instant)>>,
}

impl App {
    /// batas buat party per IP (token bucket: 20 sekaligus, +1 tiap 3 dtk). Di balik cloudflared IP asli ada di CF-Connecting-IP.
    fn allow(&self, h: &HeaderMap) -> bool {
        // X-Forwarded-For sengaja tidak dipakai: bisa dipalsukan klien. Tanpa header (akses LAN langsung) = satu kuota bersama.
        let ip = h.get("cf-connecting-ip").and_then(|v| v.to_str().ok()).unwrap_or("?").to_string();
        let mut m = self.limits.lock().unwrap();
        if m.len() > 10_000 { m.clear(); } // ponytail: buang semua kalau terlalu banyak, cukup untuk skala rumahan
        let now = Instant::now();
        let e = m.entry(ip).or_insert((20.0, now));
        e.0 = (e.0 + now.duration_since(e.1).as_secs_f64() / 3.0).min(20.0);
        e.1 = now;
        if e.0 < 1.0 { return false; }
        e.0 -= 1.0;
        true
    }
}
type S = State<Arc<App>>;

#[tokio::main]
async fn main() {
    let addr = std::env::var("ADDR").unwrap_or("127.0.0.1:8080".into());
    let db_path = std::env::var("DB_PATH").unwrap_or("kubiku.db".into());
    #[allow(deprecated)] // ring tanpa kripto pasca-kuantum: cukup untuk satu panggilan siteverify, build-nya ringan
    let _ = rustls::crypto::ring::default_provider().install_default(); // TLS untuk cek Turnstile
    let app = Arc::new(App { db: Arc::new(db::Db::open(&db_path)), reg: Default::default(), conns: AtomicU64::new(1), limits: Default::default() });
    let r = Router::new()
        .route("/api/party", post(create))
        .route("/api/parties", get(parties))
        .route("/api/quick", post(quick))
        .route("/api/plays", get(plays))
        .route("/api/party/{code}", get(exists))
        .route("/api/party/{code}/history", get(history))
        .route("/api/party/{code}/game/{id}", get(game))
        .route("/ws/{code}", get(ws))
        .fallback(assets)
        .with_state(app);
    // nodelay: tanpa ini pesan kecil yang rapat (letak keping, bola, kart) ditahan TCP lalu datang bergerombol
    use axum::serve::ListenerExt;
    let l = tokio::net::TcpListener::bind(&addr).await.expect("port sudah dipakai?").tap_io(|s| { let _ = s.set_nodelay(true); });
    println!("Kubiku Games jalan di http://{addr}");
    axum::serve(l, r).with_graceful_shutdown(async { tokio::signal::ctrl_c().await.ok(); }).await.unwrap();
}

fn fail(code: StatusCode, msg: &str) -> Response { (code, Json(json!({"error": msg}))).into_response() }

/// buat party. Tanpa body = privat (dipakai skrip/tes); popup di beranda mengirim pilihan pengguna.
async fn create(State(a): S, h: HeaderMap, body: Option<Json<Value>>) -> Response {
    let cfg = match db::PartyCfg::parse(&body.map_or(json!({}), |b| b.0)) {
        Ok(c) => c,
        Err(e) => return fail(StatusCode::BAD_REQUEST, e),
    };
    if !a.allow(&h) { return fail(StatusCode::TOO_MANY_REQUESTS, "Terlalu sering membuat party, tunggu sebentar"); }
    if !human(&h).await { return fail(StatusCode::FORBIDDEN, BOT); }
    Json(json!({"code": a.db.create_party(&cfg)})).into_response()
}

const BOT: &str = "Verifikasi anti-bot gagal, coba lagi";

/// Cloudflare Turnstile: token dari widget (header x-turnstile) dicek ke siteverify sebelum party dibuat.
/// Hanya berlaku lewat tunnel (ada CF-Connecting-IP) dan kalau TURNSTILE_SECRET diisi: akses LAN / dev / tes tetap jalan.
async fn human(h: &HeaderMap) -> bool {
    let secret = std::env::var("TURNSTILE_SECRET").unwrap_or_default();
    let Some(ip) = h.get("cf-connecting-ip").and_then(|v| v.to_str().ok()).map(String::from) else { return true };
    if secret.is_empty() { return true; }
    let token = h.get("x-turnstile").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    if token.is_empty() || token.len() > 2048 { return false; }
    // Err hanya bila Cloudflare tak terjangkau; jawaban apa pun selain success:true (termasuk 4xx/5xx) = tolak
    let r = tokio::task::spawn_blocking(move || -> Result<bool, String> {
        let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).http_status_as_error(false).build().into();
        let mut res = agent.post("https://challenges.cloudflare.com/turnstile/v0/siteverify")
            .send_form([("secret", secret.as_str()), ("response", token.as_str()), ("remoteip", ip.as_str())])
            .map_err(|e| e.to_string())?;
        Ok(res.body_mut().read_to_string().ok().and_then(|b| serde_json::from_str::<Value>(&b).ok()).is_some_and(|v| v["success"] == true))
    }).await;
    match r {
        Ok(Ok(ok)) => ok,
        // Cloudflare tak terjangkau: loloskan (batas per IP tetap jalan) daripada semua orang tidak bisa buat party
        e => { eprintln!("PERINGATAN: siteverify Turnstile gagal dihubungi, party dibuat tanpa verifikasi: {e:?}"); true }
    }
}

/// party publik yang hidup dan belum penuh: di lobi dulu, lalu yang paling ramai
async fn parties() -> Json<Value> {
    let mut v: Vec<Value> = room::BOARD.lock().unwrap().values().filter(|p| p["seats"].as_u64() < p["cap"].as_u64()).cloned().collect();
    // kode sebagai penentu terakhir supaya urutan tetap antar-muat (halaman di beranda tidak melompat)
    v.sort_by_key(|p| (p["playing"].as_bool(), std::cmp::Reverse(p["n"].as_u64()), p["code"].as_str().map(String::from)));
    v.truncate(60);
    Json(json!(v))
}

/// main cepat: masuk party publik (tanpa PIN) yang masih di lobi untuk game ini, atau buat party publik baru
async fn quick(State(a): S, h: HeaderMap, Json(b): Json<Value>) -> Response {
    let Some(&(game, _, max, _)) = b["game"].as_str().and_then(|g| games::CATALOG.iter().find(|c| c.0 == g)) else {
        return fail(StatusCode::BAD_REQUEST, "Game tidak dikenal");
    };
    let found = room::BOARD.lock().unwrap().values()
        .filter(|p| p["game"] == game && p["locked"] == false && p["playing"] == false)
        .filter(|p| p["seats"].as_u64().unwrap_or(99) < p["cap"].as_u64().unwrap_or(0).min(max as u64))
        .max_by_key(|p| p["n"].as_u64()).and_then(|p| p["code"].as_str().map(String::from));
    if let Some(code) = found { return Json(json!({"code": code, "created": false})).into_response(); }
    if !a.allow(&h) { return fail(StatusCode::TOO_MANY_REQUESTS, "Terlalu sering membuat party, tunggu sebentar"); }
    if !human(&h).await { return fail(StatusCode::FORBIDDEN, BOT); }
    let cfg = db::PartyCfg { vis: "public".into(), pin: None, cap: max.min(15), game: Some(game.into()) };
    Json(json!({"code": a.db.create_party(&cfg), "created": true})).into_response()
}

async fn plays(State(a): S) -> Json<Value> { Json(a.db.plays()) }

async fn exists(State(a): S, Path(code): Path<String>) -> Json<Value> {
    let c = code.to_uppercase();
    let ok = db::valid_code(&c) && a.db.party_exists(&c);
    Json(json!({"ok": ok, "locked": ok && a.db.party_cfg(&c).vis == "locked"}))
}

async fn history(State(a): S, Path(code): Path<String>) -> Json<Value> {
    Json(a.db.history(&code.to_uppercase()))
}

async fn game(State(a): S, Path((code, id)): Path<(String, i64)>) -> Response {
    match a.db.game(&code.to_uppercase(), id) {
        Some(g) => Json(g).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

fn clean(s: &str, max: usize) -> String {
    s.trim().chars().filter(|c| !c.is_control()).take(max).collect()
}

async fn ws(State(a): S, Path(code): Path<String>, Query(q): Query<HashMap<String, String>>, up: WebSocketUpgrade) -> Response {
    let code = code.to_uppercase();
    let token = q.get("token").cloned().unwrap_or_default();
    let name = clean(q.get("name").map_or("", |s| s), 20);
    let avatar = clean(q.get("avatar").map_or("🙂", |s| s), 4);
    let pin = clean(q.get("pin").map_or("", |s| s), 6);
    if !(16..=64).contains(&token.len()) || !token.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') || name.is_empty() {
        return (StatusCode::BAD_REQUEST, "Data pemain tidak valid").into_response();
    }
    if !db::valid_code(&code) || !a.db.party_exists(&code) {
        return (StatusCode::NOT_FOUND, "Party tidak ditemukan").into_response();
    }
    up.max_message_size(512 * 1024).on_upgrade(move |s| conn(s, a, code, token, name, avatar, pin))
}

async fn conn(sock: WebSocket, a: Arc<App>, code: String, token: String, name: String, avatar: String, pin: String) {
    let (mut sink, mut stream) = sock.split();
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<String>();
    let id = a.conns.fetch_add(1, Ordering::Relaxed);
    let mut room = room::get(&a.reg, &a.db, &code);
    let join = || Cmd::Join { token: token.clone(), name: name.clone(), avatar: avatar.clone(), pin: pin.clone(), conn: id, tx: tx.clone() };
    if room.send(join()).is_err() {
        room = room::get(&a.reg, &a.db, &code); // room baru saja tutup, hidupkan lagi
        if room.send(join()).is_err() { return; }
    }
    drop(tx);
    let writer = tokio::spawn(async move {
        // ping 25 dtk: cloudflared memutus koneksi idle ~100 dtk
        let mut ping = tokio::time::interval(Duration::from_secs(25));
        loop {
            tokio::select! {
                m = rx.recv() => match m {
                    Some(s) => if sink.send(Message::Text(s.into())).await.is_err() { break },
                    None => break,
                },
                _ = ping.tick() => if sink.send(Message::Ping(Default::default())).await.is_err() { break },
            }
        }
        let _ = sink.close().await;
    });
    // token bucket: 75 pesan/dtk, burst 150 (Air Hockey mengirim gerak 60 kali per detik)
    let (mut tokens, mut last) = (150.0f64, Instant::now());
    // tidak ada pesan apa pun (termasuk pong & ping klien tiap 15 dtk) selama 60 dtk = koneksi mati diam-diam (HP tidur,
    // ganti jaringan): tutup supaya pemain tidak tampil online terus dan kursinya mulai dihitung mundur
    while let Ok(Some(Ok(m))) = tokio::time::timeout(Duration::from_secs(60), stream.next()).await {
        if writer.is_finished() { break; }
        let Message::Text(t) = m else { if matches!(m, Message::Close(_)) { break } else { continue } };
        let now = Instant::now();
        tokens = (tokens + now.duration_since(last).as_secs_f64() * 75.0).min(150.0);
        last = now;
        if tokens < 1.0 { continue; }
        tokens -= 1.0;
        if let Ok(v) = serde_json::from_str::<Value>(t.as_str()) {
            if room.send(Cmd::Msg { token: token.clone(), v }).is_err() { break; }
        }
    }
    let _ = room.send(Cmd::Leave { token, conn: id });
    writer.abort();
}

/// index.html untuk rich preview (WhatsApp, Telegram, dll.): og:image wajib URL absolut, jadi asalnya diambil dari
/// permintaan (domain tidak ditulis mati); link undangan /p/KODE diberi judul ajakan
fn og(html: &[u8], path: &str, h: &HeaderMap) -> Vec<u8> {
    let get = |k: &str| h.get(k).and_then(|v| v.to_str().ok()).unwrap_or("");
    let host = get("host");
    let mut s = String::from_utf8_lossy(html).into_owned();
    if !host.is_empty() && host.bytes().all(|b| b.is_ascii_alphanumeric() || b".-:".contains(&b)) {
        let proto = if get("x-forwarded-proto") == "https" { "https" } else { "http" };
        s = s.replace("content=\"/og.jpg\"", &format!("content=\"{proto}://{host}/og.jpg\""));
    }
    // site key Turnstile hanya untuk akses lewat tunnel (domain terdaftar di widget); LAN tanpa verifikasi
    let key = std::env::var("TURNSTILE_SITEKEY").unwrap_or_default();
    if h.contains_key("cf-connecting-ip") && !key.is_empty() && key.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b)) {
        s = s.replace("name=\"turnstile\" content=\"\"", &format!("name=\"turnstile\" content=\"{key}\""));
    }
    if path.starts_with("p/") { s = s.replace("og:title\" content=\"Kubiku Games\"", "og:title\" content=\"Kamu diundang main di Kubiku Games\""); }
    s.into_bytes()
}

async fn assets(uri: Uri, h: HeaderMap) -> Response {
    let path = uri.path().trim_start_matches('/');
    let (file, path, req) = (Assets::get(path).filter(|_| !path.is_empty()), path, path);
    let (file, path) = match file {
        Some(f) => (f, path),
        None => (Assets::get("index.html").expect("web/dist belum di-build"), "index.html"), // SPA: /p/KODE dll
    };
    if path == "index.html" {
        return ([(header::CONTENT_TYPE, "text/html; charset=utf-8".to_string()), (header::CACHE_CONTROL, "no-cache".into())], og(&file.data, req, &h)).into_response();
    }
    let cache = if path.starts_with("assets/") { "public, max-age=31536000, immutable" } else { "no-cache" };
    let mime = mime_guess::from_path(path).first_or_octet_stream();
    ([(header::CONTENT_TYPE, mime.as_ref().to_string()), (header::CACHE_CONTROL, cache.into())], file.data).into_response()
}

#[cfg(test)]
mod t {
    use super::*;

    #[test]
    fn og_url_absolut() {
        let html = br#"<meta property="og:title" content="Kubiku Games" /><meta property="og:image" content="/og.jpg" />"#;
        let hm = |kv: &[(&'static str, &str)]| kv.iter().map(|(k, v)| (header::HeaderName::from_static(k), v.parse().unwrap())).collect::<HeaderMap>();
        let run = |path: &str, h: &HeaderMap| String::from_utf8(og(html, path, h)).unwrap();
        // di balik cloudflared: https + domain yang diakses; judul biasa di beranda
        let s = run("", &hm(&[("host", "games.contoh.id"), ("x-forwarded-proto", "https")]));
        assert!(s.contains(r#"content="https://games.contoh.id/og.jpg""#) && s.contains(r#"content="Kubiku Games""#));
        // link undangan: judul ajakan; akses LAN langsung = http
        let s = run("p/ABC234", &hm(&[("host", "192.168.18.11:3010")]));
        assert!(s.contains(r#"content="http://192.168.18.11:3010/og.jpg""#) && s.contains("Kamu diundang main di Kubiku Games"));
        // Host aneh tidak boleh masuk ke HTML
        let s = run("", &hm(&[("host", "x\"><script>")]));
        assert!(s.contains(r#"content="/og.jpg""#) && !s.contains("script"));
        // site key Turnstile hanya disisipkan untuk akses lewat tunnel
        std::env::set_var("TURNSTILE_SITEKEY", "0x4AAA_b-1");
        let html = br#"<meta name="turnstile" content="" />"#;
        let lan = String::from_utf8(og(html, "", &hm(&[("host", "192.168.18.11:3010")]))).unwrap();
        let cf = String::from_utf8(og(html, "", &hm(&[("cf-connecting-ip", "1.2.3.4")]))).unwrap();
        assert!(lan.contains(r#"content="""#) && cf.contains(r#"content="0x4AAA_b-1""#));
    }
}
