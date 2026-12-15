#!/usr/bin/env python3
"""Tes asap aturan akses. JALANKAN HANYA pada database kosong sekali pakai (membuat akun & tiket).

BASE_URL=http://127.0.0.1:8080 ADMIN_PASSWORD=... python3 smoke.py
Server harus dijalankan dengan ADMIN_PASSWORD yang sama.
"""
import json, os, urllib.error, urllib.request, uuid
from http.cookiejar import CookieJar

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8080")


def client():
    # Tiap klien memakai IP berbeda (dipercaya dari loopback) agar batas laju tidak saling memengaruhi.
    client.ip += 1
    ip = f"203.0.113.{client.ip}"
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))

    def call(method, path, body=None, raw=None, headers=None):
        h = dict(headers or {}, **{"X-Real-IP": ip})
        data = raw
        if body is not None:
            data, h["Content-Type"] = json.dumps(body).encode(), "application/json"
        try:
            with opener.open(urllib.request.Request(BASE + path, data=data, headers=h, method=method)) as r:
                status, text = r.status, r.read()
        except urllib.error.HTTPError as e:
            status, text = e.code, e.read()
        try:
            return status, json.loads(text)
        except ValueError:
            return status, text

    return call


client.ip = 0


def expect(label, result, status):
    assert result[0] == status, f"{label}: harap {status}, dapat {result}"
    print("ok ", label)
    return result[1]


def multipart(fields, filename, content):
    b = uuid.uuid4().hex
    out = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
    out += f'--{b}\r\nContent-Disposition: form-data; name="files"; filename="{filename}"\r\n\r\n'.encode()
    return out + content + f"\r\n--{b}--\r\n".encode(), {"Content-Type": f"multipart/form-data; boundary={b}"}


admin, anon = client(), client()
expect("login superadmin", admin("POST", "/api/auth/login", {"email": "admin@upitra.ac.id", "password": os.environ["ADMIN_PASSWORD"]}), 200)


def make_user(email, role):
    temp = expect(f"buat {role}", admin("POST", "/api/admin/users", {"full_name": email.split("@")[0], "email": email, "role": role}), 200)["temp_password"]
    c = client()
    expect("login sementara", c("POST", "/api/auth/login", {"email": email, "password": temp}), 200)
    expect("diblokir sebelum ganti password", c("GET", "/api/tickets"), 403)
    expect("password lama salah", c("POST", "/api/account/password", {"current_password": "salah", "new_password": "PasswordBaru123"}), 400)
    expect("ganti password", c("POST", "/api/account/password", {"current_password": temp, "new_password": "PasswordBaru123"}), 200)
    return c


alice = make_user("alice@upitra.ac.id", "user")
bob = make_user("bob@upitra.ac.id", "user")
tech = make_user("tech@upitra.ac.id", "technician")

category = expect("home", anon("GET", "/api/home"), 200)["categories"][0]["id"]
ticket = {"title": "Wifi gedung A mati", "description": "Sejak pagi laptop tidak bisa tersambung ke Wi-Fi.", "category_id": category, "privacy_consent": True}
number = expect("alice buat tiket", alice("POST", "/api/submit", ticket), 200)["ticket_number"]

expect("alice baca tiketnya", alice("GET", f"/api/tickets/{number}"), 200)
expect("bob tidak bisa baca", bob("GET", f"/api/tickets/{number}"), 404)
expect("bob tidak bisa balas", bob("POST", f"/api/tickets/{number}/reply", {"body": "halo"}), 404)
expect("anonim ditolak", anon("GET", f"/api/tickets/{number}"), 401)
expect("mahasiswa tidak bisa ubah", alice("PATCH", f"/api/tickets/{number}", {"priority": "high"}), 403)
expect("mahasiswa tidak bisa lihat pengguna", alice("GET", "/api/admin/users"), 403)
expect("teknisi tidak bisa lihat pengguna", tech("GET", "/api/admin/users"), 403)
expect("insiden tidak bisa 'ditolak' lewat persetujuan", tech("POST", f"/api/tickets/{number}/approve", {"decision": "rejected"}), 400)

body, headers = multipart({}, "besar.log", b"x" * (3 * 1024 * 1024))
expect("lampiran 3 MB", alice("POST", f"/api/tickets/{number}/attachments", raw=body, headers=headers), 200)

expect("teknisi resolve", tech("PATCH", f"/api/tickets/{number}", {"status": "resolved", "note": "AP direstart"}), 200)
reopened = expect("teknisi buka lagi", tech("PATCH", f"/api/tickets/{number}", {"status": "in_progress"}), 200)
assert reopened["ticket"]["resolved_at"] is None, reopened["ticket"]
print("ok  resolved_at kosong setelah dibuka lagi")

guest = dict(ticket, title="Proyektor ruang 3 rusak", requester_name="Tamu Uji", requester_email="tamu@upitra.ac.id")
made = expect("tamu buat tiket", anon("POST", "/api/submit", guest), 200)
body, headers = multipart({"ticket_number": made["ticket_number"], "token": "SALAH"}, "a.txt", b"halo")
expect("lampiran tamu kode salah", anon("POST", "/api/track/attachments", raw=body, headers=headers), 401)
body, headers = multipart({"ticket_number": made["ticket_number"], "token": made["token"]}, "a.txt", b"halo")
assert expect("lampiran tamu", anon("POST", "/api/track/attachments", raw=body, headers=headers), 200)["uploaded"] == 1

expect("judul terlalu panjang -> 400", anon("POST", "/api/submit", dict(guest, title="x" * 400)), 400)
expect("daftar mandiri tanpa SMTP ditolak", anon("POST", "/api/mahasiswa/register", {"full_name": "Mhs Uji", "identifier": "12345", "department": "TI", "email": "mhs@student.upitra.ac.id", "password": "PasswordBaru123"}), 400)
# Artikel bantuan
article = {"title": "Cara pakai VPN", "category": "Jaringan", "excerpt": "Ringkas", "body": "Langkah VPN", "is_published": False}
expect("teknisi tidak bisa kelola artikel", tech("POST", "/api/admin/kb", article), 403)
expect("artikel kosong ditolak", admin("POST", "/api/admin/kb", dict(article, title="  ")), 400)
kb = expect("buat artikel draf", admin("POST", "/api/admin/kb", article), 200)["id"]
expect("draf tidak tampil publik", anon("GET", f"/api/kb/{kb}"), 404)
expect("terbitkan artikel", admin("POST", "/api/admin/kb", dict(article, id=kb, is_published=True)), 200)
expect("artikel tampil publik", anon("GET", f"/api/kb/{kb}"), 200)
expect("hapus artikel", admin("DELETE", f"/api/admin/kb/{kb}"), 200)
expect("ubah artikel terhapus", admin("POST", "/api/admin/kb", dict(article, id=kb)), 404)

# Reset password & hapus pengguna
users = expect("daftar pengguna", admin("GET", "/api/admin/users"), 200)
ids = {u["email"]: u["id"] for u in users}
boss = ids["admin@upitra.ac.id"]
expect("mahasiswa tidak bisa reset", alice("POST", f"/api/admin/users/{ids['bob@upitra.ac.id']}/reset"), 403)
expect("tidak bisa reset diri sendiri", admin("POST", f"/api/admin/users/{boss}/reset"), 400)
expect("tidak bisa hapus diri sendiri", admin("DELETE", f"/api/admin/users/{boss}"), 400)
manager = make_user("manager@upitra.ac.id", "admin")
expect("admin biasa tidak bisa reset superadmin", manager("POST", f"/api/admin/users/{boss}/reset"), 403)
expect("admin biasa tidak bisa hapus superadmin", manager("DELETE", f"/api/admin/users/{boss}"), 403)
temp = expect("reset password alice", manager("POST", f"/api/admin/users/{ids['alice@upitra.ac.id']}/reset"), 200)["temp_password"]
expect("sesi lama alice berakhir", alice("GET", "/api/tickets"), 401)
expect("password lama ditolak", alice("POST", "/api/auth/login", {"email": "alice@upitra.ac.id", "password": "PasswordBaru123"}), 401)
expect("password sementara diterima", alice("POST", "/api/auth/login", {"email": "alice@upitra.ac.id", "password": temp}), 200)
expect("wajib ganti lagi", alice("GET", "/api/tickets"), 403)
expect("hapus alice", manager("DELETE", f"/api/admin/users/{ids['alice@upitra.ac.id']}"), 200)
expect("sesi alice berakhir", alice("GET", "/api/auth/me"), 401)
kept = expect("tiket alice tetap ada", tech("GET", f"/api/tickets/{number}"), 200)["ticket"]
assert kept["requester_user_id"] is None and kept["requester_name"] == "alice", kept
# Daftar tiket: cari, filter, halaman, statistik
listing = expect("cari tiket", tech("GET", "/api/tickets?q=proyektor&reporter_type=umum"), 200)
assert listing["total"] == 1 and listing["rows"][0]["ticket"]["ticket_number"] == made["ticket_number"], listing
assert expect("halaman di luar data", tech("GET", "/api/tickets?page=99"), 200)["rows"] == []
assert expect("karakter % dicari apa adanya", tech("GET", "/api/tickets?q=%25"), 200)["total"] == 0
for f in ("sla=breached", "sla=at_risk", "suspicious=true", "mine=true"):
    expect(f"filter {f}", tech("GET", f"/api/tickets?{f}"), 200)
own = expect("tiket milik sendiri", bob("GET", "/api/tickets?reporter_type=dosen&suspicious=true"), 200)
assert own["total"] == 0 and own["suspicious"] == 0, own

# Balasan pelapor login
mine_no = expect("bob buat tiket", bob("POST", "/api/submit", dict(ticket, title="Printer lab rusak", location="Lab 1")), 200)["ticket_number"]
expect("bob balas", bob("POST", f"/api/tickets/{mine_no}/reply", {"body": "masih rusak"}), 200)

# Laporan
kpi = expect("kpi", tech("GET", "/api/reports/kpi?from=2000-01-01&to=2100-01-01"), 200)
assert kpi["total"] == 3 and kpi["resolved"] == 0 and kpi["reopen_count"] == 0, kpi
assert any(r["label"] == "Lab 1" for r in kpi["by_location"]) and kpi["technicians"], kpi
assert expect("kpi periode kosong", tech("GET", "/api/reports/kpi?from=2000-01-01&to=2000-01-02"), 200)["total"] == 0
assert b"Status SLA" in expect("csv", tech("GET", "/api/reports/export"), 200)
expect("mahasiswa tidak bisa lihat laporan", bob("GET", "/api/reports/kpi"), 403)

# Problem
prob = expect("buat problem", tech("POST", "/api/problems", {"title": "AP sering hang"}), 200)["id"]
expect("ubah problem", tech("PATCH", f"/api/problems/{prob}", {"title": "AP sering hang", "status": "known_error", "workaround": "restart"}), 200)
expect("detail problem", tech("GET", f"/api/problems/{prob}"), 200)

# Katalog, aset, profil
expect("ubah sla", admin("POST", "/api/admin/sla", {"priority": "low", "response_minutes": 100, "resolution_minutes": 200}), 200)
expect("sla tidak valid", admin("POST", "/api/admin/sla", {"priority": "low", "response_minutes": 100, "resolution_minutes": 50}), 400)
expect("kategori terpakai tidak bisa dihapus", admin("DELETE", f"/api/admin/categories/{category}"), 400)
expect("tambah kategori", admin("POST", "/api/admin/categories", {"name": "Uji Hapus"}), 200)
new_cat = [c for c in expect("katalog", admin("GET", "/api/admin/catalog"), 200)["categories"] if c["name"] == "Uji Hapus"][0]["id"]
expect("hapus kategori", admin("DELETE", f"/api/admin/categories/{new_cat}"), 200)
asset = {"asset_tag": "ap-01", "name": "AP Lobi", "rtype": "Access Point", "location": "Lobi", "status": "active"}
expect("tambah aset", admin("POST", "/api/admin/assets", asset), 200)
expect("kode aset ganda ditolak", admin("POST", "/api/admin/assets", asset), 400)
asset_id = expect("daftar aset", admin("GET", "/api/admin/assets"), 200)[0]["id"]
expect("ubah aset", admin("POST", "/api/admin/assets", dict(asset, id=asset_id, status="retired", notes="rusak")), 200)
expect("ubah profil bob", admin("POST", f"/api/admin/users/{ids['bob@upitra.ac.id']}/profile", {"full_name": "Bob Baru", "phone": "0812"}), 200)
expect("admin biasa tidak bisa ubah superadmin", manager("POST", f"/api/admin/users/{boss}/profile", {"full_name": "Coba"}), 403)

# Batas laju
spammer = client()
codes = [spammer("POST", "/api/track/resend", {"ticket_number": "X", "requester_email": "a@b.c"})[0] for _ in range(4)]
assert codes == [200, 200, 200, 429], codes
print("ok  batas laju kirim ulang kode")
print("SEMUA LULUS")
