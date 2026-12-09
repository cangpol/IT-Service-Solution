<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Audit Log<?= $this->endSection() ?>
<?= $this->section('content') ?>
<h1>Audit Log</h1>
<div class="card tablewrap" style="padding:0">
<table>
    <thead><tr><th>Waktu</th><th>Pelaku</th><th>Aksi</th><th>Target</th><th>IP</th></tr></thead>
    <tbody>
    <?php if (! $logs): ?><tr><td colspan="5" class="muted">Belum ada catatan.</td></tr><?php endif ?>
    <?php foreach ($logs as $l): ?>
        <tr><td class="small"><?= esc(fmt_date($l['created_at'])) ?></td><td><?= esc($l['actor_name']) ?></td><td class="mono small"><?= esc($l['action']) ?></td><td><?= esc($l['target']) ?></td><td class="small"><?= esc($l['ip_address']) ?></td></tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $this->endSection() ?>
