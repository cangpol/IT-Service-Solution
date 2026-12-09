<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Tiket Diterima<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="narrow card">
    <h1>Tiket Anda sudah kami terima</h1>
    <p><span class="badge s-open">Status: Sedang diproses</span> Laporan Anda otomatis masuk antrean penanganan Biro IT. Tahapan berikutnya: <b>Sedang ditangani</b> → <b>Sudah diperbaiki</b> → <b>Tiket selesai</b>.</p>
    <?php if (! empty($created['upload_error'])): ?><div class="alert error"><?= esc($created['upload_error']) ?> Tiket tetap tersimpan; unggah ulang lewat balasan.</div><?php endif ?>
    <div class="tokenbox">
        <div class="small">Nomor tiket</div><div class="code"><?= esc($created['number']) ?></div>
        <div class="small" style="margin-top:12px">Kode lacak (rahasia)</div><div class="code"><?= esc($created['token']) ?></div>
    </div>
    <div class="alert error">Catat kode lacak ini sekarang. Kode hanya tampil sekali dan diperlukan untuk memantau serta membalas tiket tanpa login.</div>
    <?php if (auth()->loggedIn() && auth()->user()->inGroup('lecturer')): ?>
        <a class="btn" href="<?= site_url('dosen') ?>">Lihat Tiket Saya</a>
    <?php else: ?>
        <a class="btn" href="<?= site_url('track') ?>">Lacak Tiket</a>
    <?php endif ?>
</div>
<?= $this->endSection() ?>
