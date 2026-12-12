<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Portal Dosen<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $u = auth()->user(); ?>
<div class="row between" style="margin-bottom:14px">
    <div><span class="badge p-high">Dosen/Tendik</span><h1 style="margin:6px 0 0">Halo, <?= esc(display_name($u)) ?></h1>
        <p class="muted" style="margin:0"><?= esc($u->department ?: 'Portal pelaporan kendala IT') ?><?= $u->identifier ? ' · NIP ' . esc($u->identifier) : '' ?></p></div>
    <div class="row">
        <a class="btn ghost" href="<?= site_url('laptop/new') ?>"><?= icon("laptop", 18) ?>Ajukan Laptop</a>
        <a class="btn" href="<?= site_url('dosen/lapor') ?>"><?= icon("plus", 18) ?>Lapor Kendala IT</a>
    </div>
</div>

<div class="grid g3" style="margin-bottom:16px">
    <div class="stat"><b><?= (int) $stats['proses'] ?></b><span>Sedang diproses</span></div>
    <div class="stat"><b><?= (int) $stats['tangani'] ?></b><span>Sedang ditangani</span></div>
    <div class="stat"><b><?= (int) $stats['diperbaiki'] ?></b><span>Sudah diperbaiki (menunggu konfirmasi)</span></div>
    <div class="stat"><b><?= (int) $stats['selesai'] ?></b><span>Tiket selesai</span></div>
</div>

<h2>Laporan Saya</h2>
<div class="card tablewrap">
<table>
    <thead><tr><th>Nomor</th><th>Kendala</th><th>Kategori</th><th>Status</th><th>Dibuat</th></tr></thead>
    <tbody>
    <?php if (! $tickets): ?><tr><td colspan="5" class="muted">Belum ada laporan. Klik "Lapor Kendala IT" untuk membuat laporan pertama.</td></tr><?php endif ?>
    <?php foreach ($tickets as $t): ?>
        <tr>
            <td class="mono"><a href="<?= site_url('tickets/' . $t['ticket_number']) ?>"><?= esc($t['ticket_number']) ?></a></td>
            <td><?= esc($t['title']) ?></td>
            <td><?= esc($categories[$t['category_id']] ?? '-') ?></td>
            <td><span class="badge s-<?= esc($t['status']) ?>"><?= esc(status_label($t['status'])) ?></span></td>
            <td class="small"><?= esc(fmt_date($t['created_at'])) ?></td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<p class="small muted">Klik nomor tiket untuk melihat progres (Sedang diproses → Sedang ditangani → Sudah diperbaiki → Tiket selesai), membalas, dan melihat foto.</p>
<?= $this->endSection() ?>
