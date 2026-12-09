<?php
// Flash server -> dikirim ke JavaScript dan ditampilkan sebagai pop-up SweetAlert2 (lihat assets/app.js).
$items = [];
if ($m = session()->getFlashdata('error')) {
    $items[] = ['type' => 'error', 'text' => is_array($m) ? implode(' ', $m) : (string) $m];
}
if ($m = session()->getFlashdata('success')) {
    $items[] = ['type' => 'success', 'text' => (string) $m];
}
if ($m = session()->getFlashdata('message')) {
    $items[] = ['type' => 'success', 'text' => (string) $m];
}
$errs = session()->getFlashdata('errors');
if (! empty($errs)) {
    $items[] = ['type' => 'error', 'list' => array_values((array) $errs)];
}
?>
<?php if ($items): ?>
    <div id="app-flash" hidden data-flash="<?= esc(json_encode($items, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT), 'attr') ?>"></div>
    <noscript>
        <?php foreach ($items as $it): ?>
            <div class="alert <?= $it['type'] ?>"><?= isset($it['list']) ? esc(implode(' ', $it['list'])) : esc($it['text']) ?></div>
        <?php endforeach ?>
    </noscript>
<?php endif ?>
