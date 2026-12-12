<?php
/** Rincian permintaan + spesifikasi; dipakai halaman pemohon dan Admin. */
use App\Libraries\LaptopRequestService as S;
?>
<div class="card" style="margin-bottom:16px">
    <h2>Data pemohon</h2>
    <dl class="kv">
        <dt>Nama</dt><dd><?= esc($r['requester_name']) ?> <span class="muted small">(<?= esc($r['requester_email']) ?>)</span></dd>
        <dt>NIP / NIDN</dt><dd><?= esc($r['requester_identifier'] ?: '-') ?></dd>
        <dt>Status</dt><dd><?= esc(S::STAFF_TYPES[$r['staff_type']] ?? $r['staff_type']) ?></dd>
        <dt>Unit / Prodi</dt><dd><?= esc($r['department']) ?></dd>
        <dt>Kebutuhan</dt><dd><?= esc(S::USAGE_TYPES[$r['usage_type']] ?? $r['usage_type']) ?></dd>
        <dt>Perangkat saat ini</dt><dd><?= esc($r['current_device'] ?: '-') ?></dd>
        <dt>Dibutuhkan</dt><dd><?= esc($r['needed_by'] ? tanggal_id($r['needed_by']) : '-') ?></dd>
        <dt>Alasan</dt><dd><?= esc($r['reason']) ?></dd>
    </dl>
</div>
<?php if ($r['spec_cpu'] && ($showSpec ?? true)): ?>
<div class="card" style="margin-bottom:16px">
    <h2>Spesifikasi dari Biro TI <?php if ($r['spec_tier'] && isset(S::SPEC_TIERS[$r['spec_tier']])): ?><span class="badge s-verified"><?= esc(S::SPEC_TIERS[$r['spec_tier']]['label']) ?></span><?php endif ?></h2>
    <dl class="kv">
        <dt>Prosesor</dt><dd><?= esc($r['spec_cpu']) ?></dd>
        <dt>RAM</dt><dd><?= esc($r['spec_ram'] ?: '-') ?></dd>
        <dt>Penyimpanan</dt><dd><?= esc($r['spec_storage'] ?: '-') ?></dd>
        <dt>Layar</dt><dd><?= esc($r['spec_display'] ?: '-') ?></dd>
        <dt>Grafis</dt><dd><?= esc($r['spec_gpu'] ?: '-') ?></dd>
        <dt>Sistem operasi</dt><dd><?= esc($r['spec_os'] ?: '-') ?></dd>
        <?php if ($r['spec_other']): ?><dt>Lainnya</dt><dd><?= esc($r['spec_other']) ?></dd><?php endif ?>
        <?php if ($r['spec_budget']): ?><dt>Perkiraan anggaran</dt><dd>Rp <?= number_format((int) $r['spec_budget'], 0, ',', '.') ?></dd><?php endif ?>
    </dl>
</div>
<?php endif ?>
