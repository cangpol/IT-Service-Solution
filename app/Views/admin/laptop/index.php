<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Permintaan Laptop<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php use App\Libraries\LaptopRequestService as S; ?>
<div class="page-head"><div><h1>Permintaan Laptop</h1><p class="muted">Verifikasi spesifikasi yang cocok untuk tiap permintaan Dosen/Tendik, lalu setujui atau tolak.</p></div></div>

<div class="grid g3" style="margin-bottom:16px">
    <a class="stat" href="<?= site_url('admin/laptop?status=submitted') ?>"><b><?= (int) ($counts['submitted'] ?? 0) ?></b><span>Menunggu verifikasi</span></a>
    <a class="stat" href="<?= site_url('admin/laptop?status=verified') ?>"><b><?= (int) ($counts['verified'] ?? 0) ?></b><span>Menunggu keputusan</span></a>
    <a class="stat" href="<?= site_url('admin/laptop?status=approved') ?>"><b><?= (int) ($counts['approved'] ?? 0) ?></b><span>Disetujui</span></a>
</div>

<form method="get" class="card filters">
    <input type="search" name="q" value="<?= esc($q) ?>" placeholder="Cari nomor / nama / unit / nomor surat" aria-label="Cari">
    <select name="status" aria-label="Status"><option value="">Semua status</option>
        <option value="open" <?= $status === 'open' ? 'selected' : '' ?>>Belum diputuskan</option>
        <?php foreach (S::STATUSES as $k => $v): ?><option value="<?= $k ?>" <?= $status === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?></select>
    <button class="btn">Terapkan</button>
</form>

<div class="card tablewrap">
<table>
    <thead><tr><th>Nomor</th><th>Pemohon</th><th>Unit</th><th>Kebutuhan</th><th>Status</th><th>Diajukan</th></tr></thead>
    <tbody>
    <?php if (! $rows): ?><tr><td colspan="6" class="muted">Tidak ada permintaan.</td></tr><?php endif ?>
    <?php foreach ($rows as $r): ?>
        <tr>
            <td class="mono"><a href="<?= site_url('admin/laptop/' . $r['id']) ?>"><?= esc($r['request_number']) ?></a></td>
            <td><?= esc($r['requester_name']) ?><br><span class="small muted"><?= esc(S::STAFF_TYPES[$r['staff_type']] ?? $r['staff_type']) ?></span></td>
            <td><?= esc($r['department']) ?></td>
            <td><?= esc(S::USAGE_TYPES[$r['usage_type']] ?? $r['usage_type']) ?></td>
            <td><span class="badge s-<?= esc($r['status']) ?>"><?= esc(laptop_status_label($r['status'])) ?></span></td>
            <td class="small"><?= esc(fmt_date($r['created_at'])) ?></td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $pager->links() ?>
<?= $this->endSection() ?>
