<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Penandatangan Surat<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $f = static fn (string $k) => esc(old($k, $v[$k])); ?>
<div class="narrow card form-card">
    <h1>Penandatangan Surat Rekomendasi</h1>
    <p class="sub">Identitas Kepala Biro IT dan kop surat untuk surat rekomendasi pengadaan laptop. Perubahan hanya berlaku untuk surat yang disetujui setelahnya; surat lama tetap memakai penandatangan saat disetujui.</p>
    <form method="post" action="<?= site_url('admin/letter-settings') ?>" enctype="multipart/form-data">
        <?= csrf_field() ?>
        <h2>Penandatangan</h2>
        <div class="field"><label for="signerName">Nama lengkap &amp; gelar <span class="req">*</span></label><input id="signerName" name="signerName" required maxlength="120" value="<?= $f('signerName') ?>"></div>
        <div class="grid g2">
            <div class="field"><label for="signerNip">NIP</label><input id="signerNip" name="signerNip" maxlength="40" value="<?= $f('signerNip') ?>"></div>
            <div class="field"><label for="signerTitle">Jabatan <span class="req">*</span></label><input id="signerTitle" name="signerTitle" required maxlength="160" value="<?= $f('signerTitle') ?>"></div>
        </div>
        <div class="field"><label for="signature">Gambar tanda tangan (PNG/JPG, maks. 1 MB)</label>
            <?php if ($hasSignature): ?><p><img src="<?= site_url('admin/letter-settings/signature') ?>" alt="Tanda tangan aktif" style="max-height:90px;border:1px solid var(--line);border-radius:8px;padding:6px;background:#fff"></p><?php endif ?>
            <input id="signature" type="file" name="signature" accept="image/png,image/jpeg">
            <div class="hint">Gunakan PNG berlatar transparan agar rapi di atas watermark. <?= $hasSignature ? 'Kosongkan bila tidak ingin mengganti.' : 'Wajib diunggah sebelum permintaan dapat disetujui.' ?></div></div>

        <h2 style="margin-top:18px">Kop &amp; tujuan surat</h2>
        <div class="field"><label for="orgName">Nama institusi <span class="req">*</span></label><input id="orgName" name="orgName" required maxlength="160" value="<?= $f('orgName') ?>"></div>
        <div class="field"><label for="unitName">Unit penerbit <span class="req">*</span></label><input id="unitName" name="unitName" required maxlength="160" value="<?= $f('unitName') ?>"></div>
        <div class="field"><label for="orgAddress">Alamat / kontak (baris kop)</label><input id="orgAddress" name="orgAddress" maxlength="255" value="<?= $f('orgAddress') ?>"></div>
        <div class="grid g2">
            <div class="field"><label for="city">Kota <span class="req">*</span></label><input id="city" name="city" required maxlength="60" value="<?= $f('city') ?>"></div>
            <div class="field"><label for="letterCode">Kode nomor surat <span class="req">*</span></label><input id="letterCode" name="letterCode" required maxlength="30" value="<?= $f('letterCode') ?>"><div class="hint">Format: 001/<b>KODE</b>/XII/2026</div></div>
        </div>
        <div class="field"><label for="recipient">Ditujukan kepada <span class="req">*</span></label><input id="recipient" name="recipient" required maxlength="160" value="<?= $f('recipient') ?>"></div>
        <div class="row"><button class="btn">Simpan</button></div>
    </form>
</div>
<?= $this->endSection() ?>
