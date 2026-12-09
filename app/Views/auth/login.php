<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Masuk<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="auth">
    <aside class="auth-side">
        <span class="ico-lg"><?= icon('shield', 28) ?></span>
        <h2>Area Staf &amp; Pengguna Terdaftar</h2>
        <p>Kelola tiket, penugasan teknisi, dan laporan layanan IT UPITRA dari satu dasbor.</p>
        <ul>
            <li><?= icon('check', 18) ?>Antrean tiket dan pelacakan SLA</li>
            <li><?= icon('check', 18) ?>Catatan internal &amp; riwayat penanganan</li>
            <li><?= icon('check', 18) ?>Laporan kinerja dan kepuasan layanan</li>
        </ul>
    </aside>
    <div class="auth-form">
        <h1>Masuk</h1>
        <p class="muted">Untuk teknisi, administrator, dan pelapor yang memiliki akun.</p>
        <form method="post" action="<?= url_to('login') ?>">
            <?= csrf_field() ?>
            <div class="field"><label for="email">Email</label><input id="email" type="email" name="email" value="<?= esc(old('email')) ?>" required autocomplete="username" autofocus></div>
            <div class="field"><label for="password">Password</label><input id="password" type="password" name="password" required autocomplete="current-password"></div>
            <button class="btn block lg"><?= icon('login', 20) ?>Masuk</button>
        </form>
        <p class="small muted" style="margin:16px 0 0">Dosen? Gunakan <a href="<?= site_url('dosen/login') ?>">Portal Dosen</a>. Tidak punya akun? <a href="<?= site_url('submit') ?>">Laporkan tanpa login</a>.</p>
    </div>
</div>
<?= $this->endSection() ?>
