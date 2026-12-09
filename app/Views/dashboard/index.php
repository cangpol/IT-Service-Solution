<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Tiket<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="page-head">
    <h1 style="margin:0"><?= $staff ? 'Semua Tiket' : 'Tiket Saya' ?></h1>
    <a class="btn" href="<?= site_url("submit") ?>"><?= icon("plus", 18) ?>Tiket Baru</a>
</div>

<?php if ($staff): ?>
<div class="grid g3" style="margin-bottom:16px">
    <a class="stat" href="<?= site_url('dashboard?type=dosen') ?>" style="text-decoration:none"><span class="ico"><?= icon("graduation", 22) ?></span><b><?= (int) $dosenOpen ?></b><span>Laporan Dosen aktif</span></a>
    <?php foreach (['open', 'in_progress', 'pending', 'resolved'] as $s): ?>
        <div class="stat"><span class="ico"><?= icon(["open"=>"inbox","in_progress"=>"wrench","pending"=>"clock","resolved"=>"shield"][$s], 22) ?></span><b><?= (int) ($counts[$s] ?? 0) ?></b><span><?= esc(status_label($s)) ?></span></div>
    <?php endforeach ?>
</div>
<?php endif ?>

<form method="get" class="card filters">
    <input type="search" name="q" value="<?= esc($filters['q']) ?>" placeholder="Cari nomor / judul / pelapor" style="flex:1;min-width:200px" aria-label="Cari">
    <select name="status" style="width:auto" aria-label="Status"><option value="">Semua status</option>
        <?php foreach (\App\Libraries\TicketService::STATUSES as $k => $v): ?><option value="<?= $k ?>" <?= $filters['status'] === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?></select>
    <?php if ($staff): ?><select name="type" style="width:auto" aria-label="Jenis pelapor"><option value="">Semua pelapor</option><option value="dosen" <?= $filters['type'] === 'dosen' ? 'selected' : '' ?>>Dosen</option><option value="umum" <?= $filters['type'] === 'umum' ? 'selected' : '' ?>>Umum</option></select><?php endif ?>
    <select name="priority" style="width:auto" aria-label="Prioritas"><option value="">Semua prioritas</option>
        <?php foreach (\App\Libraries\TicketService::PRIORITIES as $k => $v): ?><option value="<?= $k ?>" <?= $filters['priority'] === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?></select>
    <?php if ($staff): ?>
        <label class="check"><input type="checkbox" name="mine" value="1" <?= $filters['mine'] ? 'checked' : '' ?>> Tugas saya</label>
        <label class="check"><input type="checkbox" name="susp" value="1" <?= $filters['susp'] ? 'checked' : '' ?>> Mencurigakan (<?= (int) $suspCount ?>)</label>
    <?php endif ?>
    <button class="btn">Terapkan</button>
</form>

<div class="card tablewrap">
<table>
    <thead><tr><th>Nomor</th><th>Judul</th><?php if ($staff): ?><th>Pelapor</th><th>Jenis</th><?php endif ?><th>Kategori</th><th>Prioritas</th><th>Status</th><?php if ($staff): ?><th>SLA</th><?php endif ?><th>Dibuat</th></tr></thead>
    <tbody>
    <?php if (! $tickets): ?><tr><td colspan="9" class="empty">Tidak ada tiket yang cocok.</td></tr><?php endif ?>
    <?php foreach ($tickets as $t): ?>
        <tr>
            <td class="mono"><a href="<?= site_url('tickets/' . $t['ticket_number']) ?>"><?= esc($t['ticket_number']) ?></a></td>
            <td><?= esc($t['title']) ?><?php if ($staff && $t['spam_score'] >= \App\Libraries\SpamGuard::THRESHOLD && ! $t['spam_reviewed'] && $t['status'] !== 'spam'): ?> <span class="badge l-breached">Mencurigakan</span><?php endif ?></td>
            <?php if ($staff): ?><td><?= esc($t['requester_name']) ?></td><td><span class="badge <?= $t['reporter_type'] === 'dosen' ? 'p-high' : 'p-low' ?>"><?= $t['reporter_type'] === 'dosen' ? 'Dosen' : 'Umum' ?></span></td><?php endif ?>
            <td><?= esc($categories[$t['category_id']] ?? '-') ?></td>
            <td><span class="badge p-<?= esc($t['priority']) ?>"><?= esc(priority_label($t['priority'])) ?></span></td>
            <td><span class="badge s-<?= esc($t['status']) ?>"><?= esc(status_label($t['status'])) ?></span></td>
            <?php if ($staff): ?><td><span class="badge l-<?= esc($t['sla']) ?>"><?= esc(sla_label($t['sla'])) ?></span></td><?php endif ?>
            <td class="small"><?= esc(fmt_date($t['created_at'])) ?></td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $pager->links() ?>
<?= $this->endSection() ?>
