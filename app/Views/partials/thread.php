<?php
/** @var array $ticket */
$filesByMsg = [];
foreach ($files as $f) {
    $filesByMsg[$f['message_id'] ?? 0][] = $f;
}
$canReply = $ticket['status'] !== 'closed' || $staff;
$done     = in_array($ticket['status'], ['resolved', 'closed'], true);
$fileList = static function (array $list): void {
    $imgs = array_filter($list, static fn ($f) => in_array($f['mime'], \App\Libraries\AttachmentService::IMAGE_MIMES, true));
    $docs = array_filter($list, static fn ($f) => ! in_array($f['mime'], \App\Libraries\AttachmentService::IMAGE_MIMES, true));
    if ($imgs) {
        echo '<div class="gallery">';
        foreach ($imgs as $f) {
            $u = site_url('files/' . $f['id']);
            echo '<figure><a href="' . $u . '?inline=1" target="_blank" rel="noopener"><img src="' . $u . '?inline=1" alt="' . esc($f['original_name']) . '" loading="lazy"></a>'
               . '<figcaption><a href="' . $u . '">' . esc($f['original_name']) . '</a></figcaption></figure>';
        }
        echo '</div>';
    }
    foreach ($docs as $f) {
        echo '<div class="fileline">' . icon('file', 16) . '<a href="' . site_url('files/' . $f['id']) . '">' . esc($f['original_name']) . '</a> <span class="muted">(' . round($f['size'] / 1024) . ' KB)</span></div>';
    }
};
?>
<div class="row between" style="margin-bottom:10px">
    <div>
        <div class="mono small muted"><?= esc($ticket['ticket_number']) ?></div>
        <h1 style="margin:0"><?= esc($ticket['title']) ?></h1>
    </div>
    <div class="row">
        <span class="badge s-<?= esc($ticket['status']) ?>"><?= esc(status_label($ticket['status'])) ?></span>
        <span class="badge p-<?= esc($ticket['priority']) ?>"><?= esc(priority_label($ticket['priority'])) ?></span>
        <?php if ($staff && $ticket['reporter_type'] === 'dosen'): ?><span class="badge p-high">Laporan Dosen</span><?php endif ?>
        <?php if ($staff): ?><span class="badge l-<?= esc($sla) ?>">SLA: <?= esc(sla_label($sla)) ?></span><?php endif ?>
    </div>
</div>


<?php if ($staff && $ticket['spam_score'] >= \App\Libraries\SpamGuard::THRESHOLD && ! $ticket['spam_reviewed'] && $ticket['status'] !== 'spam'): ?>
    <div class="alert error">Laporan ini ditandai <b>mencurigakan</b> (skor <?= (int) $ticket['spam_score'] ?>): <?= esc($ticket['spam_flags']) ?>. Tinjau di panel "Tinjau spam".</div>
<?php endif ?>
<?php if ($ticket['status'] === 'spam'): ?>
    <div class="alert error"><?= $staff ? 'Laporan ini ditandai spam: ' . esc($ticket['spam_reason']) : 'Laporan ini ditolak oleh Biro IT karena dinilai tidak sah.' ?></div>
<?php else: ?>
    <?php
    $steps   = ['open' => 'Sedang diproses', 'in_progress' => 'Sedang ditangani', 'resolved' => 'Sudah diperbaiki', 'closed' => 'Tiket selesai'];
    $idx     = ['open' => 0, 'in_progress' => 1, 'pending' => 1, 'resolved' => 2, 'closed' => 3][$ticket['status']] ?? 0;
    $allDone = $ticket['status'] === 'closed';
    ?>
    <ol class="steps" aria-label="Progres tiket">
        <?php $i = 0; foreach ($steps as $k => $label): ?>
            <li class="<?= ($i < $idx || $allDone) ? 'done' : ($i === $idx ? 'now' : '') ?>"><span><?= ($i < $idx || $allDone) ? icon("check", 14) : $i + 1 ?></span><?= esc($k === 'in_progress' && $ticket['status'] === 'pending' ? 'Menunggu' : $label) ?></li>
        <?php $i++; endforeach ?>
    </ol>
    <div class="alert" role="status"><b><?= esc(status_label($ticket['status'])) ?></b> — <?= esc(\App\Libraries\TicketService::HINTS[$ticket['status']] ?? '') ?></div>
<?php endif ?>

<div class="split">
<div>
    <div class="card">
        <h3>Uraian</h3>
        <div style="white-space:pre-wrap"><?= esc($ticket['description']) ?></div>
        <?php $fileList($filesByMsg[0] ?? []); ?>
    </div>

    <h2>Percakapan</h2>
    <?php if (! $messages): ?><p class="muted">Belum ada balasan.</p><?php endif ?>
    <?php foreach ($messages as $m): ?>
        <div class="msg <?= $m['sender_type'] === 'staff' ? 'staff' : '' ?> <?= $m['is_internal'] ? 'internal' : '' ?>">
            <div class="meta">
                <b><?= esc($m['sender_name']) ?></b>
                <span><?= $m['sender_type'] === 'staff' ? 'Tim IT' : 'Pelapor' ?></span>
                <?php if ($m['is_internal']): ?><span class="badge s-pending">Catatan internal</span><?php endif ?>
                <span><?= esc(fmt_date($m['created_at'])) ?></span>
            </div>
            <div class="body"><?= esc($m['body']) ?></div>
            <?php $fileList($filesByMsg[$m['id']] ?? []); ?>
        </div>
    <?php endforeach ?>

    <?php if ($canReply): ?>
    <div class="card">
        <h3><?= $staff ? 'Balas / tambah catatan' : 'Kirim balasan' ?></h3>
        <form method="post" action="<?= esc($replyUrl) ?>" enctype="multipart/form-data">
            <?= csrf_field() ?>
            <div class="field"><label for="body" class="small">Pesan</label><textarea id="body" name="body" required minlength="2" maxlength="5000"></textarea></div>
            <div class="field"><?= view('partials/uploader', ['uid' => 'reply', 'withDocs' => true]) ?></div>
            <div class="row between">
                <?php if ($staff): ?><label class="check"><input type="checkbox" name="internal" value="1"> Catatan internal (tidak terlihat pelapor)</label><?php else: ?><span></span><?php endif ?>
                <button class="btn">Kirim</button>
            </div>
        </form>
    </div>
    <?php endif ?>

    <?php if ($done && ! $staff): ?>
    <div class="card">
        <h3><?= $ticket['status'] === 'resolved' ? 'Konfirmasi perbaikan &amp; penilaian' : 'Penilaian layanan' ?></h3>
        <?php if ($feedback): ?>
            <p>Terima kasih. Penilaian Anda: <b><?= (int) $feedback['rating'] ?>/5</b><?= $feedback['comment'] ? ' — ' . esc($feedback['comment']) : '' ?></p>
        <?php else: ?>
            <form method="post" action="<?= esc($feedbackUrl) ?>">
                <?= csrf_field() ?>
                <div class="rating field">
                    <?php for ($i = 1; $i <= 5; $i++): ?><label><input type="radio" name="rating" value="<?= $i ?>" required> <?= $i ?></label><?php endfor ?>
                </div>
                <div class="field"><label for="comment" class="small">Komentar (opsional)</label><input id="comment" type="text" name="comment" maxlength="500"></div>
                <button class="btn sm">Kirim Penilaian</button>
            </form>
            <p class="small muted" style="margin-top:8px">Mengirim penilaian akan menyelesaikan tiket. Masalah belum beres? Balas tiket ini agar kembali ditangani.</p>
        <?php endif ?>
    </div>
    <?php elseif ($staff && $feedback): ?>
        <div class="card flat"><b>CSAT: <?= (int) $feedback['rating'] ?>/5</b><?= $feedback['comment'] ? ' — ' . esc($feedback['comment']) : '' ?></div>
    <?php endif ?>
</div>

<aside>
    <div class="card">
        <h3>Detail</h3>
        <dl class="kv">
            <dt>Jenis</dt><dd><?= esc(ticket_type_label($ticket['ticket_type'] ?? 'incident')) ?></dd>
            <dt>Kategori</dt><dd><?= esc($category) ?></dd>
            <dt>Pelapor</dt><dd><?= esc($ticket['requester_name']) ?> <?php if ($ticket['reporter_type'] === 'dosen'): ?><span class="badge p-high">Dosen</span><?php endif ?></dd>
            <?php if ($staff): ?>
                <dt>Email</dt><dd><?= esc($ticket['requester_email']) ?></dd>
                <dt>Telepon</dt><dd><?= esc($ticket['requester_phone'] ?: '-') ?></dd>
                <dt>NIM/NIP</dt><dd><?= esc($ticket['requester_identifier'] ?: '-') ?></dd>
            <?php endif ?>
            <dt>Lokasi</dt><dd><?= esc($ticket['location'] ?: '-') ?></dd>
            <dt>Teknisi</dt><dd><?= esc($assignee ?: 'Belum ditugaskan') ?></dd>
            <dt>Dibuat</dt><dd><?= esc(fmt_date($ticket['created_at'])) ?></dd>
            <dt>Target respons</dt><dd><?= esc(fmt_date($ticket['response_due_at'])) ?></dd>
            <dt>Target selesai</dt><dd><?= esc(fmt_date($ticket['resolution_due_at'])) ?></dd>
            <?php if ($ticket['resolved_at']): ?><dt>Selesai</dt><dd><?= esc(fmt_date($ticket['resolved_at'])) ?></dd><?php endif ?>
        </dl>
    </div>

    <?php if ($staff && isset($staffList)): ?>
    <div class="card">
        <h3>Kelola tiket</h3>
        <form method="post" action="<?= site_url('tickets/' . $ticket['ticket_number'] . '/update') ?>">
            <?= csrf_field() ?>
            <div class="field"><label for="priority">Prioritas</label>
                <select id="priority" name="priority"><?php foreach (\App\Libraries\TicketService::PRIORITIES as $k => $v): ?><option value="<?= $k ?>" <?= $ticket['priority'] === $k ? 'selected' : '' ?>><?= esc($v) ?></option><?php endforeach ?></select></div>
            <div class="field"><label for="assigned_to">Ditugaskan ke</label>
                <select id="assigned_to" name="assigned_to"><option value="">— belum ditugaskan —</option>
                    <?php foreach ($staffList as $s): ?><option value="<?= $s['id'] ?>" <?= (int) $ticket['assigned_to'] === (int) $s['id'] ? 'selected' : '' ?>><?= esc($s['full_name'] ?: $s['username']) ?></option><?php endforeach ?></select></div>
            <div class="field"><label for="status">Status</label>
                <select id="status" name="status">
                    <option value="<?= esc($ticket['status']) ?>"><?= esc(status_label($ticket['status'])) ?> (saat ini)</option>
                    <?php foreach ($transitions as $t): ?><option value="<?= $t ?>"><?= esc(status_label($t)) ?></option><?php endforeach ?>
                </select></div>
            <div class="field"><label for="note">Catatan / alasan</label><input id="note" type="text" name="note" maxlength="300"><div class="hint">Wajib untuk Selesai dan Spam.</div></div>
            <button class="btn block">Simpan</button>
        </form>
    </div>
    <?php endif ?>

    <?php if ($staff && isset($staffList)): ?>
    <div class="card">
        <h3>Tinjau spam</h3>
        <p class="small muted">Skor: <b><?= (int) $ticket['spam_score'] ?></b>/100<?= $ticket['spam_flags'] ? ' · ' . esc($ticket['spam_flags']) : '' ?><?= $ticket['spam_reviewed'] ? ' · sudah ditinjau (sah)' : '' ?><br>IP: <?= esc($ticket['submit_ip'] ?: '-') ?></p>
        <form method="post" action="<?= site_url('tickets/' . $ticket['ticket_number'] . '/spam') ?>">
            <?= csrf_field() ?>
            <div class="field"><label for="reason" class="small">Alasan (untuk spam)</label><input id="reason" type="text" name="reason" maxlength="200"></div>
            <?php if (auth()->user()->can('users.manage')): ?><label class="check field"><input type="checkbox" name="block" value="1"> Blokir email &amp; IP pelapor</label><?php endif ?>
            <div class="row">
                <button class="btn sm ghost" name="action" value="clear" data-confirm="Laporan ini akan ditandai sah (bukan spam)." data-confirm-title="Tandai sah?" data-confirm-ok="Ya, sah">Sah</button>
                <button class="btn sm" name="action" value="spam" data-confirm="Laporan ditolak sebagai spam/palsu. Jika kotak blokir dicentang, email dan IP pelapor ikut diblokir." data-confirm-title="Tandai sebagai spam?" data-confirm-ok="Ya, tandai spam">Tandai spam</button>
            </div>
        </form>
    </div>
    <?php endif ?>

    <div class="card">
        <h3>Riwayat</h3>
        <ul class="timeline">
            <?php foreach ($events as $e): ?>
                <li><b><?= esc($e['detail'] ?: $e['event']) ?></b><br><span class="muted"><?= esc($e['actor_name']) ?> · <?= esc(fmt_date($e['created_at'])) ?></span></li>
            <?php endforeach ?>
        </ul>
    </div>
</aside>
</div>
