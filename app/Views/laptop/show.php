<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?><?= esc($r['request_number']) ?><?= $this->endSection() ?>
<?= $this->section('content') ?>
<p><a href="<?= site_url('laptop') ?>" class="back"><?= icon('back', 16) ?>Permintaan saya</a></p>
<div class="page-head">
    <div><span class="badge s-<?= esc($r['status']) ?>"><?= esc(laptop_status_label($r['status'])) ?></span>
        <h1 style="margin-top:6px">Permintaan <?= esc($r['request_number']) ?></h1>
        <p class="muted">Diajukan <?= esc(fmt_date($r['created_at'])) ?></p></div>
    <?php if ($svc->canExportLetter($r)): ?>
        <div class="row">
            <a class="btn ghost" href="<?= site_url('laptop/' . $r['id'] . '/letter') ?>" target="_blank" rel="noopener"><?= icon('file', 18) ?>Lihat Surat</a>
            <a class="btn" href="<?= site_url('laptop/' . $r['id'] . '/letter?dl=1') ?>"><?= icon('download', 18) ?>Unduh Surat Rekomendasi (PDF)</a>
        </div>
    <?php endif ?>
</div>

<?php if ($r['status'] === 'approved'): ?>
    <p class="alert success">Disetujui <?= esc(fmt_date($r['decided_at'])) ?> dengan nomor surat <b><?= esc($r['letter_number']) ?></b>. Unduh surat rekomendasi lalu serahkan ke bagian pengadaan (procurement). Surat memuat QR untuk verifikasi keaslian.</p>
<?php elseif ($r['status'] === 'rejected'): ?>
    <p class="alert error">Permintaan ditolak <?= esc(fmt_date($r['decided_at'])) ?>.</p>
<?php elseif ($r['status'] === 'verified'): ?>
    <p class="alert">Spesifikasi sudah diverifikasi Biro TI dan menunggu keputusan persetujuan.</p>
<?php elseif ($r['status'] === 'submitted'): ?>
    <p class="alert">Permintaan sedang menunggu verifikasi spesifikasi oleh Admin Biro TI.</p>
<?php endif ?>

<?php if ($r['admin_note'] && in_array($r['status'], ['approved', 'rejected'], true)): ?>
    <div class="card" style="margin-bottom:16px"><h2>Catatan Biro TI</h2><p style="white-space:pre-line;margin:0"><?= esc($r['admin_note']) ?></p></div>
<?php endif ?>

<?= view('laptop/_detail', ['r' => $r, 'showSpec' => $r['status'] !== 'submitted']) ?>

<?php if ($svc->canCancel($r)): ?>
<form method="post" action="<?= site_url('laptop/' . $r['id'] . '/cancel') ?>" data-confirm="Permintaan yang dibatalkan tidak dapat diaktifkan kembali." data-confirm-title="Batalkan permintaan?" data-confirm-ok="Ya, batalkan">
    <?= csrf_field() ?><button class="btn ghost">Batalkan permintaan</button>
</form>
<?php endif ?>
<?= $this->endSection() ?>
