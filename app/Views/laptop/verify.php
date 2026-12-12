<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Verifikasi Surat Rekomendasi<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="narrow">
<?php if ($r): ?>
    <div class="card verify-ok">
        <span class="badge s-approved">Surat asli</span>
        <h1 style="margin-top:8px">Surat rekomendasi terverifikasi</h1>
        <p class="muted">Surat ini benar diterbitkan oleh <?= esc((string) setting('Letter.unitName')) ?>, <?= esc((string) setting('Letter.orgName')) ?>.</p>
        <dl class="kv">
            <dt>Nomor surat</dt><dd class="mono"><?= esc($r['letter_number']) ?></dd>
            <dt>Tanggal</dt><dd><?= esc(tanggal_id($r['decided_at'])) ?></dd>
            <dt>Pemohon</dt><dd><?= esc($r['requester_name']) ?></dd>
            <dt>Unit / Prodi</dt><dd><?= esc($r['department']) ?></dd>
            <dt>Spesifikasi minimum</dt><dd><?= esc(implode(', ', array_filter([$r['spec_cpu'], $r['spec_ram'], $r['spec_storage'], $r['spec_display'], $r['spec_gpu'], $r['spec_os']]))) ?></dd>
            <dt>Ditandatangani</dt><dd><?= esc($r['signer_name']) ?><br><span class="small muted"><?= esc($r['signer_title']) ?></span></dd>
        </dl>
        <p class="small muted" style="margin-top:12px">Pastikan isi surat yang Anda terima sama dengan data di atas. Bila berbeda, surat tersebut tidak sah.</p>
    </div>
<?php else: ?>
    <div class="card verify-bad">
        <span class="badge s-rejected">Tidak ditemukan</span>
        <h1 style="margin-top:8px">Surat tidak dapat diverifikasi</h1>
        <p>Kode <span class="mono"><?= esc($code) ?></span> tidak terdaftar sebagai surat rekomendasi yang disetujui. Hubungi Biro Teknologi Informasi untuk konfirmasi.</p>
    </div>
<?php endif ?>
</div>
<?= $this->endSection() ?>
