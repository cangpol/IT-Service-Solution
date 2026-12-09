<?php
/** Uploader foto (banyak file) dengan pratinjau. Variabel: $uid (id unik), $withDocs (bool) */
$uid      = $uid ?? 'up';
$withDocs = $withDocs ?? true;
?>
<div class="uploader" id="<?= esc($uid) ?>-box" data-max="<?= \App\Libraries\AttachmentService::MAX_FILES ?>" data-maxmb="<?= \App\Libraries\AttachmentService::MAX_SIZE / 1048576 ?>">
    <label class="btn ghost sm" for="<?= esc($uid) ?>-images" style="cursor:pointer"><?= icon("camera", 18) ?>Pilih / ambil foto</label>
    <input class="hp" id="<?= esc($uid) ?>-images" type="file" name="images[]" multiple accept="image/jpeg,image/png,image/webp" tabindex="0">
    <span class="small muted" id="<?= esc($uid) ?>-count">Belum ada foto. Bisa lebih dari satu (maks. <?= \App\Libraries\AttachmentService::MAX_FILES ?> file, <?= \App\Libraries\AttachmentService::MAX_SIZE / 1048576 ?> MB per file).</span>
    <div class="thumbs" id="<?= esc($uid) ?>-thumbs"></div>
    <p class="small" id="<?= esc($uid) ?>-err" role="alert" style="display:none;font-weight:600"></p>
    <?php if ($withDocs): ?>
        <div class="field" style="margin-top:10px"><label class="small" for="<?= esc($uid) ?>-docs">Dokumen pendukung (PDF/TXT/LOG, opsional)</label>
            <input id="<?= esc($uid) ?>-docs" type="file" name="files[]" multiple accept=".pdf,.txt,.log"></div>
    <?php endif ?>
</div>
<script <?= csp_script_nonce() ?>>
(function () {
    var id = <?= json_encode($uid) ?>;
    var input = document.getElementById(id + '-images');
    var thumbs = document.getElementById(id + '-thumbs');
    var count = document.getElementById(id + '-count');
    var err = document.getElementById(id + '-err');
    var box = document.getElementById(id + '-box');
    if (!input || !window.DataTransfer) { return; }
    var max = parseInt(box.getAttribute('data-max'), 10), maxBytes = parseFloat(box.getAttribute('data-maxmb')) * 1048576;
    var ok = ['image/jpeg', 'image/png', 'image/webp'];
    var files = [];

    function sync() {
        var dt = new DataTransfer();
        files.forEach(function (f) { dt.items.add(f); });
        input.files = dt.files;
        thumbs.innerHTML = '';
        files.forEach(function (f, i) {
            var fig = document.createElement('figure');
            var img = document.createElement('img');
            img.src = URL.createObjectURL(f); img.alt = f.name;
            img.onload = function () { URL.revokeObjectURL(img.src); };
            var cap = document.createElement('figcaption');
            cap.textContent = f.name + ' (' + Math.round(f.size / 1024) + ' KB)';
            var b = document.createElement('button');
            b.type = 'button'; b.className = 'btn sm ghost'; b.textContent = 'Hapus';
            b.addEventListener('click', function () { files.splice(i, 1); sync(); });
            fig.appendChild(img); fig.appendChild(cap); fig.appendChild(b); thumbs.appendChild(fig);
        });
        count.textContent = files.length ? files.length + ' foto dipilih.' : 'Belum ada foto.';
    }

    input.addEventListener('change', function () {
        var msg = '';
        Array.prototype.forEach.call(input.files, function (f) {
            if (ok.indexOf(f.type) === -1) { msg = '"' + f.name + '" bukan JPG/PNG/WEBP dan dilewati.'; return; }
            if (f.size > maxBytes) { msg = '"' + f.name + '" melebihi ' + (maxBytes / 1048576) + ' MB dan dilewati.'; return; }
            if (files.length >= max) { msg = 'Maksimal ' + max + ' foto.'; return; }
            files.push(f);
        });
        if (msg) { if (window.appNotify) { window.appNotify('error', msg, { title: 'Foto tidak dapat ditambahkan' }); } else { err.style.display = 'block'; err.textContent = msg; } }
        sync();
    });
})();
</script>
