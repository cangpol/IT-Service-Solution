<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Permintaan Laptop<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="page-head">
    <div><span class="badge p-high">Dosen/Tendik</span><h1 style="margin-top:6px">Permintaan Laptop</h1>
        <p class="muted">Ajukan kebutuhan laptop beserta alasannya. Biro TI memverifikasi spesifikasi yang sesuai, lalu menerbitkan surat rekomendasi untuk pengadaan.</p></div>
    <a class="btn" href="<?= site_url('laptop/new') ?>"><?= icon('plus', 18) ?>Ajukan Permintaan</a>
</div>

<div class="grid g3" style="margin-bottom:16px">
    <div class="stat"><b><?= (int) $stats['submitted'] + (int) $stats['verified'] ?></b><span>Sedang diverifikasi</span></div>
    <div class="stat"><b><?= (int) $stats['approved'] ?></b><span>Disetujui (surat siap diunduh)</span></div>
    <div class="stat"><b><?= (int) $stats['rejected'] ?></b><span>Ditolak</span></div>
</div>

<div class="card tablewrap">
<table>
    <thead><tr><th>Nomor</th><th>Kebutuhan</th><th>Status</th><th>Diajukan</th><th></th></tr></thead>
    <tbody>
    <?php if (! $rows): ?><tr><td colspan="5" class="muted">Belum ada permintaan. Klik "Ajukan Permintaan" untuk memulai.</td></tr><?php endif ?>
    <?php foreach ($rows as $r): ?>
        <tr>
            <td class="mono"><a href="<?= site_url('laptop/' . $r['id']) ?>"><?= esc($r['request_number']) ?></a></td>
            <td><?= esc(\App\Libraries\LaptopRequestService::USAGE_TYPES[$r['usage_type']] ?? $r['usage_type']) ?></td>
            <td><span class="badge s-<?= esc($r['status']) ?>"><?= esc(laptop_status_label($r['status'])) ?></span></td>
            <td class="small"><?= esc(fmt_date($r['created_at'])) ?></td>
            <td><?php if ($r['status'] === 'approved'): ?><a class="btn sm ghost" href="<?= site_url('laptop/' . $r['id'] . '/letter') ?>" target="_blank" rel="noopener"><?= icon('download', 16) ?>Surat</a><?php endif ?></td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $this->endSection() ?>
