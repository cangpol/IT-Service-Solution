<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Login Dosen<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="auth">
    <aside class="auth-side">
        <span class="ico-lg"><?= icon('graduation', 28) ?></span>
        <h2>Portal Dosen</h2>
        <p>Laporkan kendala IT Anda: Wi-Fi lambat, website tidak bisa diakses, proyektor, email, dan lainnya.</p>
        <ul>
            <li><?= icon('check', 18) ?>Laporan otomatis berlabel <b>Dosen</b> agar Biro IT dapat mengenalinya</li>
            <li><?= icon('check', 18) ?>Pantau semua tiket Anda tanpa kode lacak</li>
            <li><?= icon('check', 18) ?>Unggah foto kendala untuk penanganan lebih cepat</li>
        </ul>
    </aside>
    <div class="auth-form">
        <h1>Masuk sebagai Dosen</h1>
        <p class="muted">Gunakan akun dosen yang diberikan Biro IT.</p>
        <form method="post" action="<?= site_url('login') ?>">
            <?= csrf_field() ?>
            <input type="hidden" name="from" value="dosen">
            <div class="field"><label for="email">Email</label><input id="email" type="email" name="email" value="<?= esc(old('email')) ?>" required autocomplete="username" autofocus></div>
            <div class="field"><label for="password">Password</label><input id="password" type="password" name="password" required autocomplete="current-password"></div>
            <button class="btn block lg"><?= icon('login', 20) ?>Masuk</button>
        </form>
        <p class="small muted" style="margin:16px 0 0">Belum punya akun dosen? Hubungi Biro IT untuk dibuatkan. Bukan dosen? <a href="<?= site_url('submit') ?>">Laporkan sebagai umum</a>.</p>
    </div>
</div>
<?= $this->endSection() ?>
