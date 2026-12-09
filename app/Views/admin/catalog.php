<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Katalog &amp; SLA<?= $this->endSection() ?>
<?= $this->section('content') ?>
<h1>Katalog &amp; SLA</h1>
<div class="split">
<div class="card">
    <h2>Kategori</h2>
    <?php foreach ($categories as $c): ?>
        <form method="post" action="<?= site_url('admin/categories') ?>" class="row" style="margin-bottom:8px">
            <?= csrf_field() ?><input type="hidden" name="id" value="<?= $c['id'] ?>">
            <input type="text" name="name" value="<?= esc($c['name']) ?>" required maxlength="100" style="flex:1;min-width:140px" aria-label="Nama">
            <input type="text" name="description" value="<?= esc($c['description']) ?>" maxlength="255" style="flex:2;min-width:160px" aria-label="Deskripsi">
            <label class="check"><input type="checkbox" name="is_active" value="1" <?= $c['is_active'] ? 'checked' : '' ?>> Aktif</label>
            <button class="btn sm">Simpan</button>
        </form>
        <form method="post" action="<?= site_url('admin/categories/' . $c['id'] . '/delete') ?>" style="margin:-4px 0 10px" data-confirm="Kategori yang sudah dipakai tiket tidak dapat dihapus." data-confirm-title="Hapus kategori?" data-confirm-ok="Ya, hapus">
            <?= csrf_field() ?><button class="btn sm ghost">Hapus &quot;<?= esc($c['name']) ?>&quot;</button>
        </form>
    <?php endforeach ?>
    <h3 style="margin-top:16px">Tambah kategori</h3>
    <form method="post" action="<?= site_url('admin/categories') ?>" class="row">
        <?= csrf_field() ?>
        <input type="text" name="name" required maxlength="100" placeholder="Nama" style="flex:1;min-width:140px" aria-label="Nama baru">
        <input type="text" name="description" maxlength="255" placeholder="Deskripsi" style="flex:2;min-width:160px" aria-label="Deskripsi baru">
        <input type="hidden" name="is_active" value="1"><button class="btn sm">Tambah</button>
    </form>
</div>
<div class="card">
    <h2>Kebijakan SLA</h2>
    <p class="small muted">Dalam menit. Berlaku untuk tiket baru dan saat prioritas diubah.</p>
    <form method="post" action="<?= site_url('admin/sla') ?>">
        <?= csrf_field() ?>
        <?php foreach (\App\Libraries\TicketService::PRIORITIES as $p => $label): ?>
            <h3 style="margin-top:10px"><span class="badge p-<?= $p ?>"><?= esc($label) ?></span></h3>
            <div class="grid g2">
                <div class="field"><label for="r_<?= $p ?>" class="small">Respons</label><input id="r_<?= $p ?>" type="number" name="response_<?= $p ?>" min="1" value="<?= (int) ($sla[$p]['response_minutes'] ?? 60) ?>" required></div>
                <div class="field"><label for="s_<?= $p ?>" class="small">Penyelesaian</label><input id="s_<?= $p ?>" type="number" name="resolution_<?= $p ?>" min="1" value="<?= (int) ($sla[$p]['resolution_minutes'] ?? 1440) ?>" required></div>
            </div>
        <?php endforeach ?>
        <button class="btn">Simpan SLA</button>
    </form>
</div>
</div>

<div class="card" style="margin-top:16px">
    <h2>Pengumuman Layanan / Gangguan Massal</h2>
    <p class="small muted">Ditampilkan di beranda dan halaman buat tiket untuk mencegah tiket duplikat saat terjadi gangguan kampus atau pemeliharaan sistem.</p>
    <?php foreach ($announcements ?? [] as $ann): ?>
        <div class="row between" style="padding:8px 0;border-bottom:1px solid var(--border,#e5e7eb)">
            <div>
                <b><?= esc($ann['title']) ?></b> <span class="badge"><?= esc($ann['severity']) ?></span>
                <div class="small muted"><?= esc($ann['message']) ?></div>
            </div>
            <form method="post" action="<?= site_url('admin/announcements/' . $ann['id'] . '/delete') ?>">
                <?= csrf_field() ?><button class="btn sm ghost">Hapus</button>
            </form>
        </div>
    <?php endforeach ?>
    <form method="post" action="<?= site_url('admin/announcements') ?>" style="margin-top:14px">
        <?= csrf_field() ?>
        <div class="grid g2">
            <div class="field"><label for="ann_title" class="small">Judul pengumuman</label><input id="ann_title" type="text" name="title" required maxlength="200" placeholder="Contoh: Pemeliharaan Wi-Fi Gedung A"></div>
            <div class="field"><label for="ann_sev" class="small">Tingkat</label>
                <select id="ann_sev" name="severity">
                    <option value="info">Informasi</option>
                    <option value="warning" selected>Peringatan</option>
                    <option value="critical">Gangguan Kritis</option>
                </select></div>
        </div>
        <div class="field"><label for="ann_msg" class="small">Pesan</label><textarea id="ann_msg" name="message" required maxlength="2000" rows="2"></textarea></div>
        <input type="hidden" name="is_active" value="1">
        <button class="btn sm">Terbitkan Pengumuman</button>
    </form>
</div>
<?= $this->endSection() ?>
