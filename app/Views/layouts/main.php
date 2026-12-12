<?php
$path    = trim(uri_string(), '/');
$active  = static fn (string $p): string => ($path === $p || ($p !== '' && str_starts_with($path, $p . '/'))) ? ' aria-current="page"' : '';
$loggedIn = auth()->loggedIn();
$user     = $loggedIn ? auth()->user() : null;
$isDosen  = $user !== null && $user->inGroup('lecturer');
$isAdmin  = $user !== null && $user->can('users.manage');
$adminPaths = ['admin/laptop', 'admin/letter-settings', 'admin/users', 'admin/catalog', 'admin/kb', 'admin/blocklist', 'admin/audit'];
$inAdmin    = false;
foreach ($adminPaths as $ap) {
    if ($path === $ap || str_starts_with($path, $ap . '/')) {
        $inAdmin = true;
    }
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0a2a66">
    <meta name="description" content="IT Helpdesk Universitas Pignatelli Triputra: laporkan kendala jaringan, perangkat, akun, dan aplikasi kampus, lalu pantau penanganannya.">
    <title><?= $this->renderSection('title') ?: 'IT Helpdesk' ?> — IT Helpdesk</title>
    <link rel="icon" type="image/png" href="<?= base_url('assets/logo.png') ?>">
    <link rel="stylesheet" href="<?= base_url('assets/vendor/sweetalert2.min.css') ?>">
    <link rel="stylesheet" href="<?= base_url('assets/app.css') ?>">
</head>
<body>
<a class="skip" href="#konten">Lewati ke konten utama</a>
<div class="topstrip">
    <div class="wrap">
        <span><b>Universitas Pignatelli Triputra</b> <span class="hide-sm">· Biro Teknologi Informasi</span></span>
        <span class="hide-sm">Layanan pengaduan &amp; permintaan IT kampus</span>
    </div>
</div>
<header class="header" id="site-header">
    <div class="wrap">
        <a class="brand" href="<?= site_url('/') ?>" aria-label="IT Helpdesk — beranda">
            <span class="brand-mark"><img src="<?= base_url('assets/logo.png') ?>" alt="" width="42" height="42"></span>
            <span class="brand-text"><strong>IT Helpdesk</strong><span>Universitas Pignatelli Triputra</span></span>
        </a>
        <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Buka menu">
            <span class="i-open"><?= icon('menu', 22) ?></span><span class="i-close"><?= icon('x', 22) ?></span>
        </button>
        <nav class="nav" id="site-nav" aria-label="Navigasi utama">
            <?php if ($isDosen): ?>
                <a href="<?= site_url('dosen') ?>"<?= $active('dosen') && $path !== 'dosen/lapor' ? ' aria-current="page"' : '' ?>><?= icon('ticket', 18) ?>Tiket Saya</a>
                <a href="<?= site_url('dosen/lapor') ?>"<?= $active('dosen/lapor') ?>><?= icon('plus', 18) ?>Lapor Kendala</a>
                <?php if ($user->can('laptop.request')): ?><a href="<?= site_url('laptop') ?>"<?= $active('laptop') ?>><?= icon('laptop', 18) ?>Permintaan Laptop</a><?php endif ?>
            <?php else: ?>
                <a href="<?= site_url('submit') ?>"<?= $active('submit') ?>><?= icon('plus', 18) ?>Buat Tiket</a>
                <a href="<?= site_url('track') ?>"<?= $active('track') ?>><?= icon('search', 18) ?>Lacak Tiket</a>
            <?php endif ?>
            <a href="<?= site_url('kb') ?>"<?= $active('kb') ?>><?= icon('book', 18) ?>Bantuan</a>

            <?php if ($loggedIn): ?>
                <?php if (! $isDosen): ?><a href="<?= site_url('dashboard') ?>"<?= $active('dashboard') ?>><?= icon('dashboard', 18) ?>Tiket</a><?php endif ?>
                <?php if ($user->can('reports.view')): ?><a href="<?= site_url('reports') ?>"<?= $active('reports') ?>><?= icon('chart', 18) ?>Laporan</a><?php endif ?>
                <?php if ($isAdmin): ?>
                    <details<?= $inAdmin ? ' open' : '' ?>>
                        <summary><?= icon('sliders', 18) ?>Administrasi <?= icon('chevron', 16) ?></summary>
                        <div class="menu">
                            <?php if ($user->can('laptop.review')): ?><a href="<?= site_url('admin/laptop') ?>"<?= $active('admin/laptop') ?>><?= icon('laptop', 18) ?>Permintaan Laptop</a><?php endif ?>
                            <?php if ($user->can('signature.manage')): ?><a href="<?= site_url('admin/letter-settings') ?>"<?= $active('admin/letter-settings') ?>><?= icon('pen', 18) ?>Penandatangan Surat</a><?php endif ?>
                            <a href="<?= site_url('admin/users') ?>"<?= $active('admin/users') ?>><?= icon('users', 18) ?>Pengguna</a>
                            <a href="<?= site_url('admin/catalog') ?>"<?= $active('admin/catalog') ?>><?= icon('sliders', 18) ?>Katalog &amp; SLA</a>
                            <a href="<?= site_url('admin/kb') ?>"<?= $active('admin/kb') ?>><?= icon('book', 18) ?>Artikel Bantuan</a>
                            <a href="<?= site_url('admin/blocklist') ?>"<?= $active('admin/blocklist') ?>><?= icon('ban', 18) ?>Daftar Blokir</a>
                            <a href="<?= site_url('admin/audit') ?>"<?= $active('admin/audit') ?>><?= icon('history', 18) ?>Audit Log</a>
                        </div>
                    </details>
                <?php endif ?>
                <span class="sep" aria-hidden="true"></span>
                <a href="<?= site_url('account') ?>"<?= $active('account') ?>><?= icon('user', 18) ?><?= esc(display_name($user)) ?></a>
                <a href="<?= site_url('logout') ?>"><?= icon('logout', 18) ?>Keluar</a>
            <?php else: ?>
                <span class="sep" aria-hidden="true"></span>
                <a href="<?= site_url('dosen/login') ?>"<?= $active('dosen') ?>><?= icon('graduation', 18) ?>Portal Dosen/Tendik</a>
                <a class="nav-cta" href="<?= site_url('login') ?>"<?= $active('login') ?>><?= icon('login', 18) ?>Masuk Staf</a>
            <?php endif ?>
        </nav>
    </div>
</header>
<main id="konten" tabindex="-1">
    <div class="wrap">
        <?= $this->include('partials/flash') ?>
        <?= $this->renderSection('content') ?>
    </div>
</main>
<footer class="footer">
    <div class="wrap">
        <div class="footer-grid">
            <div>
                <div class="brand">
                    <span class="brand-mark"><img src="<?= base_url('assets/logo.png') ?>" alt="" width="42" height="42"></span>
                    <span class="brand-text"><strong>IT Helpdesk</strong><span>Universitas Pignatelli Triputra</span></span>
                </div>
                <p>Satu pintu layanan pengaduan dan permintaan IT untuk mahasiswa, dosen, dan tenaga kependidikan: jaringan, perangkat, akun, hingga aplikasi kampus.</p>
            </div>
            <div>
                <h4>Layanan</h4>
                <ul>
                    <li><a href="<?= site_url('submit') ?>">Buat tiket pengaduan</a></li>
                    <li><a href="<?= site_url('track') ?>">Lacak tiket</a></li>
                    <li><a href="<?= site_url('kb') ?>">Pusat bantuan</a></li>
                </ul>
            </div>
            <div>
                <h4>Akses</h4>
                <ul>
                    <li><a href="<?= site_url('dosen/login') ?>">Portal Dosen</a></li>
                    <li><a href="<?= site_url('login') ?>">Masuk Staf IT</a></li>
                </ul>
            </div>
        </div>
        <div class="footer-bottom">
            <span>© <?= date('Y') ?> Universitas Pignatelli Triputra. Hak cipta dilindungi.</span>
            <span>IT Helpdesk · Biro Teknologi Informasi</span>
        </div>
    </div>
</footer>
<script src="<?= base_url('assets/vendor/sweetalert2.min.js') ?>"></script>
<script src="<?= base_url('assets/app.js') ?>"></script>
</body>
</html>
