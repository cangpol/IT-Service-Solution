<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Halaman tidak ditemukan</title>
    <link rel="stylesheet" href="<?= base_url('assets/app.css') ?>">
</head>
<body>
<main><div class="wrap"><div class="narrow card" style="text-align:center;margin-top:60px">
    <h1>404 — Halaman tidak ditemukan</h1>
    <p class="muted"><?= ENVIRONMENT !== 'production' && isset($message) && $message !== '(null)' ? nl2br(esc($message)) : 'Halaman yang Anda cari tidak ada atau Anda tidak berhak mengaksesnya.' ?></p>
    <a class="btn" href="<?= base_url('/') ?>">Kembali ke beranda</a>
</div></div></main>
</body>
</html>
