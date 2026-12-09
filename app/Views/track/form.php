<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Lacak Tiket<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="narrow card">
    <h1>Lacak Tiket</h1>
    <p class="muted">Masukkan nomor tiket dan kode lacak yang Anda terima saat membuat tiket.</p>
    <form method="post" action="<?= site_url('track') ?>">
        <?= csrf_field() ?>
        <div class="field"><label for="ticket_number">Nomor tiket</label><input id="ticket_number" type="text" name="ticket_number" value="<?= esc(old('ticket_number')) ?>" placeholder="UPITRA-2026-00001" required maxlength="24" autocomplete="off"></div>
        <div class="field"><label for="token">Kode lacak</label><input id="token" type="text" name="token" required maxlength="16" autocomplete="off" class="mono"></div>
        <button class="btn">Lihat Tiket</button>
    </form>
    <?php if (auth()->loggedIn()): ?><p class="small muted" style="margin-top:14px">Anda login: tiket Anda ada di <a href="<?= site_url('dashboard') ?>">dashboard</a>.</p><?php endif ?>
</div>
<div class="narrow card" style="margin-top:16px">
    <h2>Lupa kode lacak?</h2>
    <p class="small muted">Masukkan nomor tiket dan email yang digunakan saat melapor untuk menerima kode lacak baru.</p>
    <form method="post" action="<?= site_url('track/resend') ?>">
        <?= csrf_field() ?>
        <div class="grid g2">
            <div class="field"><label for="resend_number">Nomor tiket</label><input id="resend_number" type="text" name="ticket_number" placeholder="UPITRA-<?= date('Y') ?>-00001" required maxlength="24"></div>
            <div class="field"><label for="resend_email">Email pelapor</label><input id="resend_email" type="email" name="requester_email" required maxlength="190"></div>
        </div>
        <button class="btn sm ghost">Kirim Ulang Kode Lacak</button>
    </form>
</div>
<?= $this->endSection() ?>
