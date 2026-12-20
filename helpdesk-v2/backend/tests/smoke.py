#!/usr/bin/env python3
"""Tes asap aturan akses. JALANKAN HANYA pada database kosong sekali pakai (membuat akun & tiket).

BASE_URL=http://127.0.0.1:8080 ADMIN_PASSWORD=... python3 smoke.py
Server harus dijalankan dengan ADMIN_PASSWORD yang sama.
"""
import base64, hashlib, hmac, json, os, struct, time, urllib.error, urllib.request, uuid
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


tech = make_user("tech@upitra.ac.id", "technician")
biasa = make_user("biasa@upitra.ac.id", "user")
assert expect("user: tiket saya kosong", biasa("GET", "/api/tickets/mine"), 200) == []
expect("user ditolak daftar tiket", biasa("GET", "/api/tickets"), 403)
expect("user ditolak daftar pengguna", biasa("GET", "/api/admin/users"), 403)
expect("user ditolak ajukan laptop", biasa("POST", "/api/laptop", {"usage_type": "x", "department": "x", "reason": "x", "privacy_consent": True}), 403)
manager = make_user("manager@upitra.ac.id", "admin")
lic = {"product": "canva", "reason": "Membuat materi publikasi kegiatan kampus."}
assert expect("lisensi: akun tanpa Microsoft belum berhak", biasa("GET", "/api/license/mine"), 200)["eligible"] is False
expect("lisensi: ditolak tanpa Microsoft", biasa("POST", "/api/license", lic), 403)
expect("lisensi: pengelola tidak mengajukan", tech("POST", "/api/license", lic), 403)
expect("lisensi: teknisi tidak melihat daftar", tech("GET", "/api/admin/license"), 403)
expect("peran tak dikenal ditolak", admin("POST", "/api/admin/users", {"full_name": "Mhs", "email": "m@upitra.ac.id", "role": "mahasiswa"}), 400)
expect("email ganda ditolak", admin("POST", "/api/admin/users", {"full_name": "Dobel", "email": "tech@upitra.ac.id", "role": "technician"}), 400)

cats = expect("home", anon("GET", "/api/home"), 200)["categories"]
net = [c["id"] for c in cats if c["name"] == "Jaringan & Internet"][0]
other = [c["id"] for c in cats if c["name"] == "Perangkat Lunak"][0]
ticket = {"title": "Wifi gedung A mati", "description": "Sejak pagi laptop tidak bisa tersambung ke Wi-Fi.", "category_id": net,
          "privacy_consent": True, "requester_name": "Tamu Uji", "requester_email": "tamu@upitra.ac.id", "reporter_type": "dosen", "location": "Lab 1"}
made = expect("tamu buat tiket internet", anon("POST", "/api/submit", ticket), 200)
number = made["ticket_number"]
who = {"ticket_number": number, "token": made["token"]}
expect("anonim ditolak", anon("GET", f"/api/tickets/{number}"), 401)

# Sumber laporan dan blokir perangkat
dev = {"X-Device-Id": "0f8a1c2e-1111-4222-8333-944445555666", "User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/126"}
rude = dict(ticket, title="Printer rusak dasar goblok", requester_email="kasar@upitra.ac.id")
r = expect("laporan kasar diterima untuk ditinjau", client()("POST", "/api/submit", rude, headers=dev), 200)
seen = expect("pelapor lacak miliknya", anon("POST", "/api/track", {"ticket_number": r["ticket_number"], "token": r["token"]}), 200)
assert seen["source"] is None and "submit_ip" not in seen["ticket"], "sumber laporan bocor ke publik"
detail = expect("admin lihat sumber", admin("GET", f"/api/tickets/{r['ticket_number']}"), 200)
assert detail["source"]["device_name"] == "Windows · Chrome" and detail["source"]["ip"] and detail["source"]["device_id"] == dev["X-Device-Id"], detail["source"]
assert "bahasa tidak pantas" in detail["ticket"]["spam_flags"], detail["ticket"]["spam_flags"]
expect("admin blokir pelapor", admin("POST", f"/api/tickets/{r['ticket_number']}/spam", {"action": "spam", "block": True}), 200)
expect("perangkat diblokir walau IP dan email baru", client()("POST", "/api/submit", dict(ticket, title="Coba lagi", requester_email="lain@upitra.ac.id"), headers=dev), 400)

body, headers = multipart({"ticket_number": number, "token": "SALAH"}, "a.txt", b"halo")
expect("lampiran tamu kode salah", anon("POST", "/api/track/attachments", raw=body, headers=headers), 401)
body, headers = multipart(who, "a.txt", b"halo")
assert expect("lampiran tamu", anon("POST", "/api/track/attachments", raw=body, headers=headers), 200)["uploaded"] == 1
body, headers = multipart({}, "besar.log", b"x" * (3 * 1024 * 1024))
expect("lampiran staf 3 MB", tech("POST", f"/api/tickets/{number}/attachments", raw=body, headers=headers), 200)
expect("judul terlalu panjang -> 400", anon("POST", "/api/submit", dict(ticket, title="x" * 400)), 400)

# Persetujuan perbaikan internet
done = expect("teknisi lapor selesai", tech("PATCH", f"/api/tickets/{number}", {"status": "resolved", "note": "AP direstart"}), 200)
assert done["ticket"]["status"] == "review" and done["ticket"]["resolved_at"] is None, done["ticket"]
public = expect("pelapor lacak", anon("POST", "/api/track", who), 200)
assert "AP direstart" not in json.dumps(public["events"]), "catatan internal bocor"
expect("pelapor tidak bisa tutup saat diperiksa", anon("POST", "/api/track/close", who), 400)
expect("teknisi tidak bisa menyetujui", tech("PATCH", f"/api/tickets/{number}", {"status": "resolved", "note": "x"}), 403)
expect("kembalikan wajib catatan", manager("PATCH", f"/api/tickets/{number}", {"status": "in_progress"}), 400)
back = expect("admin kembalikan", manager("PATCH", f"/api/tickets/{number}", {"status": "in_progress", "note": "masih putus"}), 200)
assert back["ticket"]["status"] == "in_progress", back["ticket"]
expect("lapor lagi", tech("PATCH", f"/api/tickets/{number}", {"status": "resolved", "note": "kabel diganti"}), 200)
ok = expect("admin setujui", manager("PATCH", f"/api/tickets/{number}", {"status": "resolved"}), 200)
assert ok["ticket"]["status"] == "resolved" and ok["ticket"]["resolved_at"], ok["ticket"]
reopened = expect("teknisi buka lagi", tech("PATCH", f"/api/tickets/{number}", {"status": "in_progress"}), 200)
assert reopened["ticket"]["resolved_at"] is None, reopened["ticket"]
plain = expect("tiket non-internet", anon("POST", "/api/submit", dict(ticket, category_id=other, title="Proyektor ruang 3 rusak", reporter_type="umum")), 200)["ticket_number"]
direct = expect("teknisi selesaikan langsung", tech("PATCH", f"/api/tickets/{plain}", {"status": "resolved", "note": "beres"}), 200)
assert direct["ticket"]["status"] == "resolved", direct["ticket"]
expect("balasan staf", tech("POST", f"/api/tickets/{number}/reply", {"body": "kami cek"}), 200)

# Daftar tiket
listing = expect("cari tiket", tech("GET", "/api/tickets?q=proyektor&reporter_type=umum"), 200)
assert listing["total"] == 1 and listing["rows"][0]["ticket"]["ticket_number"] == plain, listing
assert expect("halaman di luar data", tech("GET", "/api/tickets?page=99"), 200)["rows"] == []
assert expect("karakter % dicari apa adanya", tech("GET", "/api/tickets?q=%25"), 200)["total"] == 0
for f in ("sla=breached", "sla=at_risk", "suspicious=true", "mine=true", "status=review"):
    expect(f"filter {f}", tech("GET", f"/api/tickets?{f}"), 200)

# Blog
article = {"title": "Cara pakai VPN", "category": "Jaringan", "excerpt": "Ringkas", "body": "Langkah VPN", "is_published": False}
expect("teknisi tidak bisa kelola artikel", tech("POST", "/api/admin/kb", article), 403)
expect("artikel kosong ditolak", admin("POST", "/api/admin/kb", dict(article, title="  ")), 400)
kb = expect("buat artikel draf", admin("POST", "/api/admin/kb", article), 200)["id"]
expect("draf tidak tampil publik", anon("GET", f"/api/kb/{kb}"), 404)
expect("terbitkan artikel", admin("POST", "/api/admin/kb", dict(article, id=kb, is_published=True)), 200)
assert expect("artikel tampil publik", anon("GET", f"/api/kb/{kb}"), 200)["author"] == "Superadmin"
expect("hapus artikel", admin("DELETE", f"/api/admin/kb/{kb}"), 200)

# Master spesifikasi
spec = {"name": "Uji Spek", "cpu": "i5", "ram": "8 GB", "storage": "512 GB", "display": "14", "os": "Win 11", "is_active": True, "budget": 9000000}
expect("teknisi tidak bisa lihat spesifikasi", tech("GET", "/api/admin/laptop-specs"), 403)
assert len(expect("spesifikasi awal", admin("GET", "/api/admin/laptop-specs"), 200)) == 3
expect("spesifikasi tanpa RAM", admin("POST", "/api/admin/laptop-specs", dict(spec, ram=" ")), 400)
expect("tambah spesifikasi", admin("POST", "/api/admin/laptop-specs", spec), 200)
expect("nama spesifikasi ganda", admin("POST", "/api/admin/laptop-specs", spec), 400)
sid = [x["id"] for x in expect("daftar spesifikasi", admin("GET", "/api/admin/laptop-specs"), 200) if x["name"] == "Uji Spek"][0]
expect("ubah spesifikasi", admin("POST", "/api/admin/laptop-specs", dict(spec, id=sid, ram="16 GB")), 200)
expect("hapus spesifikasi", admin("DELETE", f"/api/admin/laptop-specs/{sid}"), 200)

# Permintaan laptop: hanya akun Dosen dan Tendik
dosen = make_user("dosen@upitra.ac.id", "dosen")
tendik = make_user("tendik@upitra.ac.id", "tendik")
req = {"department": "Informatika", "usage_type": "riset", "reason": "Laptop lama tidak kuat menjalankan SPSS untuk penelitian.", "privacy_consent": True}
expect("tamu tidak bisa mengajukan", anon("POST", "/api/laptop", req), 401)
expect("teknisi tidak bisa mengajukan", tech("POST", "/api/laptop", req), 403)
expect("admin tidak bisa mengajukan", manager("POST", "/api/laptop", req), 403)
expect("alasan pendek ditolak", dosen("POST", "/api/laptop", dict(req, reason="butuh")), 400)
rid = expect("dosen mengajukan", dosen("POST", "/api/laptop", dict(req, full_name="Nama Palsu", staff_type="tendik")), 200)["id"]
mine = expect("dosen lihat miliknya", dosen("GET", "/api/laptop/mine"), 200)
assert [(r["id"], r["requester_name"], r["requester_email"], r["staff_type"]) for r in mine] == [(rid, "dosen", "dosen@upitra.ac.id", "dosen")], mine
assert expect("tendik tidak melihat milik dosen", tendik("GET", "/api/laptop/mine"), 200) == []
expect("kode lacak salah ditolak", anon("POST", "/api/laptop/track", {"request_number": "LPT-X", "token": "SALAH"}), 401)
expect("anonim tidak bisa baca lewat id", anon("GET", f"/api/laptop/{rid}"), 401)
expect("teknisi tidak bisa memutuskan", tech("POST", f"/api/admin/laptop/{rid}/review", {"action": "reject", "admin_note": "x"}), 403)
full = {"action": "save", "spec_tier": "Paket", "spec_cpu": "i5", "spec_ram": "8 GB", "spec_storage": "512 GB", "spec_display": "14", "spec_os": "Win 11", "admin_note": "rahasia dulu"}
expect("simpan spesifikasi", manager("POST", f"/api/admin/laptop/{rid}/review", full), 200)
seen = expect("catatan belum terlihat", dosen("GET", "/api/laptop/mine"), 200)[0]
assert seen["admin_note"] is None and seen["spec_tier"] == "Paket", seen
letter = f"/api/laptop/{rid}/letter"
expect("surat belum tersedia", dosen("GET", letter), 400)
expect("teruskan tanpa SMTP", manager("POST", f"/api/admin/laptop/{rid}/forward", {"to": "pimpinan@upitra.ac.id"}), 400)
expect("teknisi tidak bisa teruskan", tech("POST", f"/api/admin/laptop/{rid}/forward", {"to": "a@b.c"}), 403)
png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
settings = {"org_name": "U", "unit_name": "BTI", "city": "Solo", "recipient": "Pengadaan", "code": "REK", "signer_name": "Kepala", "signer_title": "Kabiro"}
expect("atur penandatangan", admin("POST", "/api/admin/letter-settings", settings), 200)
b = uuid.uuid4().hex
raw = f'--{b}\r\nContent-Disposition: form-data; name="signature"; filename="t.png"\r\n\r\n'.encode() + png + f"\r\n--{b}--\r\n".encode()
expect("unggah tanda tangan", admin("POST", "/api/admin/letter-settings/signature", raw=raw, headers={"Content-Type": f"multipart/form-data; boundary={b}"}), 200)
expect("setujui", manager("POST", f"/api/admin/laptop/{rid}/review", dict(full, action="approve")), 200)
assert expect("pemohon unduh surat", dosen("GET", letter), 200)[:4] == b"%PDF"
assert expect("unduh surat admin", manager("GET", letter), 200)[:4] == b"%PDF"
expect("surat tanpa login ditolak", anon("GET", letter), 401)
expect("akun lain tidak bisa unduh surat", tendik("GET", letter), 404)
expect("tidak bisa dibatalkan setelah disetujui", dosen("POST", f"/api/laptop/{rid}/cancel"), 400)
rid2 = expect("tendik mengajukan", tendik("POST", "/api/laptop", req), 200)["id"]
expect("akun lain tidak bisa membatalkan", dosen("POST", f"/api/laptop/{rid2}/cancel"), 400)
expect("tolak wajib alasan", manager("POST", f"/api/admin/laptop/{rid2}/review", {"action": "reject"}), 400)
expect("tolak", manager("POST", f"/api/admin/laptop/{rid2}/review", {"action": "reject", "admin_note": "anggaran habis"}), 200)
seen = expect("alasan terlihat", tendik("GET", "/api/laptop/mine"), 200)
assert seen[0]["admin_note"] == "anggaran habis" and seen[0]["staff_type"] == "tendik", seen
rid3 = expect("ajukan lagi", dosen("POST", "/api/laptop", req), 200)["id"]
expect("pemohon membatalkan", dosen("POST", f"/api/laptop/{rid3}/cancel"), 200)

# Pengguna
users = expect("daftar pengguna", admin("GET", "/api/admin/users"), 200)
ids = {u["email"]: u["id"] for u in users}
boss = ids["admin@upitra.ac.id"]
expect("teknisi tidak bisa lihat pengguna", tech("GET", "/api/admin/users"), 403)
expect("tidak bisa reset diri sendiri", admin("POST", f"/api/admin/users/{boss}/reset"), 400)
expect("tidak bisa hapus diri sendiri", admin("DELETE", f"/api/admin/users/{boss}"), 400)
expect("admin biasa tidak bisa reset superadmin", manager("POST", f"/api/admin/users/{boss}/reset"), 403)
expect("admin biasa tidak bisa hapus superadmin", manager("DELETE", f"/api/admin/users/{boss}"), 403)
expect("ubah profil teknisi", admin("POST", f"/api/admin/users/{ids['tech@upitra.ac.id']}/profile", {"full_name": "Teknisi Baru", "phone": "0812"}), 200)
temp = expect("reset password teknisi", manager("POST", f"/api/admin/users/{ids['tech@upitra.ac.id']}/reset"), 200)["temp_password"]
expect("sesi lama berakhir", tech("GET", "/api/tickets"), 401)
expect("password sementara diterima", tech("POST", "/api/auth/login", {"email": "tech@upitra.ac.id", "password": temp}), 200)
expect("hapus teknisi", manager("DELETE", f"/api/admin/users/{ids['tech@upitra.ac.id']}"), 200)
expect("sesi teknisi berakhir", tech("GET", "/api/auth/me"), 401)

# Laporan, problem, katalog, aset
kpi = expect("kpi", manager("GET", "/api/reports/kpi?from=2000-01-01&to=2100-01-01"), 200)
assert kpi["total"] == 2 and kpi["reopen_count"] >= 0 and any(r["label"] == "Lab 1" for r in kpi["by_location"]), kpi
assert b"Status SLA" in expect("csv", manager("GET", "/api/reports/export"), 200)
prob = expect("buat problem", manager("POST", "/api/problems", {"title": "AP sering hang"}), 200)["id"]
expect("ubah problem", manager("PATCH", f"/api/problems/{prob}", {"title": "AP sering hang", "status": "known_error", "workaround": "restart"}), 200)
expect("ubah sla", admin("POST", "/api/admin/sla", {"priority": "low", "response_minutes": 100, "resolution_minutes": 200}), 200)
expect("kategori terpakai tidak bisa dihapus", admin("DELETE", f"/api/admin/categories/{net}"), 400)
expect("tambah kategori", admin("POST", "/api/admin/categories", {"name": "Uji Hapus", "needs_approval": True}), 200)
new_cat = [c for c in expect("katalog", admin("GET", "/api/admin/catalog"), 200)["categories"] if c["name"] == "Uji Hapus"][0]
assert new_cat["needs_approval"], new_cat
expect("hapus kategori", admin("DELETE", f"/api/admin/categories/{new_cat['id']}"), 200)
asset = {"asset_tag": "ap-01", "name": "AP Lobi", "rtype": "Access Point", "location": "Lobi", "status": "active"}
expect("tambah aset", admin("POST", "/api/admin/assets", asset), 200)
expect("kode aset ganda ditolak", admin("POST", "/api/admin/assets", asset), 400)

# MFA (TOTP): satu kode sekali pakai; langkah -1, 0, +1 berurutan agar tes tidak perlu menunggu.
def totp(secret, step):
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    d = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    return f"{(struct.unpack('>I', d[d[-1] & 15:][:4])[0] & 0x7FFFFFFF) % 10**6:06d}"


mfa_user = make_user("mfa@upitra.ac.id", "technician")
cred = {"email": "mfa@upitra.ac.id", "password": "PasswordBaru123"}
setup = expect("siapkan MFA", mfa_user("POST", "/api/account/mfa/setup"), 200)
assert setup["url"].startswith("otpauth://") and setup["qr"].startswith("<svg"), setup
assert client()("POST", "/api/auth/login", cred)[1].get("user"), "MFA belum aktif tidak boleh meminta kode"
now = int(time.time()) // 30
expect("aktifkan dengan kode salah", mfa_user("POST", "/api/account/mfa/enable", {"code": "abc"}), 400)
expect("aktifkan MFA", mfa_user("POST", "/api/account/mfa/enable", {"code": totp(setup["secret"], now - 1)}), 200)
step2 = client()
assert expect("password saja minta kode", step2("POST", "/api/auth/login", cred), 200) == {"mfa_required": True}
expect("belum ada sesi", step2("GET", "/api/auth/me"), 401)
expect("kode salah", step2("POST", "/api/auth/login", dict(cred, code="abc")), 401)
expect("kode bekas ditolak", step2("POST", "/api/auth/login", dict(cred, code=totp(setup["secret"], now - 1))), 401)
expect("login dengan kode", step2("POST", "/api/auth/login", dict(cred, code=totp(setup["secret"], now))), 200)
expect("matikan dengan password salah", step2("POST", "/api/account/mfa/disable", {"password": "x", "code": totp(setup["secret"], now + 1)}), 400)
mfa_id = [u["id"] for u in admin("GET", "/api/admin/users")[1] if u["email"] == "mfa@upitra.ac.id"][0]
temp = expect("reset password mematikan MFA", admin("POST", f"/api/admin/users/{mfa_id}/reset"), 200)["temp_password"]
assert expect("login tanpa kode", client()("POST", "/api/auth/login", dict(cred, password=temp)), 200)["user"]

# Change management
tech2 = make_user("tech2@upitra.ac.id", "technician")
change = {"title": "Ganti switch lantai 2", "description": "Switch lama sering mati", "change_type": "normal", "risk": "medium",
          "plan": "Pasang switch baru", "rollback_plan": "Pasang lagi switch lama"}
expect("tanpa rencana rollback", tech2("POST", "/api/changes", dict(change, rollback_plan=" ")), 400)
expect("standard harus risiko rendah", tech2("POST", "/api/changes", dict(change, change_type="standard")), 400)
expect("jenis tidak dikenal", tech2("POST", "/api/changes", dict(change, change_type="x")), 400)
ch = expect("ajukan perubahan", tech2("POST", "/api/changes", change), 200)
act = f"/api/changes/{ch['id']}/action"
expect("belum disetujui tidak bisa dilaksanakan", tech2("POST", act, {"action": "implemented", "note": "x"}), 400)
expect("teknisi tidak bisa menyetujui", tech2("POST", act, {"action": "approve"}), 403)
expect("tolak wajib alasan", manager("POST", act, {"action": "reject"}), 400)
expect("admin menyetujui", manager("POST", act, {"action": "approve"}), 200)
expect("tidak bisa diputus dua kali", manager("POST", act, {"action": "reject", "note": "x"}), 400)
expect("hasil wajib catatan", tech2("POST", act, {"action": "implemented"}), 400)
expect("dilaksanakan", tech2("POST", act, {"action": "implemented", "note": "berhasil"}), 200)
own = expect("admin ajukan", manager("POST", "/api/changes", change), 200)
expect("admin tidak boleh setujui sendiri", manager("POST", f"/api/changes/{own['id']}/action", {"action": "approve"}), 403)
expect("superadmin memutuskan", admin("POST", f"/api/changes/{own['id']}/action", {"action": "approve"}), 200)
std = expect("standard change", tech2("POST", "/api/changes", dict(change, change_type="standard", risk="low")), 200)
rows = {c["id"]: c for c in expect("daftar perubahan", tech2("GET", "/api/changes"), 200)}
assert rows[std["id"]]["status"] == "approved" and rows[ch["id"]]["status"] == "implemented", rows
expect("anonim tidak bisa lihat", anon("GET", "/api/changes"), 401)

# Dosen & Tendik bukan staf: tidak boleh menyentuh area pengelola
for who_, c in (("dosen", dosen), ("tendik", tendik)):
    for method, path, body in (
        ("GET", "/api/tickets", None), ("GET", f"/api/tickets/{number}", None),
        ("GET", "/api/problems", None), ("GET", "/api/changes", None), ("POST", "/api/changes", change),
        ("GET", "/api/reports/kpi", None), ("GET", "/api/reports/export", None),
        ("GET", "/api/admin/users", None), ("GET", "/api/admin/laptop", None), ("GET", f"/api/laptop/{rid}", None),
    ):
        expect(f"{who_} ditolak {method} {path}", c(method, path, body), 403)
own_ticket = expect("dosen buat tiket", dosen("POST", "/api/submit", dict(ticket, category_id=other, title="Printer ruang dosen macet")), 200)["ticket_number"]
expect("pemilik tiket tidak bisa membalas sebagai staf", dosen("POST", f"/api/tickets/{own_ticket}/reply", {"body": "saya staf", "is_internal": True}), 403)
body, headers = multipart({}, "a.txt", b"halo")
expect("pemilik tiket tidak bisa unggah lewat jalur staf", dosen("POST", f"/api/tickets/{own_ticket}/attachments", raw=body, headers=headers), 403)
assert expect("aset tersembunyi dari dosen", dosen("GET", "/api/home"), 200)["assets"] == []
assert expect("aset terlihat staf", admin("GET", "/api/home"), 200)["assets"], "staf harus melihat aset"
listed = {u["email"]: u["role"] for u in admin("GET", "/api/admin/users")[1]}
assert listed["dosen@upitra.ac.id"] == "dosen" and listed["tendik@upitra.ac.id"] == "tendik", listed

# Blog rich text + gambar di MinIO
def upload(c, name, content):
    body_, headers_ = multipart({}, name, content)
    return c("POST", "/api/admin/media", raw=body_, headers=headers_)


expect("tamu tidak bisa unggah gambar", upload(anon, "a.png", png), 401)
expect("dosen tidak bisa unggah gambar", upload(dosen, "a.png", png), 403)
expect("teknisi tidak bisa unggah gambar", upload(tech2, "a.png", png), 403)
expect("berkas bukan gambar ditolak", upload(admin, "a.png", b"<script>alert(1)</script>"), 400)
url = expect("admin unggah gambar", upload(admin, "a.png", png), 200)["url"]
assert url.startswith("/api/media/") and url.endswith(".png"), url
assert expect("gambar tampil publik", anon("GET", url), 200)[:4] == b"\x89PNG"
expect("nama di luar pola ditolak", anon("GET", "/api/media/rahasia.html"), 404)
expect("gambar tidak ada", anon("GET", "/api/media/" + "0" * 32 + ".png"), 404)
dirty = f'<h2>Judul</h2><p>Halo <strong>dunia</strong></p><script>alert(1)</script><img src="{url}" alt="contoh" onerror="alert(1)"><img src="https://jahat.example/x.png"><a href="javascript:alert(1)">x</a>'
rich = dict(article, body=dirty, body_format="html", is_published=True)
expect("artikel html tanpa isi ditolak", admin("POST", "/api/admin/kb", dict(rich, body="<p> </p>")), 400)
kb2 = expect("terbitkan artikel html", admin("POST", "/api/admin/kb", rich), 200)["id"]
got = expect("baca artikel html", anon("GET", f"/api/kb/{kb2}"), 200)
assert got["body_format"] == "html" and "<strong>dunia</strong>" in got["body"] and url in got["body"] and 'alt="contoh"' in got["body"], got["body"]
for bad in ("script", "onerror", "jahat.example", "javascript:"):
    assert bad not in got["body"], (bad, got["body"])
expect("format tidak dikenal ditolak", admin("POST", "/api/admin/kb", dict(rich, body_format="php")), 400)

# Batas laju
spammer = client()
codes = [spammer("POST", "/api/laptop/resend", {"request_number": "X", "email": "a@b.c"})[0] for _ in range(4)]
assert codes == [200, 200, 200, 429], codes
print("ok  batas laju kirim ulang kode")
print("SEMUA LULUS")
