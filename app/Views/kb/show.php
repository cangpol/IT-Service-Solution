<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?><?= esc($a['title']) ?><?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="narrow card">
    <a href="<?= site_url('kb') ?>" class="small">← Semua panduan</a>
    <h1 style="margin-top:8px"><?= esc($a['title']) ?></h1>
    <p class="muted small"><?= esc($a['category']) ?> · diperbarui <?= esc(fmt_date($a['updated_at'])) ?></p>
    <div style="white-space:pre-wrap"><?= esc($a['body']) ?></div>
    <hr style="margin:20px 0;border:0;border-top:1px solid var(--border,#e5e7eb)">
    <div class="row between">
        <span class="small muted">Apakah panduan ini membantu? (<?= (int) ($a['helpful_yes'] ?? 0) ?> terbantu)</span>
        <form method="post" action="<?= site_url('kb/' . $a['id'] . '/vote') ?>" class="row">
            <?= csrf_field() ?>
            <button class="btn sm ghost" type="submit" name="helpful" value="yes">Ya, membantu</button>
            <button class="btn sm ghost" type="submit" name="helpful" value="no">Belum</button>
        </form>
    </div>
</div>
<p class="narrow">Belum terselesaikan? <a href="<?= site_url('submit') ?>">Buat tiket</a>.</p>
<?= $this->endSection() ?>
