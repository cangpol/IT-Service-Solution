<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Beranda<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?= view('partials/announcements', ['announcements' => $announcements ?? []]) ?>
<section class="hero" aria-labelledby="hero-title">
    <div class="hero-grid">
        <div>
            <span class="eyebrow">Layanan IT Kampus UPITRA</span>
            <h1 id="hero-title">Ada kendala IT? Laporkan, kami tindak lanjuti.</h1>
            <p class="lead">Buat tiket pengaduan untuk jaringan, perangkat, akun, atau aplikasi kampus. Pantau progresnya kapan saja dengan nomor tiket dan kode lacak.</p>
            <div class="row">
                <a class="btn light lg" href="<?= site_url('submit') ?>"><?= icon('plus', 20) ?>Lapor Kendala</a>
                <a class="btn outline-light lg" href="<?= site_url('track') ?>"><?= icon('search', 20) ?>Lacak Tiket</a>
            </div>
        </div>
        <div class="hero-ticket" aria-hidden="true">
            <div class="hd"><span class="no">UPITRA-<?= date('Y') ?>-00123</span><span class="badge s-in_progress">Sedang ditangani</span></div>
            <h3>Contoh: Wi-Fi gedung A tidak bisa tersambung</h3>
            <ul class="mini-steps">
                <li class="done"><span class="dot"><?= icon('check', 14) ?></span>Laporan diterima</li>
                <li class="now"><span class="dot"><?= icon('wrench', 14) ?></span>Teknisi menangani</li>
                <li><span class="dot"><?= icon('shield', 14) ?></span>Sudah diperbaiki</li>
                <li><span class="dot"><?= icon('check', 14) ?></span>Tiket selesai</li>
            </ul>
        </div>
    </div>
</section>

<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
    <a class="card action-card" href="<?= site_url('submit') ?>">
        <span class="ico"><?= icon('ticket', 24) ?></span>
        <h3>Buat Tiket</h3><p>Laporkan kendala sebagai mahasiswa, tamu, atau tenaga kependidikan.</p>
        <span class="go">Mulai melapor <?= icon('arrow', 16) ?></span>
    </a>
    <a class="card action-card" href="<?= site_url('track') ?>">
        <span class="ico"><?= icon('search', 24) ?></span>
        <h3>Lacak Tiket</h3><p>Cek status, balas teknisi, dan beri penilaian dengan kode lacak.</p>
        <span class="go">Lacak sekarang <?= icon('arrow', 16) ?></span>
    </a>
    <a class="card action-card" href="<?= site_url('dosen/login') ?>">
        <span class="ico"><?= icon('graduation', 24) ?></span>
        <h3>Portal Dosen</h3><p>Masuk untuk melapor dan memantau semua tiket Anda di satu tempat.</p>
        <span class="go">Masuk portal <?= icon('arrow', 16) ?></span>
    </a>
    <a class="card action-card" href="<?= site_url('kb') ?>">
        <span class="ico"><?= icon('book', 24) ?></span>
        <h3>Pusat Bantuan</h3><p>Panduan mandiri untuk masalah umum: Wi-Fi, akun, email, dan lainnya.</p>
        <span class="go">Lihat panduan <?= icon('arrow', 16) ?></span>
    </a>
</div>

<div class="section-title"><h2>Bagaimana cara kerjanya?</h2></div>
<div class="grid g3 howto" style="padding-top:12px">
    <div class="card"><span class="num" aria-hidden="true">1</span><h3>Laporkan</h3><p class="muted">Isi form singkat, lampirkan tangkapan layar atau foto bila perlu.</p></div>
    <div class="card"><span class="num" aria-hidden="true">2</span><h3>Simpan kode lacak</h3><p class="muted">Anda menerima nomor tiket dan kode lacak rahasia untuk memantau laporan.</p></div>
    <div class="card"><span class="num" aria-hidden="true">3</span><h3>Pantau &amp; balas</h3><p class="muted">Lihat status, balas teknisi, dan beri penilaian setelah kendala selesai.</p></div>
</div>

<?php if ($articles): ?>
<div class="section-title"><h2>Panduan populer</h2><a href="<?= site_url('kb') ?>">Semua panduan</a></div>
<div class="grid g3">
    <?php foreach ($articles as $a): ?>
        <a class="card" href="<?= site_url('kb/' . $a['id']) ?>"><span style="color:var(--b600)"><?= icon('file', 22) ?></span><h3 style="margin-top:8px"><?= esc($a['title']) ?></h3><p class="muted small" style="margin:0"><?= esc($a['excerpt']) ?></p></a>
    <?php endforeach ?>
</div>
<?php endif ?>
<?= $this->endSection() ?>
