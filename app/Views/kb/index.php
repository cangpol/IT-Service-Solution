<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Bantuan<?= $this->endSection() ?>
<?= $this->section('content') ?>
<h1>Pusat Bantuan</h1>
<form method="get" class="row" style="margin-bottom:18px">
    <input type="search" name="q" value="<?= esc($q) ?>" placeholder="Cari panduan…" style="max-width:420px" aria-label="Cari panduan">
    <button class="btn">Cari</button>
</form>
<?php if (! $articles): ?><p class="muted">Tidak ada artikel yang cocok.</p><?php endif ?>
<div class="grid g2">
<?php foreach ($articles as $a): ?>
    <a class="card" style="text-decoration:none" href="<?= site_url('kb/' . $a['id']) ?>">
        <span class="badge p-medium"><?= esc($a['category']) ?></span>
        <h3 style="margin-top:8px"><?= esc($a['title']) ?></h3><p class="muted small"><?= esc($a['excerpt']) ?></p>
    </a>
<?php endforeach ?>
</div>
<?= $this->endSection() ?>
