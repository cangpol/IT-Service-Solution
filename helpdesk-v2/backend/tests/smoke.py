#!/usr/bin/env python3
"""Tes asap aturan akses. JALANKAN HANYA pada database kosong sekali pakai (membuat akun & tiket).

BASE_URL=http://127.0.0.1:8080 ADMIN_PASSWORD=... python3 smoke.py
Server harus dijalankan dengan ADMIN_PASSWORD yang sama.
"""
import json, os, urllib.error, urllib.request, uuid
from http.cookiejar import CookieJar

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:8080")


def client():
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))

    def call(method, path, body=None, raw=None, headers=None):
        h = dict(headers or {})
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
print("SEMUA LULUS")
