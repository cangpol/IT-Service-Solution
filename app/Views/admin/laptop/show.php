<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?><?= esc($r['request_number']) ?><?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php
use App\Libraries\LaptopRequestService as S;

$open = $svc->isOpen($r);
$val  = static fn (string $k) => esc(old($k, (string) ($r[$k] ?? '')));
$tierJson = json_encode(S::SPEC_TIERS, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
?>
<p><a href="<?= site_url('admin/laptop') ?>" class="back"><?= icon('back', 16) ?>Semua permintaan</a></p>
<div class="page-head">
    <div><span class="badge s-<?= esc($r['status']) ?>"><?= esc(laptop_status_label($r['status'])) ?></span>
        <h1 style="margin-top:6px">Permintaan <?= esc($r['request_number']) ?></h1>
        <p class="muted">Diajukan <?= esc(fmt_date($r['created_at'])) ?><?= $r['reviewed_by_name'] ? ' · Ditinjau oleh ' . esc($r['reviewed_by_name']) : '' ?></p></div>
    <?php if ($svc->canExportLetter($r)): ?>
        <a class="btn" href="<?= site_url('laptop/' . $r['id'] . '/letter') ?>" target="_blank" rel="noopener"><?= icon('file', 18) ?>Surat <?= esc($r['letter_number']) ?></a>
    <?php endif ?>
</div>

<div class="split">
<div>
    <?= view('laptop/_detail', ['r' => $r, 'showSpec' => ! $open]) ?>
    <?php if (! $open && $r['admin_note']): ?><div class="card"><h2>Catatan</h2><p style="white-space:pre-line;margin:0"><?= esc($r['admin_note']) ?></p></div><?php endif ?>
</div>

<?php if ($open): ?>
<div class="card">
    <h2>Verifikasi spesifikasi</h2>
    <?php if (! $signerReady): ?>
        <p class="alert error">Identitas &amp; tanda tangan Kepala Biro IT belum diatur. Superadmin harus melengkapinya di menu Penandatangan Surat sebelum permintaan dapat disetujui.</p>
    <?php endif ?>
    <form method="post" action="<?= site_url('admin/laptop/' . $r['id'] . '/review') ?>">
        <?= csrf_field() ?>
        <div class="field"><label for="spec_tier">Paket acuan</label>
            <select id="spec_tier" name="spec_tier" data-spec-tiers="<?= esc($tierJson, 'attr') ?>">
                <option value="">Pilih paket untuk mengisi otomatis…</option>
                <?php foreach (S::SPEC_TIERS as $k => $t): ?><option value="<?= $k ?>" <?= old('spec_tier', (string) $r['spec_tier']) === $k ? 'selected' : '' ?>><?= esc($t['label']) ?></option><?php endforeach ?>
            </select>
            <div class="hint">Semua kolom tetap bisa diubah agar sesuai kebutuhan pemohon.</div></div>
        <div class="field"><label for="spec_cpu">Prosesor <span class="req">*</span></label><input id="spec_cpu" name="spec_cpu" maxlength="160" value="<?= $val('spec_cpu') ?>"></div>
        <div class="grid g2">
            <div class="field"><label for="spec_ram">RAM <span class="req">*</span></label><input id="spec_ram" name="spec_ram" maxlength="80" value="<?= $val('spec_ram') ?>"></div>
            <div class="field"><label for="spec_storage">Penyimpanan <span class="req">*</span></label><input id="spec_storage" name="spec_storage" maxlength="80" value="<?= $val('spec_storage') ?>"></div>
        </div>
        <div class="grid g2">
            <div class="field"><label for="spec_display">Layar <span class="req">*</span></label><input id="spec_display" name="spec_display" maxlength="120" value="<?= $val('spec_display') ?>"></div>
            <div class="field"><label for="spec_gpu">Grafis</label><input id="spec_gpu" name="spec_gpu" maxlength="120" value="<?= $val('spec_gpu') ?>"></div>
        </div>
        <div class="field"><label for="spec_os">Sistem operasi <span class="req">*</span></label><input id="spec_os" name="spec_os" maxlength="120" value="<?= $val('spec_os') ?>"></div>
        <div class="field"><label for="spec_other">Kelengkapan lain</label><textarea id="spec_other" name="spec_other" rows="3" maxlength="1000"><?= $val('spec_other') ?></textarea></div>
        <div class="field"><label for="spec_budget">Perkiraan anggaran (Rp)</label><input id="spec_budget" name="spec_budget" inputmode="numeric" maxlength="20" value="<?= $val('spec_budget') ?>" placeholder="Opsional, contoh 15000000"></div>
        <div class="field"><label for="admin_note">Catatan untuk pemohon / alasan penolakan</label><textarea id="admin_note" name="admin_note" rows="3" maxlength="1000"><?= $val('admin_note') ?></textarea></div>
        <div class="row" style="flex-wrap:wrap">
            <button class="btn ghost" name="action" value="save">Simpan spesifikasi</button>
            <button class="btn" name="action" value="approve" data-confirm="Surat rekomendasi bernomor akan diterbitkan dengan tanda tangan Kepala Biro IT dan tidak dapat diubah." data-confirm-title="Setujui permintaan?" data-confirm-ok="Ya, setujui"><?= icon('check', 18) ?>Setujui</button>
            <button class="btn ghost" name="action" value="reject" data-confirm="Pemohon akan diberi tahu. Pastikan alasan penolakan sudah ditulis di kolom catatan." data-confirm-title="Tolak permintaan?" data-confirm-ok="Ya, tolak">Tolak</button>
        </div>
    </form>
</div>
<?php endif ?>
</div>
<?= $this->endSection() ?>
