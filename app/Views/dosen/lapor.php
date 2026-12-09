<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Lapor Kendala IT<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $u = auth()->user(); ?>
<p><a href="<?= site_url("dosen") ?>" class="back"><?= icon("back", 16) ?>Tiket saya</a></p>
<?= view('partials/announcements', ['announcements' => $announcements ?? []]) ?>
<div class="split">
<div class="card">
    <span class="badge p-high">Laporan Dosen</span>
    <h1 style="margin-top:8px">Lapor Kendala IT</h1>
    <p class="alert">Dikirim sebagai <b><?= esc(display_name($u)) ?></b> (<?= esc($u->email) ?>). Laporan otomatis berlabel <b>Dosen</b> dan berstatus <b>Sedang diproses</b>.</p>
    <form method="post" action="<?= site_url('submit') ?>" enctype="multipart/form-data">
        <?= csrf_field() ?>
        <div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="grid g2">
            <div class="field"><label for="category_id">Jenis kendala *</label>
                <select id="category_id" name="category_id" required>
                    <option value="">Pilih jenis kendala…</option>
                    <?php foreach ($categories as $c): ?><option value="<?= $c['id'] ?>" <?= old('category_id') == $c['id'] ? 'selected' : '' ?>><?= esc($c['name']) ?></option><?php endforeach ?>
                </select></div>
            <div class="field"><label for="location">Lokasi / ruang</label><input id="location" type="text" name="location" list="lokasi-kampus" value="<?= esc(old('location')) ?>" maxlength="150" placeholder="Contoh: Gedung A, Ruang 204"><?= view('partials/lokasi_kampus') ?></div>
        </div>
        <div class="grid g2">
            <div class="field"><label for="ticket_type">Jenis laporan</label>
                <select id="ticket_type" name="ticket_type">
                    <?php foreach (\App\Libraries\TicketService::TYPES as $k => $v): ?><option value="<?= $k ?>" <?= old('ticket_type', 'incident') === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?>
                </select></div>
            <div class="field"><label for="urgency">Tingkat urgensi</label>
                <select id="urgency" name="urgency">
                    <?php foreach (\App\Libraries\TicketService::URGENCIES as $k => $v): ?><option value="<?= $k ?>" <?= old('urgency', 'medium') === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?>
                </select></div>
        </div>
        <div class="field"><label for="title">Kendala yang dialami *</label>
            <input id="title" type="text" name="title" list="contoh-kendala" value="<?= esc(old('title')) ?>" required minlength="5" maxlength="200" placeholder="Contoh: Wifi lemot di ruang dosen" data-kb-suggest="<?= site_url('kb/suggest') ?>">
            <?= view('partials/contoh_kendala') ?><div id="kb-suggest" class="small" style="margin-top:6px"></div></div>
        <div class="field"><label for="description">Uraian *</label><textarea id="description" name="description" required minlength="10" maxlength="5000"><?= esc(old('description')) ?></textarea><div class="hint">Jelaskan sejak kapan, seberapa sering, dan apa yang sudah dicoba. Untuk website: sebutkan alamat (URL) dan pesan error yang muncul.</div></div>
        <div class="field"><label>Foto kendala</label>
            <div class="hint" style="margin:0 0 6px">Tangkapan layar/foto membantu teknisi menilai masalah. Boleh lebih dari satu.</div>
            <?= view('partials/uploader', ['uid' => 'dosen', 'withDocs' => true]) ?></div>
        <div class="field">
            <label class="check"><input type="checkbox" name="privacy_consent" value="1" required <?= old('privacy_consent') ? 'checked' : '' ?>> Saya menyetujui data laporan saya diproses oleh Biro IT UPITRA sesuai ketentuan UU Pelindungan Data Pribadi.</label>
        </div>
        <button class="btn">Kirim Laporan</button>
    </form>
</div>
<aside>
    <div class="card flat"><h3>Sudah dicoba panduan ini?</h3>
        <?php foreach ($kb as $a): ?><p><a href="<?= site_url('kb/' . $a['id']) ?>"><?= esc($a['title']) ?></a></p><?php endforeach ?>
    </div>
    <div class="card"><h3>Contoh kendala</h3>
        <ul class="small muted" style="padding-left:18px;margin:0">
            <li>Wifi lemot / sering putus</li><li>Website tertentu tidak bisa diakses</li><li>Proyektor / peralatan kelas bermasalah</li><li>Email atau akun kampus bermasalah</li><li>Aplikasi / SIAKAD error</li>
        </ul></div>
</aside>
</div>
<?= $this->endSection() ?>
