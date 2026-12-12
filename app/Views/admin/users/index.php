<?= $this->extend('layouts/main') ?>
<?= $this->section('title') ?>Pengguna<?= $this->endSection() ?>
<?= $this->section('content') ?>
<div class="row between" style="margin-bottom:14px"><h1 style="margin:0">Pengguna</h1><a class="btn" href="<?= site_url('admin/users/new') ?>"><?= icon("plus", 18) ?>Akun Baru</a></div>
<div class="card tablewrap">
<table>
    <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>NIM/NIP</th><th>Status</th><th></th></tr></thead>
    <tbody>
    <?php foreach ($users as $u): ?>
        <tr>
            <td><?= esc(display_name($u)) ?></td>
            <td><?= esc($u->email) ?></td>
            <td><?= esc($roles[$u->getGroups()[0] ?? 'user'] ?? '-') ?></td>
            <td><?= esc($u->identifier ?: '-') ?></td>
            <td><span class="badge <?= $u->isBanned() ? "s-spam" : "s-in_progress" ?>"><?= $u->isBanned() ? "Nonaktif" : "Aktif" ?></span></td>
            <td class="row">
                <?php if ($canElevate || array_intersect(['admin', 'superadmin'], $u->getGroups() ?? []) === [] || (int) $u->id === (int) auth()->id()): ?>
                <a class="btn sm ghost" href="<?= site_url('admin/users/' . $u->id) ?>">Ubah</a>
                <?php else: ?><span class="small muted">Dikelola Superadmin</span><?php endif ?>
            </td>
        </tr>
    <?php endforeach ?>
    </tbody>
</table>
</div>
<?= $this->endSection() ?>
