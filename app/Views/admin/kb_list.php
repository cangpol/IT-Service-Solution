<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Kelola KB<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="row between" style="margin-bottom:14px"><h1 style="margin:0">Artikel Bantuan</h1><a class="btn" href="<?= site_url('admin/kb/new') ?>">+ Artikel</a></div>
<div class="card tablewrap" style="padding:0">
<table>
    <thead><tr><th>Judul</th><th>Kategori</th><th>Dilihat</th><th>Status</th><th></th></tr></thead>
    <tbody>
    <?php foreach ($articles as $a): ?>
        <tr>
            <td><?= esc($a['title']) ?></td><td><?= esc($a['category']) ?></td><td><?= (int) $a['views'] ?></td>
            <td><span class="badge <?= $a['is_published'] ? 's-in_progress' : 's-open' ?>"><?= $a['is_published'] ? 'Terbit' : 'Draf' ?></span></td>
            <td class="row">
                <a class="btn sm ghost" href="<?= site_url('admin/kb/' . $a['id']) ?>">Ubah</a>
                <form method="post" action="<?= site_url('admin/kb/' . $a['id'] . '/delete') ?>" data-confirm="Artikel &quot;<?= esc($a['title'], 'attr') ?>&quot; akan dihapus permanen." data-confirm-title="Hapus artikel?" data-confirm-ok="Ya, hapus"><?= csrf_field() ?><button class="btn sm ghost">Hapus</button></form>
            </td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $this->endSection() ?>
