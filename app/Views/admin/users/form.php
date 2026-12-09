<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?><?= $u ? 'Ubah Akun' : 'Akun Baru' ?><?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $v = static fn (string $k) => esc(old($k, $u->{$k} ?? '')); $curRole = $u ? ($u->getGroups()[0] ?? 'user') : 'user'; ?>
<div class="narrow card">
    <h1><?= $u ? 'Ubah Akun' : 'Akun Baru' ?></h1>
    <form method="post" action="<?= site_url($u ? 'admin/users/' . $u->id : 'admin/users') ?>">
        <?= csrf_field() ?>
        <div class="field"><label for="full_name">Nama lengkap *</label><input id="full_name" type="text" name="full_name" value="<?= $v('full_name') ?>" required maxlength="120"></div>
        <?php if (! $u): ?>
            <div class="field"><label for="email">Email *</label><input id="email" type="email" name="email" value="<?= esc(old('email')) ?>" required maxlength="190"></div>
        <?php else: ?>
            <p class="muted small">Email: <?= esc($u->email) ?></p>
        <?php endif ?>
        <div class="field"><label for="role">Peran *</label>
            <select id="role" name="role"><?php foreach ($roles as $k => $label): ?><option value="<?= $k ?>" <?= old('role', $curRole) === $k ? 'selected' : '' ?>><?= esc($label) ?></option><?php endforeach ?></select></div>
        <div class="grid g2">
            <div class="field"><label for="identifier">NIM / NIP</label><input id="identifier" type="text" name="identifier" value="<?= $v('identifier') ?>" maxlength="40"></div>
            <div class="field"><label for="phone">Telepon</label><input id="phone" type="text" name="phone" value="<?= $v('phone') ?>" maxlength="30"></div>
        </div>
        <div class="field"><label for="department">Unit / Prodi</label><input id="department" type="text" name="department" value="<?= $v('department') ?>" maxlength="120"></div>
        <?php if ($u): ?><label class="check field"><input type="checkbox" name="active" value="1" <?= ! $u->isBanned() ? 'checked' : '' ?>> Akun aktif</label><?php endif ?>
        <?php if (! $u): ?><p class="small muted">Password sementara dibuat otomatis, tampil sekali, dan wajib diganti saat login pertama.</p><?php endif ?>
        <div class="row"><button class="btn">Simpan</button><a class="btn ghost" href="<?= site_url('admin/users') ?>">Batal</a></div>
    </form>
    <?php if ($u): ?>
    <hr style="border:0;border-top:1px solid var(--b200);margin:20px 0">
    <form method="post" action="<?= site_url('admin/users/' . $u->id . '/reset') ?>" data-confirm="Password lama tidak berlaku lagi dan pengguna wajib menggantinya saat login." data-confirm-title="Reset password?" data-confirm-ok="Ya, reset">
        <?= csrf_field() ?>
        <p class="small muted">Buat password sementara baru untuk pengguna ini (tampil sekali).</p>
        <button class="btn ghost">Reset password</button>
    </form>
    <?php if ((int) $u->id !== (int) auth()->id()): ?>
    <form method="post" action="<?= site_url('admin/users/' . $u->id . '/delete') ?>" style="margin-top:14px" data-confirm="Akun dihapus permanen. Tiket yang pernah dibuat tetap tersimpan." data-confirm-title="Hapus akun?" data-confirm-ok="Ya, hapus">
        <?= csrf_field() ?>
        <button class="btn ghost">Hapus akun</button>
    </form>
    <?php endif ?>
    <?php endif ?>
</div>
<?= $this->endSection() ?>
