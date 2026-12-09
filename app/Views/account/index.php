<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Akun Saya<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="narrow card">
    <h1>Akun Saya</h1>
    <?php if ($forced): ?><div class="alert error">Anda memakai password sementara. Ganti password untuk melanjutkan.</div><?php endif ?>
    <dl class="kv" style="margin-bottom:18px">
        <dt>Nama</dt><dd><?= esc(display_name(auth()->user())) ?></dd>
        <dt>Email</dt><dd><?= esc(auth()->user()->email) ?></dd>
        <dt>Peran</dt><dd><?= esc(implode(', ', auth()->user()->getGroups())) ?></dd>
    </dl>
    <h2>Ganti password</h2>
    <form method="post" action="<?= site_url('account/password') ?>">
        <?= csrf_field() ?>
        <div class="field"><label for="current">Password saat ini</label><input id="current" type="password" name="current" required autocomplete="current-password"></div>
        <div class="field"><label for="password">Password baru</label><input id="password" type="password" name="password" required minlength="10" autocomplete="new-password"><div class="hint">Minimal 10 karakter; tidak boleh umum atau mengandung data pribadi.</div></div>
        <div class="field"><label for="confirm">Ulangi password baru</label><input id="confirm" type="password" name="confirm" required autocomplete="new-password"></div>
        <button class="btn">Simpan</button>
    </form>
</div>
<?= $this->endSection() ?>
