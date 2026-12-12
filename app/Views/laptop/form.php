<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Ajukan Permintaan Laptop<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php use App\Libraries\LaptopRequestService as S; ?>
<p><a href="<?= site_url('laptop') ?>" class="back"><?= icon('back', 16) ?>Permintaan saya</a></p>
<div class="narrow card form-card">
    <h1>Ajukan Permintaan Laptop</h1>
    <p class="sub">Diajukan sebagai <b><?= esc(display_name($u)) ?></b> (<?= esc($u->email) ?>). Admin Biro TI akan menilai alasan Anda dan menetapkan spesifikasi yang sesuai.</p>
    <form method="post" action="<?= site_url('laptop') ?>">
        <?= csrf_field() ?>
        <div class="grid g2">
            <div class="field"><label for="staff_type">Status kepegawaian <span class="req">*</span></label>
                <select id="staff_type" name="staff_type" required>
                    <?php foreach (S::STAFF_TYPES as $k => $v): ?><option value="<?= $k ?>" <?= old('staff_type', 'dosen') === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?>
                </select></div>
            <div class="field"><label for="identifier">NIP / NIDN</label>
                <input id="identifier" type="text" name="identifier" maxlength="40" value="<?= esc(old('identifier', $u->identifier ?? '')) ?>"></div>
        </div>
        <div class="field"><label for="department">Unit kerja / Prodi <span class="req">*</span></label>
            <input id="department" type="text" name="department" required maxlength="120" value="<?= esc(old('department', $u->department ?? '')) ?>" placeholder="Contoh: Prodi Informatika / Bagian Keuangan"></div>
        <div class="field"><label for="usage_type">Kebutuhan utama <span class="req">*</span></label>
            <select id="usage_type" name="usage_type" required>
                <option value="">Pilih kebutuhan…</option>
                <?php foreach (S::USAGE_TYPES as $k => $v): ?><option value="<?= $k ?>" <?= old('usage_type') === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?>
            </select></div>
        <div class="field"><label for="reason">Alasan permintaan <span class="req">*</span></label>
            <textarea id="reason" name="reason" required minlength="30" maxlength="3000" rows="6"><?= esc(old('reason')) ?></textarea>
            <div class="hint">Jelaskan pekerjaan yang membutuhkan laptop, aplikasi yang dipakai (mis. SPSS, AutoCAD, Visual Studio), dan kendala perangkat saat ini.</div></div>
        <div class="field"><label for="current_device">Perangkat yang dipakai sekarang</label>
            <input id="current_device" type="text" name="current_device" maxlength="255" value="<?= esc(old('current_device')) ?>" placeholder="Contoh: Laptop pribadi Core i3, RAM 4 GB, tahun 2017 / belum ada"></div>
        <div class="field"><label for="needed_by">Dibutuhkan paling lambat</label>
            <input id="needed_by" type="date" name="needed_by" min="<?= date('Y-m-d') ?>" value="<?= esc(old('needed_by')) ?>"></div>
        <div class="row"><button class="btn"><?= icon('check', 18) ?>Kirim Permintaan</button><a class="btn ghost" href="<?= site_url('laptop') ?>">Batal</a></div>
    </form>
</div>
<?= $this->endSection() ?>
