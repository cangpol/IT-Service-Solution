<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Laporan<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $pct = static fn ($v) => $v === null ? '-' : $v . '%'; $max = static fn (array $rows) => max(1, ...array_map(fn ($r) => (int) $r['c'], $rows ?: [['c' => 1]])); ?>
<div class="row between" style="margin-bottom:14px">
    <h1 style="margin:0">Laporan</h1>
    <form method="get" class="row">
        <input type="date" name="from" value="<?= esc($from) ?>" style="width:auto" aria-label="Dari">
        <input type="date" name="to" value="<?= esc($to) ?>" style="width:auto" aria-label="Sampai">
        <button class="btn sm">Terapkan</button>
        <a class="btn sm ghost" href="<?= site_url('reports/export?from=' . urlencode($from) . '&to=' . urlencode($to)) ?>">Ekspor CSV</a>
    </form>
</div>

<div class="grid g3" style="margin-bottom:16px">
    <div class="stat"><b><?= $total ?></b><span>Tiket masuk</span></div>
    <div class="stat"><b><?= $resolved ?></b><span>Tiket selesai</span></div>
    <div class="stat"><b><?= $avgHours === null ? '-' : $avgHours . ' jam' ?></b><span>Rata-rata waktu selesai</span></div>
    <div class="stat"><b><?= $pct($slaResponse) ?></b><span>SLA respons terpenuhi</span></div>
    <div class="stat"><b><?= $pct($slaResolution) ?></b><span>SLA penyelesaian terpenuhi</span></div>
    <div class="stat"><b><?= $csatAvg === null ? '-' : $csatAvg . ' / 5' ?></b><span>CSAT (<?= $csatCount ?> penilaian)</span></div>
</div>

<div class="grid g2">
    <?php foreach ([['Per status', $byStatus, 'status'], ['Per kategori', $byCategory, 'name'], ['Per jenis pelapor', $byType, 'reporter_type'], ['Per prioritas', $byPriority, 'priority'], ['Beban kerja teknisi (aktif)', $workload, 'name']] as [$title, $rows, $key]): ?>
    <div class="card">
        <h2><?= esc($title) ?></h2>
        <?php if (! $rows): ?><p class="muted">Tidak ada data.</p><?php endif ?>
        <?php $m = $max($rows); foreach ($rows as $r):
            $label = $key === 'status' ? status_label($r[$key]) : ($key === 'priority' ? priority_label($r[$key]) : ($key === 'reporter_type' ? ($r[$key] === 'dosen' ? 'Dosen' : 'Umum') : $r[$key])); ?>
            <div class="barrow"><span><?= esc($label) ?></span><progress max="<?= $m ?>" value="<?= (int) $r['c'] ?>"></progress><b><?= (int) $r['c'] ?></b></div>
        <?php endforeach ?>
    </div>
    <?php endforeach ?>
</div>
<?= $this->endSection() ?>
