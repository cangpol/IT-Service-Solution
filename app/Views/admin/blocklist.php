<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Daftar Blokir<?= $this->endSection() ?>
<?= $this->section('content') ?>
<h1>Daftar Blokir Pelapor</h1>
<p class="muted">Email atau IP di daftar ini tidak dapat mengirim tiket baru. Gunakan untuk pelapor palsu atau spam berulang.</p>
<div class="card">
    <form method="post" action="<?= site_url('admin/blocklist') ?>" class="row">
        <?= csrf_field() ?>
        <select name="type" style="width:auto" aria-label="Tipe"><option value="email">Email</option><option value="ip">Alamat IP</option></select>
        <input type="text" name="value" required maxlength="190" placeholder="spam@contoh.com atau 203.0.113.5" style="flex:1;min-width:200px" aria-label="Nilai">
        <input type="text" name="reason" maxlength="255" placeholder="Alasan" style="flex:1;min-width:160px" aria-label="Alasan">
        <button class="btn">Blokir</button>
    </form>
</div>
<div class="card tablewrap" style="padding:0">
<table>
    <thead><tr><th>Tipe</th><th>Nilai</th><th>Alasan</th><th>Oleh</th><th>Waktu</th><th></th></tr></thead>
    <tbody>
    <?php if (! $rows): ?><tr><td colspan="6" class="muted">Daftar kosong.</td></tr><?php endif ?>
    <?php foreach ($rows as $r): ?>
        <tr>
            <td><span class="badge p-medium"><?= esc($r['type']) ?></span></td><td class="mono"><?= esc($r['value']) ?></td>
            <td><?= esc($r['reason']) ?></td><td><?= esc($r['created_by']) ?></td><td class="small"><?= esc(fmt_date($r['created_at'])) ?></td>
            <td><form method="post" action="<?= site_url('admin/blocklist/' . $r['id'] . '/delete') ?>" data-confirm="<?= esc($r['value'], 'attr') ?> akan dapat mengirim laporan lagi." data-confirm-title="Buka blokir?" data-confirm-ok="Ya, buka blokir"><?= csrf_field() ?><button class="btn sm ghost">Buka blokir</button></form></td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $this->endSection() ?>
