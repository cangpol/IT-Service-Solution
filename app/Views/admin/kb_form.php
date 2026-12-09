<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Artikel<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $v = static fn (string $k) => esc(old($k, $a[$k] ?? '')); ?>
<div class="narrow card" style="max-width:820px">
    <h1><?= $a ? 'Ubah Artikel' : 'Artikel Baru' ?></h1>
    <form method="post" action="<?= site_url('admin/kb') ?>">
        <?= csrf_field() ?><input type="hidden" name="id" value="<?= (int) ($a['id'] ?? 0) ?>">
        <div class="field"><label for="title">Judul *</label><input id="title" type="text" name="title" value="<?= $v('title') ?>" required maxlength="200"></div>
        <div class="field"><label for="category">Kategori *</label><input id="category" type="text" name="category" value="<?= $v('category') ?>" required maxlength="100"></div>
        <div class="field"><label for="excerpt">Ringkasan *</label><input id="excerpt" type="text" name="excerpt" value="<?= $v('excerpt') ?>" required maxlength="300"></div>
        <div class="field"><label for="body">Isi *</label><textarea id="body" name="body" required style="min-height:260px" maxlength="20000"><?= $v('body') ?></textarea></div>
        <label class="check field"><input type="checkbox" name="is_published" value="1" <?= ! $a || $a['is_published'] ? 'checked' : '' ?>> Terbitkan</label>
        <div class="row"><button class="btn">Simpan</button><a class="btn ghost" href="<?= site_url('admin/kb') ?>">Batal</a></div>
    </form>
</div>
<?= $this->endSection() ?>
