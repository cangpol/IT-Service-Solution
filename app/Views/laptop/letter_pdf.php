<?php
use App\Libraries\LaptopRequestService as S;

$spec = [
    'Prosesor'          => $r['spec_cpu'],
    'Memori (RAM)'      => $r['spec_ram'],
    'Penyimpanan'       => $r['spec_storage'],
    'Layar'             => $r['spec_display'],
    'Grafis'            => $r['spec_gpu'],
    'Sistem operasi'    => $r['spec_os'],
    'Kelengkapan lain'  => $r['spec_other'],
];
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Surat Rekomendasi <?= esc($r['letter_number']) ?></title>
<style>
    @page { margin: 14mm 18mm 20mm 20mm; }
    body { font-family: "DejaVu Sans", sans-serif; font-size: 9pt; color: #0b1b3a; line-height: 1.3; }
    .wm { position: fixed; top: 105mm; left: -10mm; width: 190mm; text-align: center; transform: rotate(-35deg);
          font-size: 64pt; font-weight: bold; color: #1d4ed8; opacity: 0.08; letter-spacing: 6pt; }
    .wm small { display: block; font-size: 14pt; letter-spacing: 2pt; }
    .wm-logo { position: fixed; top: 75mm; left: 45mm; width: 80mm; opacity: 0.05; }
    .foot { position: fixed; bottom: -12mm; left: 0; right: 0; font-size: 7.5pt; color: #4a5f86; border-top: 1px solid #c7d6f2; padding-top: 4px; }
    .kop { width: 100%; border-bottom: 3px double #0a2a66; padding-bottom: 6px; margin-bottom: 14px; }
    .kop td { vertical-align: middle; }
    .kop .org { font-size: 14pt; font-weight: bold; color: #0a2a66; letter-spacing: .5pt; }
    .kop .unit { font-size: 11.5pt; font-weight: bold; color: #1d4ed8; }
    .kop .addr { font-size: 8.5pt; color: #4a5f86; }
    .meta td { padding: 0 6px 0 0; vertical-align: top; }
    h3 { font-size: 9.5pt; margin: 9px 0 4px; color: #0a2a66; }
    table.grid { width: 100%; border-collapse: collapse; }
    table.grid th, table.grid td { border: 1px solid #c7d6f2; padding: 2px 6px; text-align: left; vertical-align: top; }
    table.grid th { width: 34%; background: #eef4ff; font-weight: bold; }
    .reason { border: 1px solid #c7d6f2; padding: 5px 8px; background: #f8fbff; white-space: pre-line; }
    .sign { width: 100%; margin-top: 4px; page-break-inside: avoid; }
    .sign td { vertical-align: top; }
    .sig-img { height: 46px; margin: 2px 0; }
    .sig-name { font-weight: bold; text-decoration: underline; }
    .qr { width: 68px; height: 68px; }
    .badge { display: inline-block; padding: 1px 6px; border: 1px solid #1d4ed8; color: #1d4ed8; font-size: 8pt; font-weight: bold; }
    .small { font-size: 8pt; color: #4a5f86; }
</style>
</head>
<body>
<?php if ($logo): ?><img class="wm-logo" src="<?= $logo ?>" alt=""><?php endif ?>
<div class="wm">DISETUJUI<small><?= esc($r['letter_number']) ?></small></div>

<div class="foot">
    Dokumen ini diterbitkan secara elektronik oleh <?= esc($org['unit']) ?>. Keaslian dapat diperiksa dengan memindai QR atau membuka
    <?= esc($verifyUrl) ?> · Kode verifikasi: <b><?= esc($r['verify_code']) ?></b>
</div>

<table class="kop">
    <tr>
        <td style="width:64px"><?php if ($logo): ?><img src="<?= $logo ?>" alt="" style="width:58px;height:58px"><?php endif ?></td>
        <td>
            <div class="org"><?= esc(strtoupper($org['name'])) ?></div>
            <div class="unit"><?= esc($org['unit']) ?></div>
            <?php if ($org['address'] !== ''): ?><div class="addr"><?= esc($org['address']) ?></div><?php endif ?>
        </td>
    </tr>
</table>

<table class="meta" style="width:100%">
    <tr>
        <td style="width:62%">
            <table class="meta">
                <tr><td>Nomor</td><td>:</td><td><?= esc($r['letter_number']) ?></td></tr>
                <tr><td>Lampiran</td><td>:</td><td>-</td></tr>
                <tr><td>Perihal</td><td>:</td><td><b>Rekomendasi Pengadaan Laptop</b></td></tr>
            </table>
        </td>
        <td style="text-align:right"><?= esc($org['city']) ?>, <?= esc(tanggal_id($r['decided_at'])) ?></td>
    </tr>
</table>

<p style="margin-top:8px">Kepada Yth. <b><?= esc($org["recipient"]) ?></b>, <?= esc($org["name"]) ?>, di tempat</p>

<p>Dengan hormat,</p>
<p style="text-align:justify">Berdasarkan permintaan nomor <b><?= esc($r['request_number']) ?></b> tanggal <?= esc(tanggal_id($r['created_at'])) ?> 
dan hasil verifikasi kebutuhan oleh <?= esc($org['unit']) ?>, bersama ini kami <b>merekomendasikan pengadaan satu unit laptop</b> untuk:</p>

<table class="grid">
    <tr><th>Nama</th><td><?= esc($r['requester_name']) ?></td></tr>
    <tr><th>NIP / NIDN</th><td><?= esc($r['requester_identifier'] ?: '-') ?></td></tr>
    <tr><th>Status kepegawaian</th><td><?= esc(S::STAFF_TYPES[$r['staff_type']] ?? $r['staff_type']) ?></td></tr>
    <tr><th>Unit kerja / Prodi</th><td><?= esc($r['department']) ?></td></tr>
    <tr><th>Kebutuhan penggunaan</th><td><?= esc(S::USAGE_TYPES[$r['usage_type']] ?? $r['usage_type']) ?></td></tr>
</table>

<h3>Alasan permintaan</h3>
<div class="reason"><?= esc($r['reason']) ?></div>

<h3>Spesifikasi minimum yang direkomendasikan <?php if (! empty($r['spec_tier']) && isset(S::SPEC_TIERS[$r['spec_tier']])): ?><span class="badge"><?= esc(S::SPEC_TIERS[$r['spec_tier']]['label']) ?></span><?php endif ?></h3>
<table class="grid">
    <?php foreach ($spec as $label => $val): if (trim((string) $val) === '') { continue; } ?>
        <tr><th><?= esc($label) ?></th><td style="white-space:pre-line"><?= esc($val) ?></td></tr>
    <?php endforeach ?>
    <?php if (! empty($r['spec_budget'])): ?>
        <tr><th>Perkiraan anggaran</th><td>Rp <?= number_format((int) $r['spec_budget'], 0, ',', '.') ?></td></tr>
    <?php endif ?>
</table>
<?php if (trim((string) $r['admin_note']) !== ''): ?>
    <p class="small" style="margin-top:6px"><b>Catatan Biro TI:</b> <?= esc($r['admin_note']) ?></p>
<?php endif ?>

<p style="text-align:justify;margin-top:12px">Spesifikasi di atas merupakan batas minimum; barang yang diadakan boleh setara atau lebih tinggi.
Demikian surat rekomendasi ini kami sampaikan untuk dapat ditindaklanjuti. Atas perhatian dan kerja samanya kami ucapkan terima kasih.</p>

<table class="sign">
    <tr>
        <td style="width:55%">
            <?php if ($qr): ?><img class="qr" src="<?= $qr ?>" alt=""><?php endif ?>
            <div class="small">Pindai untuk verifikasi keaslian<br>Kode: <b><?= esc($r['verify_code']) ?></b></div>
        </td>
        <td>
            <?= esc($org['city']) ?>, <?= esc(tanggal_id($r['decided_at'])) ?><br>
            <?= esc($r['signer_title'] ?: 'Kepala Biro Teknologi Informasi') ?>,<br>
            <?php if ($signature): ?><img class="sig-img" src="<?= $signature ?>" alt=""><br><?php else: ?><div style="height:50px"></div><?php endif ?>
            <span class="sig-name"><?= esc($r['signer_name'] ?: '........................................') ?></span><br>
            <?php if (! empty($r['signer_nip'])): ?>NIP. <?= esc($r['signer_nip']) ?><?php endif ?>
        </td>
    </tr>
</table>
</body>
</html>
