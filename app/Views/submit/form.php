<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Buat Tiket<?= $this->endSection() ?>
<?= $this->section('content') ?>
<?php $u = auth()->loggedIn() ? auth()->user() : null; ?>
<?= view('partials/announcements', ['announcements' => $announcements ?? []]) ?>
<div class="split">
<div class="card">
    <h1>Buat Tiket Pengaduan</h1>
    <form method="post" action="<?= site_url('submit') ?>" enctype="multipart/form-data">
        <?= csrf_field() ?>
        <div class="hp" aria-hidden="true"><label>Website <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        <?php if ($u): ?>
            <p class="alert">Dikirim sebagai <b><?= esc(display_name($u)) ?></b> (<?= esc($u->email) ?>).</p>
        <?php else: ?>
            <div class="grid g2">
                <div class="field"><label for="requester_name">Nama lengkap *</label><input id="requester_name" type="text" name="requester_name" value="<?= esc(old('requester_name')) ?>" required maxlength="120"></div>
                <div class="field"><label for="requester_email">Email *</label><input id="requester_email" type="email" name="requester_email" value="<?= esc(old('requester_email')) ?>" required maxlength="190"><div class="hint">Kode lacak dikirim ke email ini.</div></div>
            </div>
        <?php endif ?>
        <div class="grid g2">
            <div class="field"><label for="requester_identifier">NIM / NIP</label><input id="requester_identifier" type="text" name="requester_identifier" value="<?= esc(old('requester_identifier')) ?>" maxlength="40"></div>
            <div class="field"><label for="requester_phone">No. telepon / WhatsApp</label><input id="requester_phone" type="tel" name="requester_phone" value="<?= esc(old('requester_phone')) ?>" maxlength="30"></div>
        </div>
        <div class="grid g2">
            <div class="field"><label for="category_id">Kategori *</label>
                <select id="category_id" name="category_id" required>
                    <option value="">Pilih kategori…</option>
                    <?php foreach ($categories as $c): ?><option value="<?= $c['id'] ?>" <?= old('category_id') == $c['id'] ? 'selected' : '' ?>><?= esc($c['name']) ?></option><?php endforeach ?>
                </select></div>
            <div class="field"><label for="location">Lokasi</label><input id="location" type="text" name="location" list="lokasi-kampus" value="<?= esc(old('location')) ?>" maxlength="150" placeholder="Gedung / ruang"><?= view('partials/lokasi_kampus') ?></div>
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
        <div class="field"><label for="title">Judul masalah *</label><input id="title" type="text" name="title" list="contoh-kendala" value="<?= esc(old('title')) ?>" required minlength="5" maxlength="200" placeholder="Contoh: Wifi lemot di gedung A" data-kb-suggest="<?= site_url('kb/suggest') ?>"><?= view('partials/contoh_kendala') ?><div id="kb-suggest" class="small" style="margin-top:6px"></div></div>
        <div class="field"><label for="description">Uraian masalah *</label><textarea id="description" name="description" required minlength="10" maxlength="5000"><?= esc(old('description')) ?></textarea><div class="hint">Jelaskan apa yang terjadi, sejak kapan, dan langkah yang sudah dicoba.</div></div>
        <div class="field"><label>Foto kendala</label>
            <div class="hint" style="margin:0 0 6px">Foto layar/perangkat membantu teknisi menilai masalah lebih cepat. Anda boleh mengunggah beberapa foto.</div>
            <?= view('partials/uploader', ['uid' => 'rep', 'withDocs' => true]) ?></div>
        <div class="field">
            <label class="check"><input type="checkbox" name="privacy_consent" value="1" required <?= old('privacy_consent') ? 'checked' : '' ?>> Saya menyetujui data pribadi saya (nama, email, NIM/NIP, nomor telepon, dan alamat IP) diproses oleh Biro IT UPITRA untuk penanganan tiket sesuai ketentuan UU Pelindungan Data Pribadi.</label>
        </div>
        <button class="btn">Kirim Tiket</button>
    </form>
</div>
<aside>
    <div class="card flat"><h3>Sudah dicoba panduan ini?</h3>
        <?php foreach ($kb as $a): ?><p><a href="<?= site_url('kb/' . $a['id']) ?>"><?= esc($a['title']) ?></a></p><?php endforeach ?>
    </div>
    <div class="card"><h3>Prioritas</h3><p class="small muted">Prioritas ditetapkan oleh tim IT setelah menilai dampak, sehingga SLA berlaku adil bagi semua pelapor.</p></div>
</aside>
</div>
<?= $this->endSection() ?>
